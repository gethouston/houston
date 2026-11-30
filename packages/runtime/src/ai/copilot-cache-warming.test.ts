import { expect, test } from "vitest";
import { makeCopilotCacheWarmingStop } from "./copilot-cache-warming";

type Handler = (event: unknown, ctx: unknown) => unknown;

function decide(provider: string | undefined): unknown {
  let handler: Handler | undefined;
  const pi = {
    on: (event: string, h: Handler) => {
      if (event === "cache_warming_decision") handler = h;
    },
  };
  makeCopilotCacheWarmingStop()(pi as never);
  const event = { type: "cache_warming_decision", action: "warm" };
  return handler?.(event, {
    model: provider ? { provider } : undefined,
  });
}

test("a Copilot chat never sends cache warming refreshes", () => {
  expect(decide("github-copilot")).toEqual({ action: "stop" });
});

test("other providers keep pi's own warming decision", () => {
  expect(decide("anthropic")).toBeUndefined();
  expect(decide(undefined)).toBeUndefined();
});
