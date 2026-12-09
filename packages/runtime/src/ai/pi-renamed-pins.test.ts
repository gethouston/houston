import { canonicalModelId } from "@houston/domain/canonical-model-id";
import { expect, test } from "vitest";
import { piModelIds } from "./pi-catalog";
import { safeGetModel } from "./providers";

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

// Prices are each removed row's rates per million tokens in the last pi that
// shipped it, with its long-context tiers when it had any. A rename keeps the
// provider and geography, and cannot raise any rate at any prompt size. Rows
// pi 1.7.0 removed, at their 1.6.1 rates:
const renamedIn170 = [
  [
    "amazon-bedrock",
    "jp.anthropic.claude-opus-5",
    "jp.anthropic.claude-opus-5-5",
    {
      input: 5.5,
      output: 27.5,
      cacheRead: 0.55,
      cacheWrite: 6.875,
    },
  ],
  [
    "amazon-bedrock",
    "eu.anthropic.claude-sonnet-4-20250514-v1:0",
    "eu.anthropic.claude-sonnet-5-5",
    {
      input: 3,
      output: 15,
      cacheRead: 0.3,
      cacheWrite: 3.75,
    },
  ],
  [
    "amazon-bedrock",
    "us.anthropic.claude-sonnet-4-20250514-v1:0",
    "us.anthropic.claude-sonnet-5-5",
    {
      input: 3,
      output: 15,
      cacheRead: 0.3,
      cacheWrite: 3.75,
    },
  ],
  [
    "amazon-bedrock",
    "global.anthropic.claude-sonnet-4-20250514-v1:0",
    "global.anthropic.claude-sonnet-4-6",
    {
      input: 3,
      output: 15,
      cacheRead: 0.3,
      cacheWrite: 3.75,
    },
  ],
  [
    "cloudflare-ai-gateway",
    "workers-ai/@cf/zai-org/glm-5.2",
    "workers-ai/@cf/zai-org/glm-5.3",
    {
      input: 1.4,
      output: 4.4,
      cacheRead: 0.26,
      cacheWrite: 0,
    },
  ],
  [
    "cloudflare-ai-gateway",
    "workers-ai/@cf/deepseek-ai/deepseek-v4-flash-0731",
    "workers-ai/@cf/deepseek-ai/deepseek-v4.1-flash-1017",
    {
      input: 0.44,
      output: 1.32,
      cacheRead: 0.014,
      cacheWrite: 0,
    },
  ],
  [
    "cloudflare-workers-ai",
    "@cf/deepseek-ai/deepseek-v4-flash-0731",
    "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
    {
      input: 0.44,
      output: 1.32,
      cacheRead: 0.014,
      cacheWrite: 0,
    },
  ],
  [
    "cloudflare-workers-ai",
    "@cf/zai-org/glm-5.2",
    "@cf/zai-org/glm-5.3",
    {
      input: 1.4,
      output: 4.4,
      cacheRead: 0.26,
      cacheWrite: 0,
    },
  ],
  [
    "qwen-token-plan-cn",
    "qwen4-max-preview",
    "qwen4-max",
    {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    },
  ],
  [
    "qwen-token-plan-individual-cn",
    "qwen4-max-preview",
    "qwen4-max",
    {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    },
  ],
  [
    "qwen-token-plan-individual",
    "qwen4-max-preview",
    "qwen4-max",
    {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    },
  ],
  [
    "qwen-token-plan",
    "qwen4-max-preview",
    "qwen4-max",
    {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    },
  ],
] as const;

