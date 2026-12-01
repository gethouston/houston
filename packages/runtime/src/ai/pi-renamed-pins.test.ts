import { canonicalModelId } from "@houston/domain/canonical-model-id";
import { expect, test } from "vitest";
import { piModelIds } from "./pi-catalog";
import { safeGetModel } from "./providers";

// Prices are the removed rows' pi 1.6.1 rates per million tokens. A rename
// keeps the provider and geography, and cannot raise any of these rates.
const renamed = [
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

test.each(renamed)(
  "pi 1.7.0 runs %s / %s on %s within its old price",
  (provider, stale, successor, ceiling) => {
    expect(piModelIds(provider)).not.toContain(stale);
    expect(canonicalModelId(provider, stale)).toBe(successor);
    const model = safeGetModel(provider, successor, true);
    expect(model.id).toBe(successor);
    expect(model.provider).toBe(provider);
    for (const rate of ["input", "output", "cacheRead", "cacheWrite"] as const)
      expect(model.cost[rate], rate).toBeLessThanOrEqual(ceiling[rate]);
  },
);
