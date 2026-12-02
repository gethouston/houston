import type { ChatMessage, ToolEntry } from "./feed-to-messages";
import { isEmptyInteractionAnswersMessage } from "./interaction-answers-message";
import { isOfferTool } from "./tool-labels.ts";

type ChatStatus = "ready" | "streaming" | "submitted";

export interface ChatProcessSegment {
  key: string;
  sourceIndex: number;
  message: ChatMessage;
  reasoning?: ChatMessage["reasoning"];
  tools: ToolEntry[];
}

export type ChatDisplayItem =
  | { kind: "message"; message: ChatMessage; sourceIndex: number }
  | {
      kind: "process";
      key: string;
      segments: ChatProcessSegment[];
      isActive: boolean;
      isTrailing: boolean;
      sourceIndex: number;
      /**
       * The block holds nothing but the clean-finish offer calls
       * (`suggest_actions` / `suggest_reusable`) and no reasoning. Those calls
       * only record the bubbles and the save card that render above the
       * composer, so a "Task log" line for them under an already complete
       * reply is noise: the renderer draws no log for such a block, keeping
       * only the turn-end summary it may anchor. Still emitted (never dropped)
       * so the summary keyed on its source index survives and the item key
       * stays stable across the turn.
       */
      offersOnly: boolean;
    };

function hasProcess(message: ChatMessage): boolean {
  return Boolean(message.reasoning) || message.tools.length > 0;
}

function contentOnly(message: ChatMessage): ChatMessage {
  if (!hasProcess(message)) return message;
  return {
    ...message,
    key: `${message.key}-content`,
    reasoning: undefined,
    tools: [],
    fileChanges: [],
  };
}

function segmentFrom(
  message: ChatMessage,
  sourceIndex: number,
): ChatProcessSegment {
  return {
    key: message.key,
    sourceIndex,
    message,
    reasoning: message.reasoning,
    tools: message.tools,
  };
}

/**
 * HOU-717: keyed by the FIRST segment only. A streaming turn keeps appending
 * segments, so a key that also names the last segment changes on every new
 * thinking/tool block — React remounts the block and the user's open mission
 * log snaps shut mid-run. The first segment is fixed for the life of the
 * block (blocks flush on user/content boundaries, so no two share a first).
 */
function processKey(segments: ChatProcessSegment[]): string {
  return `process-${segments[0]?.key ?? "empty"}`;
}

/** See `ChatDisplayItem.offersOnly`. */
function isOffersOnly(segments: ChatProcessSegment[]): boolean {
  return segments.every(
    (segment) =>
      !segment.reasoning &&
      segment.tools.length > 0 &&
      segment.tools.every((tool) => isOfferTool(tool.name)),
  );
}

export function getChatDisplayItems(
  messages: ChatMessage[],
  status: ChatStatus,
): ChatDisplayItem[] {
  const items: ChatDisplayItem[] = [];
  let pending: ChatProcessSegment[] = [];

  const flushProcess = (isActive: boolean, isTrailing: boolean) => {
    if (pending.length === 0) return;
    const lastSegment = pending[pending.length - 1];
    items.push({
      kind: "process",
      key: processKey(pending),
      segments: pending,
      isActive,
      isTrailing,
      sourceIndex: lastSegment.sourceIndex,
      offersOnly: isOffersOnly(pending),
    });
    pending = [];
  };

  for (let sourceIndex = 0; sourceIndex < messages.length; sourceIndex++) {
    const message = messages[sourceIndex];
    if (
      message.from === "user" &&
      isEmptyInteractionAnswersMessage(message.content)
    )
      continue;
    if (message.from !== "assistant") {
      flushProcess(false, false);
      items.push({ kind: "message", message, sourceIndex });
      continue;
    }

    const messageHasProcess = hasProcess(message);
    const messageHasContent = message.content.trim().length > 0;

    if (messageHasProcess) {
      pending.push(segmentFrom(message, sourceIndex));
    }

    if (messageHasContent) {
      flushProcess(false, false);
      items.push({
        kind: "message",
        message: contentOnly(message),
        sourceIndex,
      });
    } else if (!messageHasProcess) {
      // Empty/whitespace-only assistant message with no reasoning and no
      // tools would render as a bare avatar + empty bubble (chat-messages.tsx
      // draws the Message wrapper, but its `{msg.content && ...}` body
      // collapses to nothing). Suppress it — UNLESS it is the actively
      // streaming final message, which legitimately starts empty
      // (assistant_text_streaming) and carries the typing/thinking affordance.
      const isStreamingTail =
        message.isStreaming && sourceIndex === messages.length - 1;
      if (isStreamingTail) {
        items.push({ kind: "message", message, sourceIndex });
      }
    }
  }

  flushProcess(status !== "ready", true);
  return items;
}

/**
 * HOU-471: the standalone thinking indicator is the only in-flight signal
 * during the gap before the agent's first output. Once an active process block
 * is on screen it ALREADY surfaces "Thinking..." or the current step, so the
 * standalone line would duplicate it. Show the indicator only while a turn is
 * `submitted` AND no active process block, nor a host card that shows its own
 * progress, is trailing. Finished assistant text after such a card (a reply
 * the host placed under it) still leaves the progress to the card.
 */
export function shouldShowThinkingIndicator(
  items: ChatDisplayItem[],
  status: ChatStatus,
): boolean {
  if (status !== "submitted") return false;
  const last = items[items.length - 1];
  if (last?.kind === "process" && last.isActive) return false;
  return !progressCardTrails(items);
}

/** Whether a progress-owning host card ends the log, past finished replies. */
function progressCardTrails(items: ChatDisplayItem[]): boolean {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind !== "message") return false;
    if (item.message.hostCard)
      return item.message.hostCard.ownsProgress === true;
    if (item.message.from !== "assistant" || item.message.isStreaming)
      return false;
  }
  return false;
}