// Rows pi 1.8.0 removed, at their 1.7.0 rates. Anthropic's Sonnet 4.5 ids
// move by the family lineup rule rather than an alias row.
const renamedIn180 = [
  [
    "anthropic",
    "claude-sonnet-4-5",
    "claude-sonnet-5-5",
    { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  ],
  [
    "anthropic",
    "claude-sonnet-4-5-20250929",
    "claude-sonnet-5-5",
    { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  ],
  [
    "baseten",
    "deepseek-ai/DeepSeek-V4.1-Flash",
    "deepseek-ai/DeepSeek-V4.1-Flash-1017",
    { input: 0.3, output: 1.2, cacheRead: 0.007, cacheWrite: 0 },
  ],
  [
    "baseten",
    "deepseek-ai/DeepSeek-V4.1-Flash-Fast",
    "deepseek-ai/DeepSeek-V4.1-Flash-1017-Fast",
    { input: 0.6, output: 2.4, cacheRead: 0.014, cacheWrite: 0 },
  ],
  [
    "baseten",
    "zai-org/GLM-5.2-Fast",
    "zai-org/GLM-5.3-Fast",
    { input: 2.1, output: 6.6, cacheRead: 0.21, cacheWrite: 0 },
  ],
  [
    "huggingface",
    "moonshotai/Kimi-K2-Thinking",
    "moonshotai/Kimi-K2.6",
    { input: 0.6, output: 2.5, cacheRead: 0.15, cacheWrite: 0 },
  ],
  [
    "huggingface",
    "zai-org/GLM-4.5",
    "zai-org/GLM-5.3",
    { input: 0.6, output: 2.2, cacheRead: 0, cacheWrite: 0 },
  ],
  [
    "huggingface",
    "zai-org/GLM-5.1",
    "zai-org/GLM-5.3",
    { input: 1, output: 3.2, cacheRead: 0.2, cacheWrite: 0 },
  ],
  [
    "mistral",
    "glm-5-2",
    "zai-glm-5-3",
    { input: 1.4, output: 4.4, cacheRead: 0.14, cacheWrite: 0 },
  ],
  [
    "mistral",
    "zai-glm-5-2",
    "zai-glm-5-3",
    { input: 1.4, output: 4.4, cacheRead: 0.14, cacheWrite: 0 },
  ],
  [
    "opencode-go",
    "step-5-preview",
    "step-5",
    { input: 1, output: 2.7, cacheRead: 0.1, cacheWrite: 0 },
  ],
  [
    "openrouter",
    "anthropic/claude-sonnet-4.5:batch",
    "anthropic/claude-sonnet-4.6:batch",
    {
      input: 1.5,
      output: 7.5,
      cacheRead: 0.15,
      cacheWrite: 1.875,
      tiers: [
        {
          inputTokensAbove: 200000,
          input: 3,
          output: 11.25,
          cacheRead: 0.3,
          cacheWrite: 3.75,
        },
      ],
    },
  ],
  [
    "openrouter",
    "recursive/flint-v1.0:free",
    "recursive/flint-v1.1:free",
    { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  ],
  [
    "openrouter",
    "stepfun/step-5-preview",
    "stepfun/step-5",
    { input: 1, output: 2.7, cacheRead: 0.1, cacheWrite: 0 },
  ],
  [
    "openrouter",
    "upstage/solar-mini4",
    "upstage/solar-mini-4-5",
    { input: 0.05, output: 0.2, cacheRead: 0.005, cacheWrite: 0 },
  ],
  [
    "radius",
    "claude-sonnet-4-5",
    "claude-sonnet-5-5",
    { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
  ],
  [
    "vercel-ai-gateway",
    "recursive/flint-v1.0",
    "recursive/flint-v1.1",
    { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  ],
] as const;

test.each([...renamedIn170, ...renamedIn180])(
  "pi 1.8.0 runs %s / %s on %s within its old price",
  (provider, stale, successor, ceiling) => {
    expect(piModelIds(provider)).not.toContain(stale);
    expect(canonicalModelId(provider, stale)).toBe(successor);
    const model = safeGetModel(provider, successor, true);
    expect(model.id).toBe(successor);
    expect(model.provider).toBe(provider);
    const oldTiers = "tiers" in ceiling ? ceiling.tiers : [];
    const newTiers = model.cost.tiers ?? [];
    // Every prompt size where either row's price changes: a successor tier the
    // old row lacked must not price above the old row at that size either.
    const sizes = [
      0,
      ...[...oldTiers, ...newTiers].map((t) => t.inputTokensAbove + 1),
    ];
    for (const size of sizes)
      for (const rate of RATES)
        expect(
          rateAt(model.cost, size)[rate],
          `${rate} above ${size}`,
        ).toBeLessThanOrEqual(
          rateAt({ ...ceiling, tiers: oldTiers }, size)[rate],
        );
  },
);
