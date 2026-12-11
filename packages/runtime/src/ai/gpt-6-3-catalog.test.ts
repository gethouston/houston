import { getSupportedThinkingLevels } from "@earendil-works/pi-ai";
import { getModel, getModels } from "@earendil-works/pi-ai/compat";
import { builtinProviders } from "@earendil-works/pi-ai/providers/all";
import { expect, test } from "vitest";
import { buildProviderCatalog } from "../../../host/src/providers/pi-catalog";
import { CODEX_PROVIDER_ID } from "./codex-offered";
import { piModelIds } from "./pi-catalog";
import { safeModelIds } from "./providers";

// The pi-ai 1.9.1 patch adds this row to pi's JSON catalogs, which also type
// its model id union.
const ID = "gpt-6.3-astra";

// OpenAI's published prices: standard tier, then the whole request at 2x input
// and cache and 1.5x output once input passes 272k tokens.
const COST = {
  input: 8,
  output: 40,
  cacheRead: 0.4,
  cacheWrite: 10,
  tiers: [
    {
      inputTokensAbove: 272_000,
      input: 16,
      output: 60,
      cacheRead: 0.8,
      cacheWrite: 20,
    },
  ],
};

// The API refuses effort none and minimal. Codex sends minimal as low, the
// same as gpt-6.2-astra; the API path has no minimal at all.
const THINKING = {
  openai: {
    off: null,
    minimal: null,
    low: "low",
    medium: "medium",
    high: "high",
    xhigh: "xhigh",
    max: "max",
  },
  "openai-codex": {
    off: null,
    minimal: "low",
    low: "low",
    medium: "medium",
    high: "high",
    xhigh: "xhigh",
    max: "max",
  },
} as const;

// Never `off`. The app's effort picker drops Codex's `minimal` too, since it
// starts at low (`deriveEffortLevels`).
const LEVELS = {
  openai: ["low", "medium", "high", "xhigh", "max"],
  "openai-codex": ["minimal", "low", "medium", "high", "xhigh", "max"],
};

test.each(["openai", "openai-codex"] as const)(
  "%s gpt-6.3-astra carries the published shape on every read path",
  (provider) => {
    const model = getModel(provider, ID);
    const sibling = getModel(provider, "gpt-6.2-astra");
    expect(model).toMatchObject({
      id: "gpt-6.3-astra",
      name: "GPT-6.3 Astra",
      provider,
      api: sibling.api,
      baseUrl: sibling.baseUrl,
      // pi caps the 1.05M API window at the 272k long-context price threshold
      // on `openai`; 272k is also Codex's default window.
      contextWindow: 272_000,
      maxTokens: 128_000,
      reasoning: true,
      input: ["text", "image"],
      cost: COST,
      thinkingLevelMap: THINKING[provider],
      compat: sibling.compat,
      inputLimits: sibling.inputLimits,
    });
    expect(getSupportedThinkingLevels(model)).toEqual(LEVELS[provider]);
    expect(getModels(provider).find((m) => m.id === ID)).toEqual(model);
    expect(
      builtinProviders()
        .find((p) => p.id === provider)
        ?.getModels()
        .find((m) => m.id === ID),
    ).toEqual(model);
    expect(piModelIds(provider)).toContain(ID);
  },
);

test("only the openai and openai-codex catalogs carry it", () => {
  for (const provider of [
    "azure-openai-responses",
    "github-copilot",
    "openrouter",
    "vercel-ai-gateway",
  ])
    expect(piModelIds(provider).some((id) => id.includes("6.3-astra"))).toBe(
      false,
    );
});

test("GET /v1/catalog lists it with the efforts each path accepts", () => {
  expect(safeModelIds(CODEX_PROVIDER_ID)).toContain(ID);
  for (const provider of ["openai", "openai-codex"] as const) {
    const row = buildProviderCatalog()
      .find((p) => p.id === provider)
      ?.models.find((m) => m.id === ID);
    expect(row, provider).toMatchObject({
      name: "GPT-6.3 Astra",
      contextWindow: 272_000,
      maxTokens: 128_000,
      reasoning: true,
      vision: true,
      pricing: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
    });
    expect(row?.runsAs, provider).toBeUndefined();
    expect(row?.thinkingLevels, provider).toEqual(LEVELS[provider]);
  }
});
