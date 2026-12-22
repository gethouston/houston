import { beforeEach, describe, expect, test, vi } from "vitest";

const native = vi.hoisted(() => ({ listen: vi.fn() }));
const reports = vi.hoisted(() => ({
  quiet: vi.fn(),
  bug: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: native.listen,
  emit: vi.fn(),
}));
vi.mock("../../../app/src/lib/sentry-quiet", () => ({
  captureQuietEvent: reports.quiet,
}));
vi.mock("../../../app/src/lib/sentry", () => ({
  captureException: reports.bug,
}));
vi.mock("../../../app/src/lib/error-toast", () => ({
  showErrorToast: reports.toast,
}));

import { listenDeepLink } from "../../../app/src/lib/identity/deep-link-listen";
import { onDictationModelProgress } from "../../../app/src/lib/os-bridge/dictation";
import { legacyListen } from "../../../app/src/lib/os-bridge/platform";

describe("Tauri listener teardown", () => {
  beforeEach(() => vi.clearAllMocks());

  test("contains rejected unlistens across callers in one quiet warning", async () => {
    const failure = new TypeError(
      "Cannot read properties of undefined (reading 'postMessage')",
    );
    const unlisten = vi.fn().mockRejectedValue(failure);
    native.listen.mockResolvedValue(unlisten);
    const stops = await Promise.all([
      legacyListen("app-activated", vi.fn()),
      listenDeepLink(vi.fn()),
      onDictationModelProgress(vi.fn()),
    ]);
    await expect(Promise.all(stops.map((stop) => stop()))).resolves.toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(unlisten).toHaveBeenCalledTimes(3);
    expect(reports.quiet).toHaveBeenCalledExactlyOnceWith(
      expect.any(Error),
      expect.objectContaining({
        level: "warning",
        fingerprint: ["tauri_unlisten"],
        tags: expect.objectContaining({
          source: "tauri_unlisten",
          quiet_class: "tauri_unlisten",
        }),
        extra: expect.objectContaining({ body: failure.message }),
      }),
    );
    expect(reports.bug).not.toHaveBeenCalled();
    expect(reports.toast).not.toHaveBeenCalled();
  });

  test("allows synchronous cleanup callers to discard the result", async () => {
    native.listen.mockResolvedValue(
      vi.fn().mockRejectedValue(new TypeError("IPC gone")),
    );
    const stop = await legacyListen("sync-connection", vi.fn());
    stop();
    // Let Node reach its unhandled-rejection checkpoint without a timed wait.
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(reports.bug).not.toHaveBeenCalled();
    expect(reports.toast).not.toHaveBeenCalled();
  });

  test("leaves successful teardown quiet and subscription failures observable", async () => {
    const unlisten = vi.fn().mockResolvedValue(undefined);
    native.listen.mockResolvedValueOnce(unlisten);
    const stop = await legacyListen("app-activated", vi.fn());
    await stop();
    expect(unlisten).toHaveBeenCalledOnce();
    expect(reports.quiet).not.toHaveBeenCalled();
    const failure = new Error("subscription failed");
    native.listen.mockRejectedValueOnce(failure);
    await expect(legacyListen("app-activated", vi.fn())).rejects.toBe(failure);
  });
});
