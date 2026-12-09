import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * HOUSTON-APP-5P0: a warming flush lands its board row while the device drops
 * offline. The row create fails with WebKit's transport "Load failed"; the
 * engine-call layer (`call()` in lib/tauri.ts) reports it as the quiet
 * `offline` class and rethrows. The flush must hand that same error on, so the
 * drop stays one fingerprinted warning, not a per-user bug with no stack.
 *
 * Only the engine client and the two Sentry sinks are replaced; the engine-call
 * layer, error-toast and the quiet classification run for real. Lives in
 * packages/web because app/tests (node:test) cannot load the engine modules
 * without module mocks.
 */

const { createActivity, bugCaptures, quietEvents } = vi.hoisted(() => ({
  createActivity: vi.fn(),
  bugCaptures: [] as Error[],
  quietEvents: [] as string[][],
}));

vi.mock("@houston/app/lib/engine", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getEngine: () => ({ createActivity, updateActivity: vi.fn() }),
}));
vi.mock("@houston/app/lib/sentry", () => ({
  captureException: async (err: Error) => {
    bugCaptures.push(err);
  },
  sentrySuppressedInDev: false,
}));
vi.mock("@houston/app/lib/sentry-quiet", () => ({
  captureQuietEvent: (_err: Error, opts: { fingerprint: string[] }) => {
    quietEvents.push(opts.fingerprint);
  },
}));

import type {
  PendingWarmingSend,
  ProvisioningEntry,
} from "@houston/app/lib/agent-provisioning/entry";
import { landWarmingRow } from "@houston/app/lib/warming-send-row";

const entry = { agentPath: "/w/kai" } as ProvisioningEntry;
const send: PendingWarmingSend = {
  id: "s1",
  sessionKey: "activity-a1",
  text: "book a flight",
  row: { id: "a1", title: "Book a flight", description: "book a flight" },
};

const capturedAs = (source: string) =>
  bugCaptures.filter((e) => e.name === source);

describe("landing a warming row", () => {
  beforeEach(() => {
    bugCaptures.length = 0;
    quietEvents.length = 0;
    createActivity.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reports an offline drop as the quiet offline class, never a bug", async () => {
    createActivity.mockRejectedValue(new TypeError("Load failed"));
    await expect(landWarmingRow(entry, send)).resolves.toEqual({
      kind: "ready",
      rowId: null,
    });
    expect(bugCaptures.map((e) => `${e.name}: ${e.message}`)).toEqual([]);
    expect(quietEvents.length).toBeGreaterThan(0);
    expect(quietEvents.every((f) => f[0] === "offline")).toBe(true);
  });

  it("captures an unexpected failure with the original stack", async () => {
    const boom = new Error("row store exploded");
    createActivity.mockRejectedValue(boom);
    await landWarmingRow(entry, send);
    const [flush] = capturedAs("warming_sends_row");
    expect(flush?.message).toBe("mission row create/update failed");
    expect(flush?.stack).toBe(boom.stack);
  });
});
