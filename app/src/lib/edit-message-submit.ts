import type { TruncateOutcome } from "@houston/sdk";

type TruncateRefusal = Extract<TruncateOutcome, { ok: false }>["refusal"];

/**
 * The edit-and-resend submit (PRODUCT-1217): rewind, then send the edited text.
 *
 * Resolves on every path, because the inline editor awaits it: a rejection
 * there reached the global unhandled-rejection handler, which filed the same
 * failure a second time after `call()` had already reported it
 * (HOUSTON-APP-5PE). A refusal cut nothing, so the editor stays open with the
 * person's text and `onRefused` tells them why. A real failure goes to
 * `onFailed` (the caller's `logAndReportError`, which skips what `call()`
 * already reported), and the editor stays open when the rewind failed.
 */
export async function submitMessageEdit(steps: {
  truncate: () => Promise<TruncateOutcome>;
  onRewound: () => void;
  onRefused: (refusal: TruncateRefusal) => void;
  send: () => Promise<void>;
  onFailed: (err: unknown) => void;
}): Promise<void> {
  try {
    const outcome = await steps.truncate();
    if (!outcome.ok) {
      steps.onRefused(outcome.refusal);
      return;
    }
    steps.onRewound();
    await steps.send();
  } catch (err) {
    steps.onFailed(err);
  }
}
