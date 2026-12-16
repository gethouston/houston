import type { TruncateOutcome } from "@houston/sdk";
import { isAgentWarmingRefusal } from "./agent-warming-refusal";
import type { QuietCaptureOptions } from "./sentry-quiet";
import { wasToldUser } from "./user-told-mark";

export type EditRefusal = Extract<TruncateOutcome, { ok: false }>["refusal"];

/**
 * The edit-and-resend submit (PRODUCT-1217): rewind, then send the edited text.
 *
 * Resolves on every path, because the inline editor awaits it: a rejection
 * there reached the global unhandled-rejection handler, which filed the same
 * failure a second time after `call()` had already reported it
 * (HOUSTON-APP-5PE). A refusal cut nothing, so the editor stays open with the
 * person's text and `onRefused` tells them why. A real failure goes to
 * `onFailed` (the caller's `logAndReportError`, which skips what `call()`
 * already reported), except one `call()` already explained with its own
 * expected-state copy (plan limit, upgrade, offline) and the warming guard's
 * refusal, whose dialog is open: those are business states, not bugs.
 */
export async function submitMessageEdit(steps: {
  truncate: () => Promise<TruncateOutcome>;
  onRewound: () => void;
  onRefused: (refusal: EditRefusal) => void;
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
    if (wasToldUser(err) || isAgentWarmingRefusal(err)) return;
    steps.onFailed(err);
  }
}

/** One Sentry issue for every refused edit, whatever the reason. */
export const EDIT_REFUSED_CLASS = "edit_message_refused";

/**
 * The quiet report a refusal files beside its toast, or null for one that
 * needs none. A running turn is the person racing their own agent. The two
 * misses stay visible to us: a missing conversation is lost or never-stored
 * history, and runtimes older than the miss `code` answer `turn_not_found`
 * for it too.
 */
export function editRefusalReport(
  refusal: EditRefusal,
): { error: Error; options: QuietCaptureOptions } | null {
  if (refusal === "turn_running") return null;
  return {
    error: new Error(`edit_message refused: ${refusal}`),
    options: {
      level: "warning",
      fingerprint: [EDIT_REFUSED_CLASS],
      tags: {
        source: "edit_message",
        quiet_class: EDIT_REFUSED_CLASS,
        refusal,
      },
      extra: { refusal },
    },
  };
}
