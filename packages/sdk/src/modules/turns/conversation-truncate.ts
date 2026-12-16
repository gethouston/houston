import { EngineError } from "@houston/runtime-client";
import { engineVerdictMessage } from "./turn-errors";
import { isTurnRunningRejection } from "./turn-running";

/**
 * What an edit-and-resend rewind came to.
 *
 * `ok` with `removed: 0` and no server write covers a conversation the server
 * does not hold: a chat painted from the local copy after its history read
 * answered 404 (`cachedFallbackTranscript`). There is nothing to cut there,
 * so the rewind is the client's own and the edited message goes out as that
 * chat's first turn, exactly as any other send into it would (HOUSTON-APP-5PE).
 *
 * `turn_running`: a turn raced the edit; nothing was cut. `turn_not_found`:
 * the conversation exists but holds no such turn, so the feed the person
 * edited from is stale; nothing was cut.
 */
export type TruncateOutcome =
  | { ok: true; removed: number }
  | { ok: false; refusal: "turn_running" | "turn_not_found" };

/** The runtime's 404 bodies for a truncate (`conversation-truncate.ts`). */
const CONVERSATION_NOT_FOUND = "conversation not found";
const TURN_NOT_FOUND = "turn not found";

export async function truncateOutcome(
  request: () => Promise<{ ok: boolean; removed: number }>,
): Promise<TruncateOutcome> {
  try {
    const { removed } = await request();
    return { ok: true, removed };
  } catch (err) {
    if (isTurnRunningRejection(err))
      return { ok: false, refusal: "turn_running" };
    if (err instanceof EngineError && err.status === 404) {
      const verdict = engineVerdictMessage(err);
      if (verdict === CONVERSATION_NOT_FOUND) return { ok: true, removed: 0 };
      if (verdict === TURN_NOT_FOUND)
        return { ok: false, refusal: "turn_not_found" };
    }
    throw err;
  }
}
