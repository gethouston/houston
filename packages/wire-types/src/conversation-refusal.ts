export const CONVERSATION_TOO_LARGE_ASLEEP = "conversation_too_large_asleep";
export const CONVERSATION_OP_REFUSED = "conversation_op_refused";

export type ConversationEditRefusalCode =
  | typeof CONVERSATION_TOO_LARGE_ASLEEP
  | typeof CONVERSATION_OP_REFUSED;

export function isConversationEditRefusalCode(
  code: unknown,
): code is ConversationEditRefusalCode {
  return (
    code === CONVERSATION_TOO_LARGE_ASLEEP || code === CONVERSATION_OP_REFUSED
  );
}

/**
 * The `code` beside `error` on a truncate's 404 (edit-and-resend): the server
 * holds no such conversation, or the conversation holds no such turn.
 */
export const CONVERSATION_NOT_FOUND = "conversation_not_found";
export const TURN_NOT_FOUND = "turn_not_found";

export type TruncateMissCode =
  | typeof CONVERSATION_NOT_FOUND
  | typeof TURN_NOT_FOUND;

export function isTruncateMissCode(code: unknown): code is TruncateMissCode {
  return code === CONVERSATION_NOT_FOUND || code === TURN_NOT_FOUND;
}
