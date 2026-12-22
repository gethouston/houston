import { describe, expect, test, vi } from "vitest";

const reports = vi.hoisted(() => ({ quiet: vi.fn(), bug: vi.fn() }));
vi.mock("../../../app/src/lib/sentry-quiet", () => ({
  captureQuietEvent: reports.quiet,
}));
vi.mock("../../../app/src/lib/sentry", () => ({
  captureException: reports.bug,
}));

import { watchFullscreen } from "../../../app/src/lib/window-fullscreen";

describe("fullscreen listener teardown", () => {
  test("quiets rejected cleanup before and after resize registration", async () => {
    const failure = new TypeError(
      "Cannot read properties of undefined (reading 'postMessage')",
    );
    const unlisten = vi.fn().mockRejectedValue(failure);
    const report = vi.fn();
    for (const disposeBeforeRegistration of [false, true]) {
      let installed: ((stop: () => Promise<void>) => void) | undefined;
      const registration = new Promise<() => Promise<void>>((resolve) => {
        installed = resolve;
      });
      const stop = watchFullscreen(
        { isFullscreen: async () => false, onResized: () => registration },
        vi.fn(),
        report,
      );
      if (disposeBeforeRegistration) stop();
      expect(installed).toBeDefined();
      installed?.(unlisten);
      await Promise.resolve();
      if (!disposeBeforeRegistration) stop();
      // Reach Node's unhandled-rejection checkpoint without a timed wait.
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    expect(unlisten).toHaveBeenCalledTimes(2);
    expect(reports.quiet).toHaveBeenCalledExactlyOnceWith(
      expect.any(Error),
      expect.objectContaining({
        level: "warning",
        fingerprint: ["tauri_unlisten"],
        tags: expect.objectContaining({ quiet_class: "tauri_unlisten" }),
        extra: expect.objectContaining({
          event: "tauri://resize",
          body: failure.message,
        }),
      }),
    );
    expect(report).not.toHaveBeenCalled();
    expect(reports.bug).not.toHaveBeenCalled();
  });
});
