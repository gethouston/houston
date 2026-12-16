import {
  CONVERSATION_NOT_FOUND,
  TURN_NOT_FOUND,
  type TruncateMissCode,
} from "@houston/wire-types";
import { restoreArchivedTurn } from "./conversation-archive-cut";
import { loadConversation, saveConversation } from "./conversation-file";
import type { StoredConversation } from "./stored-conversation";

/**
 * Transcript truncation for edit-and-resend (PRODUCT-1217): cut the canonical
 * transcript at a user turn so the client can resend an edited version of that
 * message. Pure dir-parameterized file logic like conversation-file.ts; the
 * session/bus invalidation that must accompany a cut lives in
 * session/truncate-turn.ts — never call this without it.
 */

/**
 * Why a cut wrote nothing. The two differ for the client: an unknown
 * conversation is a chat painted from a local copy the server no longer has;
 * an unknown turn in a known conversation means the client's view is stale.
 */
export type TruncateMiss = TruncateMissCode;

/** The route's 404 body for a miss: the code, and the prose older clients
 *  read before the code existed. */
export function truncateMissBody(miss: TruncateMiss) {
  return {
    error:
      miss === CONVERSATION_NOT_FOUND
        ? "conversation not found"
        : "turn not found",
    code: miss,
  };
}

/**
 * Drop every message from the FIRST message of `turnId` (its user message)
 * through the end of the transcript, and stamp `needsSessionReplay` so the
 * next turn replays the kept messages into its fresh backend session
 * (HOU-951). Returns how many messages were removed, or the miss when the
 * conversation or the turn is unknown (nothing was written).
 */
export function truncateConversationMutationAt(
  dir: string,
  id: string,
  turnId: string,
): { removed: number; conversation: StoredConversation } | TruncateMiss {
  const conv = loadConversation(dir, id);
  if (!conv) return CONVERSATION_NOT_FOUND;
  const at = conv.messages.findIndex((m) => m.turnId === turnId);
  let removed: number;
  if (at === -1) {
    // Not in the live tail: the turn may sit in an archive segment, in which
    // case the segment's earlier messages become the tail again.
    const restored = restoreArchivedTurn(dir, conv, turnId);
    if (restored === null) return TURN_NOT_FOUND;
    removed = restored;
  } else {
    removed = conv.messages.length - at;
    conv.messages = conv.messages.slice(0, at);
  }
  delete conv.claudeCompaction;
  conv.needsSessionReplay = true;
  conv.updatedAt = Date.now();
  saveConversation(dir, conv);
  return { removed, conversation: conv };
}

/**
 * One-shot read of the replay marker: true exactly once after a truncation,
 * cleared on the same read. exec-turn calls this every turn — the common
 * un-truncated path is a cached load and a boolean check.
 */
export function consumeSessionReplayAt(dir: string, id: string): boolean {
  const conv = loadConversation(dir, id);
  if (!conv?.needsSessionReplay) return false;
  delete conv.needsSessionReplay;
  saveConversation(dir, conv);
  return true;
}

/**
 * Re-arm the replay marker without touching the transcript. exec-turn calls
 * this when a turn that consumed the marker ended with NO assistant reply on a
 * backend whose session store keeps nothing from a failed prompt (the Claude
 * SDK): the replayed history never reached a persisted session, so the next
 * attempt must carry it in again or the conversation starts blank.
 */
export function stampSessionReplayAt(dir: string, id: string): boolean {
  const conv = loadConversation(dir, id);
  if (!conv) return false;
  conv.needsSessionReplay = true;
  saveConversation(dir, conv);
  return true;
}
