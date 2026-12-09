import { canonicalModelId } from "@houston/domain/canonical-model-id";
import { expect, test } from "vitest";
import { piModelIds } from "./pi-catalog";
import { ModelNotOfferedError } from "./provider-error";
import { safeGetModel } from "./providers";

// pi 1.7.0 and 1.8.0 removed these rows without a same-tier successor whose
// price and geography can be preserved. Zero catalog prices do not establish
// that Ant Ling's new rows are free; its current price page lists paid usage.
const retiredIn170 = [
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

// A rename needs the same provider's successor in the same model line (a
// newer generation qualifies; another size or tier such as Flash, Lite, Air or
// batch does not) at an equal or lower price on every rate, with no smaller
// window, output cap or input types. A cache-read rate where the old row
// listed none counts as higher. Free pins never move onto paid or
// `contributor` (data-sharing) rows.
const retiredIn180 = [
  ["baseten", "deepseek-ai/DeepSeek-V4-Flash-0731"],
  ["baseten", "nvidia/NVIDIA-Nemotron-3-Ultra-550B-A55B"],
  ["baseten", "openai/gpt-oss-120b"],
  ["google-vertex", "gemini-2.5-flash"],
  ["google-vertex", "gemini-2.5-flash-lite"],
  ["google-vertex", "gemini-2.5-pro"],
  ["huggingface", "deepseek-ai/DeepSeek-R1"],
  ["huggingface", "deepseek-ai/DeepSeek-V3-0324"],
  ["huggingface", "inclusionAI/Ling-3.0-flash-Fin"],
  ["huggingface", "inclusionAI/Ling-3.1-flash"],
  ["huggingface", "meta-llama/Llama-3.2-1B-Instruct"],
  ["huggingface", "MiniMaxAI/MiniMax-M2"],
  ["huggingface", "MiniMaxAI/MiniMax-M2.1"],
  ["huggingface", "moonshotai/Kimi-K2-Instruct"],
  ["huggingface", "moonshotai/Kimi-K2-Instruct-0905"],
  ["huggingface", "NousResearch/Hermes-3-Llama-3.1-70B"],
  ["huggingface", "nvidia/NVIDIA-Nemotron-3.5-Super-VL-120B-A12B-NVFP4"],
  ["huggingface", "Qwen/Qwen3-235B-A22B-Thinking-2507"],
  ["huggingface", "Qwen/Qwen3-8B"],
  ["huggingface", "Qwen/Qwen3.5-122B-A10B"],
  ["huggingface", "Qwen/Qwen3.8-Flash-Next-FP8"],
  ["huggingface", "stepfun-ai/Step-3.5-Flash"],
  ["huggingface", "stepfun-ai/Step-3.7-Flash"],
  ["huggingface", "tencent/Hy3"],
  ["huggingface", "tencent/Hy4-preview"],
  ["huggingface", "XiaomiMiMo/MiMo-V2.5"],
  ["huggingface", "XiaomiMiMo/MiMo-V2.5-Pro"],
  ["huggingface", "zai-org/GLM-4.5-Air"],
  ["huggingface", "zai-org/GLM-4.5V"],
  ["huggingface", "zai-org/GLM-4.6V"],
  ["huggingface", "zai-org/GLM-4.6V-Flash"],
  ["nvidia", "google/gemma-3-12b-it"],
  ["nvidia", "google/gemma-3-4b-it"],
  ["nvidia", "nvidia/cosmos-reason2-8b"],
  ["opencode-go", "beam-free"],
  ["opencode-go", "hungerg-free"],
  ["opencode-go", "hy4-flash-free"],
  ["opencode-go", "kimi-k2.7-code"],
  ["opencode", "beam-free"],
  ["opencode", "kimi-k2.7-code"],
  ["openrouter", "google/gemini-2.5-flash"],
  ["openrouter", "google/gemini-2.5-pro"],
  ["openrouter", "inclusionai/ling-3.0-tiny"],
  ["openrouter", "inclusionai/ling-3.2-flash"],
  ["openrouter", "moonshotai/kimi-k2"],
  ["openrouter", "moonshotai/kimi-k2-0905"],
  ["openrouter", "nex-agi/nex-n2.5-pro"],
  ["openrouter", "nex-agi/nex-n2.6"],
  ["openrouter", "openai/gpt-4-turbo:batch"],
  ["openrouter", "openai/gpt-4.1-nano:batch"],
  ["openrouter", "openai/o3-mini:batch"],
  ["openrouter", "openai/o4-mini:batch"],
  ["openrouter", "qwen/qwen3-235b-a22b-thinking-2507"],
  ["openrouter", "z-ai/glm-5.2:batch"],
  ["together", "Prism-ML/Ternary-Bonsai-27B"],
  ["vercel-ai-gateway", "google/gemini-2.5-flash-batch"],
  ["vercel-ai-gateway", "google/gemini-2.5-pro-batch"],
  ["vercel-ai-gateway", "reflection/beam-free"],
  ["zai-coding-cn", "glm-4.6v"],
  ["zai-coding-cn", "glm-5.3-highspeed"],
] as const;

test.each([...retiredIn170, ...retiredIn180])(
  "pi 1.8.0 keeps %s / %s for the switch-model card",
  (provider, stale) => {
    expect(piModelIds(provider)).not.toContain(stale);
    expect(canonicalModelId(provider, stale)).toBe(stale);
    expect(() => safeGetModel(provider, stale, true)).toThrow(
      ModelNotOfferedError,
    );
  },
);
