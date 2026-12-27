import { deepStrictEqual, strictEqual } from "node:assert";
import { before, describe, it } from "node:test";
import type { CatalogModelEntry, ProviderCatalog } from "@houston/protocol";
import { ANTHROPIC_LINEUP } from "@houston/sdk/provider-catalog";
import { labName, modelMarkId } from "../src/components/ai-hub/format.ts";
import { loadHubCatalog } from "../src/lib/ai-hub/catalog.ts";
import { buildPickerModels } from "../src/lib/chat-model-picker-map.ts";
import { PROVIDER_OVERRIDES } from "../src/lib/provider-overrides.ts";
import { VISIBLE_MODELS } from "../src/lib/provider-overrides/pi-catalog-filters.ts";
import {
  getContextWindowConfig,
  getEffortLevels,
  getModel,
  getProvider,
  getVisibleProviders,
  hydrateProviderCatalog,
  normalizeLegacyModel,
  validEffortOrDefault,
  validModelOrNull,
} from "../src/lib/providers.ts";
import { SAMPLE_CATALOG } from "./fixtures/sample-catalog.ts";

// The Anthropic card offers exactly the Claude lineup: Sonnet 5.6 (the
// default, first), Opus 5.6, Fable 5.2, Haiku 5.5. Its models come from pi (windows +
// effort) + the Houston override (labels, order); these lock in the hydrated
// result the picker reads.

const LINEUP = [
  "claude-sonnet-5-6",
  "claude-opus-5-6",
  "claude-fable-5-2",
  "claude-haiku-5-5",
];

describe("the app's Anthropic curation is the domain's Claude lineup", () => {
  it("shows exactly the lineup, and orders it as the lineup does", () => {
    deepStrictEqual(Object.values(ANTHROPIC_LINEUP), LINEUP);
    deepStrictEqual(
      [...(VISIBLE_MODELS.anthropic ?? [])].sort(),
      [...LINEUP].sort(),
    );
    deepStrictEqual(
      Object.keys(PROVIDER_OVERRIDES.anthropic?.models ?? {}),
      LINEUP,
    );
  });
});

/** The Anthropic picker rows, in the order the picker renders them. */
function anthropicPickerRows(): { id: string; name: string }[] {
  return buildPickerModels({
    visibleProviders: getVisibleProviders({ newEngine: true, desktop: true }),
    statuses: {},
  })
    .filter((row) => row.providerId === "anthropic")
    .map((row) => ({ id: row.id, name: row.name }));
}

const PICKER_LINEUP = [
  { id: "anthropic::claude-sonnet-5-6", name: "Sonnet 5.6" },
  { id: "anthropic::claude-opus-5-6", name: "Opus 5.6" },
  { id: "anthropic::claude-fable-5-2", name: "Fable 5.2" },
  { id: "anthropic::claude-haiku-5-5", name: "Haiku 5.5" },
];

describe("the Anthropic picker offers exactly the Claude lineup", () => {
  before(() => hydrateProviderCatalog(SAMPLE_CATALOG));

  it("lists Sonnet 5.6, Opus 5.6, Fable 5.2, Haiku 5.5, in that order", () => {
    deepStrictEqual(anthropicPickerRows(), PICKER_LINEUP);
  });

  it("pre-selects Sonnet 5.6", () => {
    strictEqual(getProvider("anthropic")?.defaultModel, "claude-sonnet-5-6");
  });

  it("runs every lineup model at pi's flat 1M window", () => {
    for (const id of LINEUP)
      deepStrictEqual(getContextWindowConfig("anthropic", id), {
        default: 1_000_000,
        max: 1_000_000,
      });
  });

  it("derives Fable 5.2's effort straight from pi (low→xhigh)", () => {
    deepStrictEqual(getEffortLevels("anthropic", "claude-fable-5-2"), [
      "low",
      "medium",
      "high",
      "xhigh",
    ]);
  });

  it("offers Haiku 5.5 the same effort ladder, defaulting to medium", () => {
    deepStrictEqual(
      getEffortLevels("anthropic", "claude-haiku-5-5"),
      getEffortLevels("anthropic", "claude-sonnet-5-6"),
    );
    strictEqual(
      validEffortOrDefault("anthropic", "claude-haiku-5-5", null),
      "medium",
    );
  });
});

