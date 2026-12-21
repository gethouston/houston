import type {
  EffortLevel,
  ThinkingConfig,
} from "@anthropic-ai/claude-agent-sdk";
import type { ThinkingLevel } from "../types";

/**
 * The reasoning knobs the Claude Agent SDK takes for one query: a `thinking`
 * config (adaptive) plus an `effort` level that guides how deep the model
 * reasons. Both are set together so a level maps to an unambiguous SDK request.
 */
export interface SdkEffort {
  thinking: ThinkingConfig;
  effort: EffortLevel;
}

/**
 * Map pi's `ThinkingLevel` to the SDK's `{ thinking, effort }`.
 *
 * - `minimal` / `low` — reasoning ON at the lowest effort.
 * - `medium` / `high` / `xhigh` — reasoning ON at the matching SDK effort.
 *
 * Reasoning is never disabled: Houston never turns thinking off on the
 * anthropic lineup (Sonnet 5.6, Opus 5.6, Fable 5.2, Haiku 5.5). A stored
 * `minimal` takes the lowest effort they all support.
 */
export function toSdkEffort(level: ThinkingLevel): SdkEffort {
  switch (level) {
    case "minimal":
    case "low":
      return { thinking: { type: "adaptive" }, effort: "low" };
    case "medium":
      return { thinking: { type: "adaptive" }, effort: "medium" };
    case "high":
      return { thinking: { type: "adaptive" }, effort: "high" };
    case "xhigh":
      return { thinking: { type: "adaptive" }, effort: "xhigh" };
  }
}
