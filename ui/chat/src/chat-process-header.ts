/**
 * Pure logic for the chat "process" block's single header line — extracted from
 * `chat-process-block.tsx` (which is JSX) so it can be unit-tested under
 * `node:test` without a DOM, the way `chat-process-classes.ts` is.
 *
 * The header is the whole story while the log stays collapsed (HOU-448): it
 * surfaces only the one action in progress, never a count of how many tool
 * calls ran. The only number it shows is the repeat counter — "x3" when the
 * SAME activity just ran three times in a row (PRODUCT-1226), so a collapsed
 * log doing 27 identical steps doesn't read as one stuck step.
 */

import type { ChatProcessSegment } from "./chat-process-groups";
import type {
  ChatActionBrand,
  ChatProcessLabels,
} from "./chat-process-labels.ts";
import {
  countTrailingRepeats,
  integrationActionOf,
  repeatedLabel,
} from "./chat-process-tools";
import type { CommandActivity } from "./command-activity.ts";
import { commandActivityOf } from "./command-activity.ts";
import type { ToolEntry } from "./feed-to-messages";
import { getToolActionLabel } from "./tool-labels.ts";

export {
  countTrailingRepeats,
  integrationActionOf,
} from "./chat-process-tools";

export type {
  ChatActionBrand,
  ChatProcessLabels,
} from "./chat-process-labels.ts";

const DEFAULTS = {
  active: "Thinking...",
  complete: "Mission log",
};

/**
 * Name of the tool that names the current step of an active process: the most
 * recently invoked tool, i.e. the last tool of the last segment that has any.
 *
 * It is deliberately "most recent" rather than "still running": local tools
 * (Read/Edit/Grep) finish in well under a second, but the agent spends most of
 * the turn reasoning between them. Keying off the running window alone left the
 * header on the bare "Thinking..." fallback almost the whole time
 * (HOU-448 follow-up). Holding the latest tool's label for the life of the
 * active turn keeps the concrete step visible; it updates the moment a new tool
 * starts and clears when the turn settles.
 */
export function getCurrentActionTool(
  segments: ChatProcessSegment[],
): ToolEntry | undefined {
  for (let i = segments.length - 1; i >= 0; i--) {
    const tools = segments[i].tools;
    if (tools.length > 0) return tools[tools.length - 1];
  }
  return undefined;
}

/** The name of {@link getCurrentActionTool}, or undefined when no tool has run. */
export function getCurrentActionToolName(
  segments: ChatProcessSegment[],
): string | undefined {
  return getCurrentActionTool(segments)?.name;
}

/**
 * The single status line's text. While active it names the current tool in
 * present tense ("Reading file"); before the first tool runs it reads the
 * active "Thinking..." label; once settled it reads the complete label. It
 * never mentions how many tools ran.
 */
export function buildProcessHeaderLabel(opts: {
  isActive: boolean;
  segments: ChatProcessSegment[];
  labels?: ChatProcessLabels;
  toolLabels?: Record<string, string>;
}): string {
  const { isActive, segments, labels, toolLabels } = opts;
  if (!isActive) return labels?.complete ?? DEFAULTS.complete;
  const name = getCurrentActionToolName(segments);
  if (!name) return labels?.active ?? DEFAULTS.active;
  return getToolActionLabel(
    name,
    false,
    toolLabels ?? labels?.toolLabels,
    labels?.defaultActive,
  );
}

/**
 * Header text for a classified command activity, mirroring the branded row's
 * `{name} · {action}` shape, used when no localized label was supplied.
 */
export function activityLabel(activity: CommandActivity): string {
  if (activity.kind === "python") return "Python · Running code";
  return activity.host
    ? `Browsing the web · ${activity.host}`
    : "Browsing the web";
}

/**
 * The header content and its left-icon intent, picked purely so the component
 * only reads the `kind`:
 * - `brand`: a resolvable `integration_execute`. The app logo replaces the
 *   helmet beside `{name} · {actionLabel}`, with a repeat count (PRODUCT-1226).
 * - `activity`: a `bash`/`run_code` call classified as web or Python (HOU-1048).
 *   The globe / Python glyph accompanies a label that includes repeats.
 * - `tool`: any other running tool. `toolName` selects its mission-log icon
 *   (helmet when unmapped); `label` includes repeats.
 * - `text`: helmet plus the opening "Thinking..." or settled "Mission log".
 */
export type ProcessHeader =
  | { kind: "brand"; brand: ChatActionBrand; count: number }
  | { kind: "activity"; activity: CommandActivity; label: string }
  | { kind: "tool"; label: string; toolName: string }
  | { kind: "text"; label: string };

/**
 * PRODUCT-1226: while the turn is active and ANY tool has run, the header
 * always names that latest task (sticky across reasoning gaps, HOU-448).
 * Astronaut phrases belong to the standalone connecting indicator alone,
 * suppressed while an active log trails (HOU-471). A working agent's header
 * always names its task, never a joke.
 */
export function buildProcessHeader(opts: {
  isActive: boolean;
  segments: ChatProcessSegment[];
  labels?: ChatProcessLabels;
  toolLabels?: Record<string, string>;
}): ProcessHeader {
  const { isActive, segments, labels } = opts;
  if (isActive) {
    const tool = getCurrentActionTool(segments);
    if (tool) {
      const count = countTrailingRepeats(segments);
      if (labels?.resolveActionBrand) {
        const action = integrationActionOf(tool);
        if (action) {
          const brand = labels.resolveActionBrand(action);
          if (brand) return { kind: "brand", brand, count };
        }
      }
      const activity = commandActivityOf(tool);
      if (activity) {
        return {
          kind: "activity",
          activity,
          label: repeatedLabel(
            labels?.activityLabel?.(activity) ?? activityLabel(activity),
            count,
            labels,
          ),
        };
      }
      return {
        kind: "tool",
        label: repeatedLabel(buildProcessHeaderLabel(opts), count, labels),
        toolName: tool.name,
      };
    }
  }
  return { kind: "text", label: buildProcessHeaderLabel(opts) };
}
