import { canonicalModelId } from "@houston/domain/canonical-model-id";
import { expect, test } from "vitest";
import { isApiKeyProvider } from "../../../host/src/providers/api-key";
import { buildProviderCatalog } from "../../../host/src/providers/pi-catalog";
import { piModelIds, piProviderIds } from "./pi-catalog";
import { ModelNotOfferedError } from "./provider-error";
import { safeGetModel } from "./providers";

// pi 1.8.0 prices and limits. Every old long-context tier costs at least its
// base rate, so comparing every successor tier to that base preserves both.
const renamed = [
  [
    "opencode",
    "claude-sonnet-4-5",
    "claude-sonnet-4-6",
    {
      cost: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
      contextWindow: 200000,
      maxTokens: 64000,
      input: ["text", "image"],
    },
  ],
  [
    "opencode-go",
    "hy4-preview",
    "hy4",
    {
      cost: { input: 0.834, output: 2.501, cacheRead: 0.042, cacheWrite: 0 },
      contextWindow: 1048576,
      maxTokens: 65536,
      input: ["text"],
    },
  ],
  [
    "openrouter",
    "mistralai/mistral-large",
    "mistralai/mistral-large-4-0",
    {
      cost: { input: 2, output: 6, cacheRead: 0.2, cacheWrite: 0 },
      contextWindow: 128000,
      maxTokens: 102400,
      input: ["text"],
    },
  ],
  [
    "openrouter",
    "mistralai/mistral-large-2407",
    "mistralai/mistral-large-4-0",
    {
      cost: { input: 2, output: 6, cacheRead: 0.2, cacheWrite: 0 },
      contextWindow: 131072,
      maxTokens: 104857,
      input: ["text"],
    },
  ],
  [
    "openrouter",
    "openai/gpt-4",
    "openai/gpt-4o-2024-05-13",
    {
      cost: { input: 30, output: 60, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 8191,
      maxTokens: 4096,
      input: ["text"],
    },
  ],
  [
    "openrouter",
    "tencent/hy4-preview",
    "tencent/hy4",
    {
      cost: { input: 0.834, output: 2.501, cacheRead: 0.042, cacheWrite: 0 },
      contextWindow: 1048576,
      maxTokens: 64000,
      input: ["text"],
    },
  ],
  [
    "qwen-token-plan",
    "glm-5",
    "glm-5.1",
    {
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 202752,
      maxTokens: 16384,
      input: ["text"],
    },
  ],
  [
    "qwen-token-plan",
    "kimi-k2.5",
    "kimi-k2.6",
    {
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 262144,
      maxTokens: 98304,
      input: ["text", "image"],
    },
  ],
  [
    "qwen-token-plan-cn",
    "glm-5",
    "glm-5.1",
    {
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 202752,
      maxTokens: 16384,
      input: ["text"],
    },
  ],
  [
    "qwen-token-plan-cn",
    "kimi-k2.5",
    "kimi-k2.6",
    {
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 262144,
      maxTokens: 98304,
      input: ["text", "image"],
    },
  ],
] as const;

test.each(renamed)(
  "pi 1.9.0 runs %s / %s on %s within its old limits",
  (provider, stale, successor, old) => {
    expect(piModelIds(provider)).not.toContain(stale);
    expect(canonicalModelId(provider, stale)).toBe(successor);
    const model = safeGetModel(provider, successor, true);
    expect(model.id).toBe(successor);
    expect(model.provider).toBe(provider);
    expect(model.contextWindow).toBeGreaterThanOrEqual(old.contextWindow);
    expect(model.maxTokens).toBeGreaterThanOrEqual(old.maxTokens);
    for (const input of old.input) expect(model.input).toContain(input);
    for (const tier of [model.cost, ...(model.cost.tiers ?? [])])
      for (const rate of [
        "input",
        "output",
        "cacheRead",
        "cacheWrite",
      ] as const)
        expect(tier[rate], rate).toBeLessThanOrEqual(old.cost[rate]);
    const row = buildProviderCatalog()
      .find((p) => p.id === provider)
      ?.models.find((m) => m.id === stale);
    expect(row?.runsAs).toBe(successor);
  },
);

// No successor preserves the model line, all four prices and output limits.
const retired = [
  ["opencode-go", "hy3"],
  ["openrouter", "amazon/nova-premier-v1"],
  ["openrouter", "baidu/ernie-5.5-flash-preview:free"],
  ["openrouter", "mistralai/devstral-2512"],
  ["openrouter", "mistralai/mistral-saba"],
  ["openrouter", "mistralai/mixtral-8x22b-instruct"],
  ["openrouter", "openai/gpt-3.5-turbo-0613"],
  ["openrouter", "openai/gpt-3.5-turbo-16k"],
  ["openrouter", "ricursiveai/ripple-65b-preview"],
  ["qwen-token-plan-cn", "MiniMax-M2.5"],
  ["qwen-token-plan", "MiniMax-M2.5"],
  ["together", "reflection/Beam-1.0-501B-A23B"],
] as const;

test.each(retired)(
  "pi 1.9.0 keeps %s / %s for the switch-model card",
  (provider, stale) => {
    expect(piModelIds(provider)).not.toContain(stale);
    expect(canonicalModelId(provider, stale)).toBe(stale);
    expect(() => safeGetModel(provider, stale, true)).toThrow(
      ModelNotOfferedError,
    );
  },
);

// pi 1.9.1 dropped Hugging Face's DeepSeek V3 0324 again (./pi-191-pins.test.ts).
test.each([
  ["baseten", "openai/gpt-oss-120b"],
  ["openrouter", "inclusionai/ling-3.2-flash"],
])("pi 1.9.0 restores %s / %s", (provider, id) => {
  expect(piModelIds(provider)).toContain(id);
  expect(safeGetModel(provider, id, true).id).toBe(id);
});

test("AI Ultra stays outside Houston's provider and connection lists", () => {
  expect(piProviderIds()).not.toContain("google-ai-ultra");
  expect(isApiKeyProvider("google-ai-ultra")).toBe(false);
  expect(buildProviderCatalog().map((p) => p.id)).not.toContain(
    "google-ai-ultra",
  );
});
