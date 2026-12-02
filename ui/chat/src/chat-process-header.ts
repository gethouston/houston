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
import type { CommandActivity } from "./command-activity.ts";
import { commandActivityOf } from "./command-activity.ts";
import type { ToolEntry } from "./feed-to-messages";
import { getToolActionLabel, toolShortName } from "./tool-labels.ts";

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
 * The Composio action slug of an `integration_execute` tool call, or undefined
 * for any other tool. The action lives in `input.action` (the entry may arrive
 * MCP-prefixed — `toolShortName` strips that). Tolerates a malformed input
 * (null, non-object, missing / non-string / empty `action`) by returning
 * undefined, so a half-streamed call never drives a branded row.
 */
export function integrationActionOf(tool: ToolEntry): string | undefined {
  if (toolShortName(tool.name) !== "integration_execute") return undefined;
  const input = tool.input;
  if (!input || typeof input !== "object") return undefined;
  const action = (input as { action?: unknown }).action;
  return typeof action === "string" && action.length > 0 ? action : undefined;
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
  return getToolActionLabel(name, false, toolLabels ?? labels?.toolLabels);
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
 * Identity used to fold consecutive identical steps into one "xN" header row
 * (PRODUCT-1226): two tools are "the same activity" when they would render the
 * same header line — the same integration action, the same classified command
 * activity, or the same tool verb. Coarser than input equality on purpose:
 * creating 27 different Linear issues is one repeated activity.
 */
function toolRepeatKey(tool: ToolEntry): string {
  const action = integrationActionOf(tool);
  if (action) return `integration:${action}`;
  const activity = commandActivityOf(tool);
  if (activity) {
    return activity.kind === "web" ? `web:${activity.host ?? ""}` : "python";
  }
  return `tool:${toolShortName(tool.name).toLowerCase()}`;
}

/**
 * How many trailing consecutive tools (across segment boundaries) share the
 * current tool's activity identity. 0 when no tool has run; a different
 * activity in between resets the run — the counter narrates "the SAME step,
 * again", never a total.
 */
export function countTrailingRepeats(segments: ChatProcessSegment[]): number {
  const tools = segments.flatMap((segment) => segment.tools);
  if (tools.length === 0) return 0;
  const key = toolRepeatKey(tools[tools.length - 1]);
  let count = 0;
  for (let i = tools.length - 1; i >= 0; i--) {
    if (toolRepeatKey(tools[i]) !== key) break;
    count++;
  }
  return count;
}

/** The " x3" suffix for a repeated activity; empty until the second repeat. */
function repeatedLabel(
  label: string,
  count: number,
  labels?: ChatProcessLabels,
): string {
  return (
    labels?.repeatLabel?.(label, count) ??
    (count > 1 ? `${label} x${count}` : label)
  );
}

/** The header variant determines its leading icon and localized label. */
export type ProcessHeader =
  | { kind: "brand"; brand: ChatActionBrand; count: number }
  | { kind: "activity"; activity: CommandActivity; label: string }
  | { kind: "tool"; label: string; toolName: string }
  | { kind: "text"; label: string };

/** Keep the latest activity visible through reasoning gaps until the turn settles. */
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
