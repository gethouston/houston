import type { ExtensionFactory } from "@earendil-works/pi-coding-agent";

/**
 * pi 1.7.0 gives Copilot's Claude rows prompt-cache lifetimes, so its idle
 * cache warmer re-sends the last request every few minutes for up to 30
 * minutes after a turn. pi prices that by token, but Copilot bills per
 * request, and a replay of a turn's opening request carries
 * `X-Initiator: user`, so each refresh can spend one of the person's
 * premium requests. Every other provider keeps pi's decision.
 */
export function makeCopilotCacheWarmingStop(): ExtensionFactory {
  return (pi) => {
    pi.on("cache_warming_decision", (_event, ctx) =>
      ctx.model?.provider === "github-copilot" ? { action: "stop" } : undefined,
    );
  };
}
