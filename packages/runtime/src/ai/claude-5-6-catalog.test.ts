import { getSupportedThinkingLevels } from "@earendil-works/pi-ai";
import { getModel, getModels } from "@earendil-works/pi-ai/compat";
import { builtinProviders } from "@earendil-works/pi-ai/providers/all";
import { resolveModelWindow } from "@houston/protocol";
import { expect, test } from "vitest";
import { piModelIds } from "./pi-catalog";

test.each([
  ["opus", 4, 20, 0.2, 5],
  ["sonnet", 2, 10, 0.1, 2.5],
] as const)(
  "Claude %s 5.6 agrees across every pi registry read",
  (family, input, output, cacheRead, cacheWrite) => {
    const id = `claude-${family}-5-6` as const;
    const model = getModels("anthropic").find((row) => row.id === id);
    expect(model).toMatchObject({
      id,
      provider: "anthropic",
      contextWindow: 1_000_000,
      maxTokens: 128_000,
      reasoning: true,
      cost: { input, output, cacheRead, cacheWrite },
      thinkingLevelMap: {
        off: null,
        minimal: null,
        low: "low",
        medium: "medium",
        high: "high",
        xhigh: "xhigh",
        max: "max",
      },
      compat: { forceAdaptiveThinking: true, supportsTemperature: false },
    });
    if (!model) throw new Error(`${id} missing`);
    expect(getModel("anthropic", id)).toEqual(model);
    expect(
      builtinProviders()
        .find((provider) => provider.id === "anthropic")
        ?.getModels()
        .find((row) => row.id === id),
    ).toEqual(model);
    expect(piModelIds("anthropic")).toContain(id);
    expect(getSupportedThinkingLevels(model)).toEqual([
      "low",
      "medium",
      "high",
      "xhigh",
      "max",
    ]);
    expect(resolveModelWindow("anthropic", id, model.contextWindow)).toEqual({
      default: 1_000_000,
      max: 1_000_000,
    });
  },
);
