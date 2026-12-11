import { canonicalModelId } from "@houston/domain/canonical-model-id";
import { expect, test } from "vitest";
import { buildProviderCatalog } from "../../../host/src/providers/pi-catalog";
import { piModelIds } from "./pi-catalog";
import { ModelNotOfferedError } from "./provider-error";
import { providerDefaultModel, safeGetModel } from "./providers";

const RATES = ["input", "output", "cacheRead", "cacheWrite"] as const;
type Rates = Record<(typeof RATES)[number], number>;
type Priced = Rates & {
  tiers?: readonly (Rates & { inputTokensAbove: number })[];
};

/** The rates pi bills a prompt of `inputTokens` at (its `calculateCost` rule). */
function rateAt(cost: Priced, inputTokens: number): Rates {
  let rates: Rates = cost;
  let matched = -1;
  for (const tier of cost.tiers ?? [])
    if (
      inputTokens > tier.inputTokensAbove &&
      tier.inputTokensAbove > matched
    ) {
      rates = tier;
      matched = tier.inputTokensAbove;
    }
  return rates;
}

const free = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const neon = { input: 3, output: 15, cacheRead: 0.15, cacheWrite: 0 };
const argon = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 0 };
const grok = {
  input: 2,
  output: 6,
  cacheRead: 0.5,
  cacheWrite: 0,
  tiers: [
    {
      inputTokensAbove: 200_000,
      input: 4,
      output: 12,
      cacheRead: 1,
      cacheWrite: 0,
    },
  ],
};
const sol56 = {
  input: 5,
  output: 30,
  cacheRead: 0.5,
  cacheWrite: 6.25,
  tiers: [
    {
      inputTokensAbove: 272_000,
      input: 10,
      output: 45,
      cacheRead: 1,
      cacheWrite: 12.5,
    },
  ],
};
const T = ["text"] as const;
const TI = ["text", "image"] as const;

// Each removed row at its pi 1.9.0 price and limits: [provider, stale,
// successor, cost, contextWindow, maxTokens, input].
const renamed = [
  [
    "github-copilot",
    "claude-fable-5",
    "claude-fable-5.2",
    { input: 10, output: 50, cacheRead: 1, cacheWrite: 12.5 },
    1_000_000,
    128_000,
    TI,
  ],
  [
    "github-copilot",
    "gemini-4-argon",
    "gemini-4-carbon",
    argon,
    1_048_576,
    65_536,
    TI,
  ],
  ["github-copilot", "grok-4.6", "grok-4.7", grok, 500_000, 128_000, TI],
  [
    "huggingface",
    "Qwen/Qwen2.5-Coder-32B-Instruct",
    "Qwen/Qwen3-Coder-30B-A3B-Instruct",
    { input: 0.66, output: 1, cacheRead: 0, cacheWrite: 0 },
    32_768,
    8_192,
    T,
  ],
  [
    "huggingface",
    "Qwen/Qwen2.5-VL-72B-Instruct",
    "Qwen/Qwen3-VL-235B-A22B-Instruct",
    { input: 0.8, output: 1, cacheRead: 0.4, cacheWrite: 0 },
    128_000,
    8_192,
    TI,
  ],
  ["opencode", "flint-40b-free", "flint-v1.1-free", free, 262_144, 65_536, T],
  ["radius", "balanced", "gemini-4-neon", neon, 1_048_576, 65_536, TI],
  [
    "radius",
    "cheap",
    "deepseek-v4.1-flash",
    { input: 0.3, output: 1.2, cacheRead: 0.006, cacheWrite: 0 },
    1_000_000,
    131_072,
    TI,
  ],
  ["radius", "precise", "gpt-5.6-sol", sol56, 272_000, 128_000, TI],
  [
    "radius",
    "claude-opus-4-5",
    "claude-opus-5-5",
    { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
    200_000,
    64_000,
    TI,
  ],
  ["radius", "gemini-4-argon", "gemini-4-carbon", argon, 1_048_576, 32_768, TI],
] as const;

test.each(renamed)(
  "pi 1.9.1 runs %s / %s on %s within its old price and limits",
  (provider, stale, successor, old: Priced, window, output, input) => {
    expect(piModelIds(provider)).not.toContain(stale);
    expect(canonicalModelId(provider, stale)).toBe(successor);
    const model = safeGetModel(provider, successor, true);
    expect(model.id).toBe(successor);
    expect(model.provider).toBe(provider);
    expect(model.contextWindow).toBeGreaterThanOrEqual(window);
    expect(model.maxTokens).toBeGreaterThanOrEqual(output);
    for (const kind of input) expect(model.input).toContain(kind);
    // Every prompt size where either row's price changes.
    const sizes = [
      0,
      ...[...(old.tiers ?? []), ...(model.cost.tiers ?? [])].map(
        (t) => t.inputTokensAbove + 1,
      ),
    ];
    for (const size of sizes)
      for (const rate of RATES)
        expect(
          rateAt(model.cost, size)[rate],
          `${rate} above ${size}`,
        ).toBeLessThanOrEqual(rateAt(old, size)[rate]);
    const row = buildProviderCatalog()
      .find((p) => p.id === provider)
      ?.models.find((m) => m.id === stale);
    expect(row?.runsAs).toBe(successor);
  },
);

// No successor keeps the model line at no higher price, or a free pin free.
// Copilot's older Flash ids lost their 3.8 Flash target with it.
const retired = [
  ["github-copilot", "gemini-3.5-flash"],
  ["github-copilot", "gemini-3.6-flash"],
  ["github-copilot", "gemini-3.7-flash"],
  ["github-copilot", "gemini-3.8-flash"],
  ["github-copilot", "kimi-k3"],
  ["huggingface", "deepseek-ai/DeepSeek-R1-0528"],
  ["huggingface", "deepseek-ai/DeepSeek-V3-0324"],
  ["huggingface", "google/gemma-3-4b-it"],
  ["huggingface", "meta-llama/Llama-3.2-3B-Instruct"],
  ["huggingface", "meta-llama/Llama-4-Scout-17B-16E-Instruct"],
  // Dropped in pi 1.8.0; its GLM-5.3 rename went when 5.3 began charging cache
  // reads, which GLM-4.5 never did.
  ["huggingface", "zai-org/GLM-4.5"],
  ["opencode", "tinsel-alpha-free"],
  ["openrouter", "particle-ai/particle-1:free"],
] as const;

test.each(retired)(
  "pi 1.9.1 keeps %s / %s for the switch-model card",
  (provider, stale) => {
    expect(piModelIds(provider)).not.toContain(stale);
    expect(canonicalModelId(provider, stale)).toBe(stale);
    expect(() => safeGetModel(provider, stale, true)).toThrow(
      ModelNotOfferedError,
    );
  },
);

test("an unpinned Radius turn starts on pi's Radius default, not its first row", () => {
  expect(providerDefaultModel("radius")).toBe("deepseek-v4.1-flash");
  expect(piModelIds("radius")).toContain("deepseek-v4.1-flash");
  expect(piModelIds("radius")[0]).not.toBe("deepseek-v4.1-flash");
});
