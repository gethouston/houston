import { EngineError } from "@houston/runtime-client";
import {
  CONVERSATION_NOT_FOUND,
  isTruncateMissCode,
  TURN_NOT_FOUND,
  type TruncateMissCode,
} from "@houston/wire-types";
import { refusalCode } from "../refusal-code";
import { engineVerdictMessage } from "./turn-errors";
import { isTurnRunningRejection } from "./turn-running";

/**
 * What an edit-and-resend rewind came to. Only `ok` cut anything; on a refusal
 * nothing was cut and the caller sends nothing.
 *
 * `turn_running`: a turn raced the edit. `turn_not_found`: the conversation
 * holds no such turn, so the feed the person edited from is stale.
 * `conversation_gone`: the server holds no such conversation, which is a chat
 * painted from this device's saved copy after its history read answered 404
 * (HOUSTON-APP-5PE). Its history cannot be rewound, so the message cannot be
 * edited there.
 */
export type TruncateOutcome =
  | { ok: true; removed: number }
  | {
      ok: false;
      refusal: "turn_running" | "turn_not_found" | "conversation_gone";
    };

/** Prose a runtime older than the `code` field answers with. */
const LEGACY_MISS = new Map<string, TruncateMissCode>([
  ["conversation not found", CONVERSATION_NOT_FOUND],
  ["turn not found", TURN_NOT_FOUND],
]);

function truncateMiss(err: unknown): TruncateMissCode | null {
  if (!(err instanceof EngineError) || err.status !== 404) return null;
  const code = refusalCode(err);
  if (isTruncateMissCode(code)) return code;
  return LEGACY_MISS.get(engineVerdictMessage(err) ?? "") ?? null;
}

export async function truncateOutcome(
  request: () => Promise<{ ok: boolean; removed: number }>,
): Promise<TruncateOutcome> {
  try {
    const { removed } = await request();
    return { ok: true, removed };
  } catch (err) {
    if (isTurnRunningRejection(err))
      return { ok: false, refusal: "turn_running" };
    const miss = truncateMiss(err);
    if (miss === CONVERSATION_NOT_FOUND)
      return { ok: false, refusal: "conversation_gone" };
    if (miss === TURN_NOT_FOUND)
      return { ok: false, refusal: "turn_not_found" };
    throw err;
  }
}
