import type { FeedItem } from "@houston-ai/chat";
import { conversationStore } from "@houston/engine-adapter";
import type { ConversationVM } from "@houston/sdk";
import { conversationScope } from "@houston/sdk";
import { useSdkSnapshot } from "@houston/sdk/react";
import { useMemo } from "react";
import { toDisplayProviderId } from "../lib/provider-overrides";

/**
 * The app's ONE binding to the SDK conversation VM (the engine-adapter's
 * `conversationStore`). Components read a conversation's feed, spinner, and
 * status from here — never from an app-side accumulation of feed events.
 *
 * The VM carries pi's CANONICAL provider ids while the UI is keyed by the
 * display ones, so the two provider-naming feed items are remapped here — the
 * one place, for seeded history and live pushes alike — through the shared
 * dialect map every other surface uses.
 */

function remapItem(item: { feed_type: string; data: unknown }): FeedItem {
  if (
    (item.feed_type === "provider_switched" ||
      item.feed_type === "provider_error") &&
    typeof (item.data as { provider?: unknown })?.provider === "string"
  ) {
    const data = item.data as { provider: string };
    return {
      ...item,
      data: { ...data, provider: toDisplayProviderId(data.provider) },
    } as FeedItem;
  }
  return item as FeedItem;
}

/**
 * A conversation's status as the loading rollups read it: the VM's session
 * status, except a running turn whose reply already completed reads
 * `wrapping_up` (`ConversationVM.replyComplete`) — the turn is still live, but
 * its Stop ends with the card's hand-back.
 */
export type ConversationTurnStatus =
  | ConversationVM["sessionStatus"]
  | "wrapping_up";

function turnStatusOf(
  vm: ConversationVM | undefined,
): ConversationTurnStatus | undefined {
  if (vm?.sessionStatus === "running" && vm.replyComplete) return "wrapping_up";
  return vm?.sessionStatus;
}

/** The remapped view a component consumes. `feed` is referentially stable per published snapshot. */
export interface ConversationView {
  feed: FeedItem[];
  running: boolean;
  sessionStatus: ConversationVM["sessionStatus"];
  /** `sessionStatus`, or `wrapping_up` once a running turn's reply completed
   *  (see {@link ConversationTurnStatus}): what the loading rollups read. */
  turnStatus: ConversationTurnStatus;
  boardStatus: ConversationVM["boardStatus"];
  queued: ConversationVM["queued"];
  /** What this conversation ended waiting on the user for (ask_user /
   *  request_connection), or null. Set on settle, cleared on the next turn
   *  start — drives the composer-replacing interaction card. */
  pendingInteraction: ConversationVM["pendingInteraction"];
  /** The server-transcript window the feed was seeded from (HOU-819):
   *  `earliestLoaded > 0` means older messages exist server-side and the chat
   *  offers scroll-up lazy-load. Absent before any windowed read. */
  historyWindow: ConversationVM["historyWindow"];
  /** A sent message still waiting to start, and why (`busy`: the SDK keeps
   *  re-sending it while the shared compute has no room). Absent otherwise. */
  sendWaiting: ConversationVM["sendWaiting"];
  /** The feed is this device's saved copy, served because the server holds no
   *  such conversation: its rows offer no edit-and-resend. */
  historyFromLocalCopy: ConversationVM["historyFromLocalCopy"];
}

const EMPTY_FEED: FeedItem[] = [];

function toView(vm: ConversationVM): ConversationView {
  return {
    feed: vm.feed.map(remapItem),
    running: vm.running,
    sessionStatus: vm.sessionStatus,
    turnStatus: turnStatusOf(vm) ?? vm.sessionStatus,
    boardStatus: vm.boardStatus,
    queued: vm.queued,
    pendingInteraction: vm.pendingInteraction,
    historyWindow: vm.historyWindow,
    sendWaiting: vm.sendWaiting,
    historyFromLocalCopy: vm.historyFromLocalCopy,
  };
}

