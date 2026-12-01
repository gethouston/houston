import { canonicalModelId } from "@houston/domain/canonical-model-id";
import { expect, test } from "vitest";
import { piModelIds } from "./pi-catalog";
import { ModelNotOfferedError } from "./provider-error";
import { safeGetModel } from "./providers";

// pi 1.7.0 removed these rows without a same-tier successor whose price and
// geography can be preserved. Zero catalog prices do not establish that Ant
// Ling's new rows are free; its current price page lists paid usage.
const retired = [
  ["amazon-bedrock", "us.amazon.nova-premier-v1:0"],
  ["amazon-bedrock", "apac.anthropic.claude-sonnet-4-20250514-v1:0"],
  ["amazon-bedrock", "eu.anthropic.claude-fable-5"],
  ["amazon-bedrock", "jp.anthropic.claude-sonnet-5"],
  ["ant-ling", "Ling-2.6-1T"],
  ["ant-ling", "Ling-2.6-flash"],
  ["ant-ling", "Ring-2.6-1T"],
  ["cloudflare-ai-gateway", "workers-ai/@cf/qwen/qwen3-30b-a3b-fp8"],
  ["cloudflare-ai-gateway", "workers-ai/@cf/moonshotai/kimi-k2.6"],
  ["cloudflare-ai-gateway", "workers-ai/@cf/nvidia/nemotron-3-120b-a12b"],
  ["cloudflare-ai-gateway", "workers-ai/@cf/deepseek-ai/deepseek-v4-pro-0813"],
  ["cloudflare-ai-gateway", "workers-ai/@cf/moonshotai/kimi-k2.7-code"],
  ["cloudflare-ai-gateway", "workers-ai/@cf/zai-org/glm-5.3-flash"],
  ["cloudflare-workers-ai", "@cf/moonshotai/kimi-k2.6"],
  ["cloudflare-workers-ai", "@cf/moonshotai/kimi-k2.7-code"],
  ["cloudflare-workers-ai", "@cf/zai-org/glm-5.3-flash"],
  ["cloudflare-workers-ai", "@cf/deepseek-ai/deepseek-v4-pro-0813"],
  ["cloudflare-workers-ai", "@cf/nvidia/nemotron-3-120b-a12b"],
  ["cloudflare-workers-ai", "@cf/qwen/qwen3-30b-a3b-fp8"],
  ["openrouter", "unbiased/pareto-26.10-preview"],
  ["openrouter", "~unbiased/pareto-latest"],
  ["openrouter", "inclusionai/ling-3.2-flash:free"],
  ["openrouter", "unbiased/pareto-26.9"],
  ["openrouter", "unbiased/pareto-26.10"],
  ["together", "openai/gpt-oss-120b"],
  ["together", "deepseek-ai/DeepSeek-V4-Pro-0813"],
] as const;

test.each(retired)(
  "pi 1.7.0 keeps %s / %s for the switch-model card",
  (provider, stale) => {
    expect(piModelIds(provider)).not.toContain(stale);
    expect(canonicalModelId(provider, stale)).toBe(stale);
    expect(() => safeGetModel(provider, stale, true)).toThrow(
      ModelNotOfferedError,
    );
  },
);