describe("a stored retired Claude id reads as its family's lineup model", () => {
  before(() => hydrateProviderCatalog(SAMPLE_CATALOG));

  it("is no longer a row of its own", () => {
    for (const id of [
      "claude-opus-5",
      "claude-opus-4-8",
      "claude-sonnet-4-6",
      "claude-fable-5-1",
    ])
      strictEqual(getModel("anthropic", id), undefined, id);
  });

  it("lands in its own family, never another (no Opus→Sonnet downgrade)", () => {
    const cases: Record<string, string> = {
      "claude-opus-5-5": "claude-opus-5-6",
      "claude-sonnet-5-5": "claude-sonnet-5-6",
      "claude-opus-5": "claude-opus-5-6",
      "claude-opus-4-8": "claude-opus-5-6",
      "claude-sonnet-5": "claude-sonnet-5-6",
      "claude-sonnet-4-6": "claude-sonnet-5-6",
      "claude-fable-5": "claude-fable-5-2",
      "claude-fable-5-1": "claude-fable-5-2",
      fable: "claude-fable-5-2",
      "claude-haiku-4-5": "claude-haiku-5-5",
      "claude-haiku-4-5-20251001": "claude-haiku-5-5",
    };
    for (const [stored, lineup] of Object.entries(cases))
      strictEqual(
        validModelOrNull(
          "anthropic",
          normalizeLegacyModel(stored, "anthropic"),
        ),
        lineup,
        stored,
      );
  });
});

/**
 * pi's patched `anthropic` catalog: every row, in pi's order, under pi's own
 * display names ("(latest)" suffixes included, which fold to the same
 * cross-provider key as their dated twins). The picker was reported missing
 * Sonnet 5.6 against a catalog that served it; this proves the data path keeps
 * it, first, against the catalog exactly as the host serves it.
 */
const PI_ANTHROPIC: [string, string][] = [
  ["claude-fable-5", "Claude Fable 5"],
  ["claude-fable-5-1", "Claude Fable 5.1"],
  ["claude-fable-5-2", "Claude Fable 5.2"],
  ["claude-haiku-4-5", "Claude Haiku 4.5 (latest)"],
  ["claude-haiku-4-5-20251001", "Claude Haiku 4.5"],
  ["claude-haiku-5-5", "Claude Haiku 5.5"],
  ["claude-opus-4-5", "Claude Opus 4.5 (latest)"],
  ["claude-opus-4-5-20251101", "Claude Opus 4.5"],
  ["claude-opus-4-6", "Claude Opus 4.6"],
  ["claude-opus-4-7", "Claude Opus 4.7"],
  ["claude-opus-4-8", "Claude Opus 4.8"],
  ["claude-opus-5", "Claude Opus 5"],
  ["claude-opus-5-5", "Claude Opus 5.5"],
  ["claude-opus-5-6", "Claude Opus 5.6"],
  ["claude-sonnet-4-5", "Claude Sonnet 4.5 (latest)"],
  ["claude-sonnet-4-5-20250929", "Claude Sonnet 4.5"],
  ["claude-sonnet-4-6", "Claude Sonnet 4.6"],
  ["claude-sonnet-5", "Claude Sonnet 5"],
  ["claude-sonnet-5-5", "Claude Sonnet 5.5"],
  ["claude-sonnet-5-6", "Claude Sonnet 5.6"],
];

function liveAnthropicCatalog(): ProviderCatalog {
  const models: CatalogModelEntry[] = PI_ANTHROPIC.map(([id, name]) => ({
    id,
    name,
    pricing: { input: 1, output: 2 },
    contextWindow: 1_000_000,
    maxTokens: 128_000,
    reasoning: true,
    vision: true,
    thinkingLevels: ["off", "minimal", "low", "medium", "high", "xhigh"],
  }));
  return [{ id: "anthropic", name: "Anthropic", auth: "oauth", models }];
}

describe("the Anthropic picker against pi's live catalog", () => {
  before(() => hydrateProviderCatalog(liveAnthropicCatalog()));

  it("keeps Sonnet 5.6 as the first of exactly four rows", () => {
    deepStrictEqual(anthropicPickerRows(), PICKER_LINEUP);
  });
});

describe("the AI Models hub keeps Claude identity without another provider", () => {
  for (const enrich of [true, false]) {
    it(`shows the lineup under Anthropic with snapshot enrichment ${enrich}`, () => {
      const hub = loadHubCatalog(liveAnthropicCatalog(), { enrich });
      for (const [id, name] of PI_ANTHROPIC.filter(([id]) =>
        LINEUP.includes(id),
      )) {
        const model = hub.models.find((row) =>
          row.offers.some((offer) => offer.modelId === id),
        );
        strictEqual(model?.lab, "anthropic", id);
        strictEqual(model.name, name, id);
        strictEqual(labName(model.lab), "Anthropic", id);
        strictEqual(modelMarkId(model), "anthropic", id);
        deepStrictEqual(
          model.offers.map((offer) => offer.providerId),
          ["anthropic"],
          id,
        );
      }
    });
  }
});
