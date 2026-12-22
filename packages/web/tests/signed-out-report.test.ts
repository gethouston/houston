import { HoustonEngineError } from "@houston/engine-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * HOUSTON-APP-5PT: once the session ended, dismissing an interaction card
 * failed its activity write with the transport's synthetic signed-out 401.
 * The engine-call layer (`call()` in lib/tauri.ts) suppresses that expected
 * state without a capture and rethrows; the hook's catch then reports it via
 * `genericErrorDescription`, which filed an error-level Sentry issue per click.
 *
 * Only the engine client and the two Sentry sinks are replaced; the activity
 * write, the engine-call layer, error-toast and error-report run for real.
 * Lives in packages/web because app/tests (node:test) cannot load the engine
 * modules without module mocks.
 */

const { readAgentFile, bugCaptures, quietEvents } = vi.hoisted(() => ({
  readAgentFile: vi.fn(),
  bugCaptures: [] as Error[],
  quietEvents: [] as string[][],
}));

vi.mock("@houston/app/lib/engine", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getEngine: () => ({ readAgentFile }),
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

import {
  genericErrorDescription,
  reportError,
} from "@houston/app/lib/error-report";
import { tauriActivity } from "@houston/app/lib/tauri";

const signedOut = () => new HoustonEngineError(401, { error: "signed_out" });
const captured = () => bugCaptures.map((e) => `${e.name}: ${e.message}`);

describe("a signed-out engine call reported by a handler", () => {
  beforeEach(() => {
    bugCaptures.length = 0;
    quietEvents.length = 0;
    readAgentFile.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("files no Sentry issue when an interaction dismiss fails", async () => {
    readAgentFile.mockRejectedValue(signedOut());
    const err = await tauriActivity
      .update("/w/kai", "a1", { pending_interaction: null })
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect(err).toBeInstanceOf(HoustonEngineError);

    // What the interaction hook's catch does with the rejection.
    genericErrorDescription("interaction_dismiss", err);

    expect(captured()).toEqual([]);
    expect(quietEvents).toEqual([]);
  });

  it("files no Sentry issue from a toast-less engine call report", () => {
    reportError("download_project_file", "signed_out", signedOut());
    expect(captured()).toEqual([]);
    expect(quietEvents).toEqual([]);
  });

  it("still reports a real 401 the gateway answered", () => {
    const rejected = new HoustonEngineError(401, { error: "invalid token" });
    genericErrorDescription("interaction_dismiss", rejected);
    expect(captured()).toEqual([
      "interaction_dismiss: invalid token (engine error 401)",
    ]);
  });
});