/**
 * Subscribe to one conversation's VM. `undefined` until anything was published
 * for it (a fresh conversation before its first history load or turn).
 */
export function useConversationVm(
  agentPath: string | null | undefined,
  sessionKey: string | null | undefined,
): ConversationView | undefined {
  const scope =
    agentPath && sessionKey
      ? conversationScope(agentPath, sessionKey)
      : "conversation/none";
  const vm = useSdkSnapshot<ConversationVM>(conversationStore, scope);
  return useMemo(
    () => (agentPath && sessionKey && vm ? toView(vm) : undefined),
    [agentPath, sessionKey, vm],
  );
}

/**
 * Subscribe to ONE conversation's status. The loading rollups read it this way
 * — a `useMemo` over the synchronous {@link getConversationStatus} alone never
 * wakes when a turn settles, and a surface with no activity list has nothing
 * else to wake it. Cheaper than {@link useConversationVm} for that job: no feed
 * remap per published snapshot.
 */
export function useConversationStatus(
  agentPath: string | null | undefined,
  sessionKey: string | null | undefined,
): ConversationTurnStatus | undefined {
  const scope =
    agentPath && sessionKey
      ? conversationScope(agentPath, sessionKey)
      : "conversation/none";
  return turnStatusOf(useSdkSnapshot<ConversationVM>(conversationStore, scope));
}

/** The conversation's feed (remapped), or [] before anything published. */
export function useConversationFeed(
  agentPath: string | null | undefined,
  sessionKey: string | null | undefined,
): FeedItem[] {
  return useConversationVm(agentPath, sessionKey)?.feed ?? EMPTY_FEED;
}

/**
 * Synchronous, non-reactive read of a conversation's feed — for send-time
 * decisions (autocompact's context-usage scan), not for rendering.
 */
export function getConversationFeed(
  agentPath: string,
  sessionKey: string,
): FeedItem[] {
  const vm = conversationStore.getSnapshot(
    conversationScope(agentPath, sessionKey),
  ) as ConversationVM | undefined;
  return vm ? vm.feed.map(remapItem) : EMPTY_FEED;
}

/**
 * Synchronous, non-reactive read of a conversation's status (see
 * {@link ConversationTurnStatus}) — for cross-agent scans (the board's loading
 * rollup) where per-session subscriptions don't fit. `undefined` = nothing
 * published for this conversation yet.
 */
export function getConversationStatus(
  agentPath: string,
  sessionKey: string,
): ConversationTurnStatus | undefined {
  return turnStatusOf(
    conversationStore.getSnapshot(conversationScope(agentPath, sessionKey)) as
      | ConversationVM
      | undefined,
  );
}

/**
 * Synchronous, non-reactive read of a conversation's settled interaction — for
 * the completion-notification body (use-session-events). The VM folds it via
 * `persistBoardStatus`, which runs AFTER the `SessionStatus` bus event but
 * BEFORE the `ActivityChanged` echo that same persist emits, so reading here on
 * that echo sees the settled value. `undefined` = nothing published for this
 * conversation yet; `null` = settled with nothing outstanding.
 */
export function getConversationInteraction(
  agentPath: string,
  sessionKey: string,
): ConversationVM["pendingInteraction"] | undefined {
  const vm = conversationStore.getSnapshot(
    conversationScope(agentPath, sessionKey),
  ) as ConversationVM | undefined;
  return vm?.pendingInteraction;
}

/**
 * Synchronous, non-reactive read of a conversation's board-card status — the
 * completion latch's readiness gate (use-session-events). `persistBoardStatus`
 * flips it from "running" to a terminal value in the SAME fold that stamps the
 * settled interaction, so "not running" is the signal the notification body is
 * readable. `undefined`/`null` = no board card folded for this conversation.
 */
export function getConversationBoardStatus(
  agentPath: string,
  sessionKey: string,
): ConversationVM["boardStatus"] | undefined {
  const vm = conversationStore.getSnapshot(
    conversationScope(agentPath, sessionKey),
  ) as ConversationVM | undefined;
  return vm?.boardStatus;
}
