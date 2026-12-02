import type { ChatProcessSegment } from "./chat-process-groups";
import type { ChatProcessLabels } from "./chat-process-labels";
import { commandActivityOf } from "./command-activity";
import type { ToolEntry } from "./feed-to-messages";
import { toolShortName } from "./tool-labels";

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
export function repeatedLabel(
  label: string,
  count: number,
  labels?: ChatProcessLabels,
): string {
  return (
    labels?.repeatLabel?.(label, count) ??
    (count > 1 ? `${label} x${count}` : label)
  );
}
