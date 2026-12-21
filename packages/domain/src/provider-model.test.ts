import { expect, test } from "vitest";
import {
  canonicalModelId,
  canonicalProviderId,
  DEFAULT_PROVIDER,
  migrateProviderModel,
} from "./provider-model";
import { DEFAULT_MODEL, VALID_MODELS } from "./provider-model-catalog";

const VALID_PROVIDERS = [
  "anthropic",
  "openai-codex",
  "opencode",
  "opencode-go",
  "openrouter",
  "deepseek",
  "google",
  "amazon-bedrock",
  "minimax",
  "openai-compatible",
];

// pi's OAuth-provider catalogs (the ones getModel throws on for an unknown id),
// mirrored here so the tests assert the OUTPUT is a model pi actually offers —
// independent of the table the implementation happens to use.
const PI_MODELS: Record<string, Set<string>> = {
  // The Claude lineup Houston runs (pi's catalog narrowed to one model per
  // family): a migration that lands anywhere else stores a model no picker
  // offers.
  anthropic: new Set([
    "claude-fable-5-2",
    "claude-haiku-5-5",
    "claude-opus-5-6",
    "claude-sonnet-5-6",
  ]),
  // pi's Codex catalog MINUS the rows OpenAI refuses a ChatGPT subscription
  // (gpt-5.3-codex-spark, gpt-5.5 — probed live, see the runtime's
  // ai/codex-offered.ts): a migration that lands on one produces a first turn
  // that can only fail.
  "openai-codex": new Set([
    "gpt-5.6-luna",
    "gpt-5.6-sol",
    "gpt-5.6-terra",
    "gpt-6-astra",
    "gpt-6-luna",
    "gpt-6.1-terra",
    "gpt-6-sol",
    "gpt-6.1-sol",
    "gpt-6.2-sol",
    "gpt-6.2-astra",
    "gpt-6.3-astra",
  ]),
  minimax: new Set([
    "MiniMax-M3.1-Flash",
    "MiniMax-M2.7",
    "MiniMax-M2.7-highspeed",
    "MiniMax-M3",
  ]),
  deepseek: new Set(["deepseek-flash", "deepseek-v4-pro"]),
};

/** Every migration result must name a real provider, and (for the OAuth
 * providers) a model pi actually offers. */
function assertValid(r: ReturnType<typeof migrateProviderModel>, msg: string) {
  expect(VALID_PROVIDERS, msg).toContain(r.provider);
  const catalog = PI_MODELS[r.provider];
  if (catalog)
    expect(catalog.has(r.model), `${msg}: model ${r.model}`).toBe(true);
}

test("the real legacy desktop inputs map to valid pi ids with no diagnostic", () => {
  // From the user's actual ~/.houston data: {"provider":"openai","model":"gpt-5.5"}.
  // The ChatGPT subscription refuses gpt-5.5 since 2026-10-22, so the pin
  // lands on the latest Sol, which costs less, rather than on a dead turn.
  const codex = migrateProviderModel("openai", "gpt-5.5");
  expect(codex.provider).toBe("openai-codex");
  expect(codex.model).toBe("gpt-6.1-sol");
  expect(codex.diagnostics).toEqual([]);
  assertValid(codex, "openai/gpt-5.5");

  // {"provider":"anthropic","model":"claude-opus-4-8"} — Opus 4.8 left the
  // Claude lineup, so it lands on the lineup's Opus: never a Sonnet downgrade.
  const claude = migrateProviderModel("anthropic", "claude-opus-4-8");
  expect(claude.provider).toBe("anthropic");
  expect(claude.model).toBe("claude-opus-5-6");
  expect(claude.diagnostics).toEqual([]);
  assertValid(claude, "anthropic/claude-opus-4-8");
});

test("the GPT-5.6 family and GPT-6 Astra are valid Codex — a lagging table dropped them from wire pins (HOU-1103)", () => {
  for (const model of [
    "gpt-5.6-luna",
    "gpt-5.6-sol",
    "gpt-5.6-terra",
    "gpt-6-astra",
  ]) {
    const r = migrateProviderModel("openai", model);
    expect(r.provider).toBe("openai-codex");
    expect(r.model).toBe(model);
    expect(r.diagnostics).toEqual([]);
    assertValid(r, `openai/${model}`);
  }
});

test("bare tier aliases resolve to their family's lineup model", () => {
  const opus = migrateProviderModel("anthropic", "opus");
  expect(opus.model).toBe("claude-opus-5-6");
  expect(opus.diagnostics).toEqual([]);
  assertValid(opus, "anthropic/opus");

  // Sonnet's lineup model IS the provider's default: "sonnet" and "no model"
  // must resolve to the same thing.
  const sonnet = migrateProviderModel("anthropic", "sonnet");
  expect(sonnet.model).toBe(DEFAULT_MODEL.anthropic);
  expect(sonnet.diagnostics).toEqual([]);
  assertValid(sonnet, "anthropic/sonnet");

  const fable = migrateProviderModel("anthropic", "fable");
  expect(fable.model).toBe("claude-fable-5-2");
  expect(fable.diagnostics).toEqual([]);
  assertValid(fable, "anthropic/fable");
});

test("every retired Claude id stays in its own family", () => {
  const cases: Record<string, string> = {
    "claude-opus-5": "claude-opus-5-6",
    "claude-opus-4-8": "claude-opus-5-6",
    "claude-opus-4-7": "claude-opus-5-6",
    "claude-opus-4-6": "claude-opus-5-6",
    "claude-opus-4-5-20251101": "claude-opus-5-6",
    "claude-3-opus-20240229": "claude-opus-5-6",
    "claude-opus-latest": "claude-opus-5-6",
    "claude-sonnet-5": "claude-sonnet-5-6",
    "claude-sonnet-4-6": "claude-sonnet-5-6",
    "claude-sonnet-4-5-20250929": "claude-sonnet-5-6",
    "claude-3-7-sonnet-20250219": "claude-sonnet-5-6",
    "claude-fable-5": "claude-fable-5-2",
    "claude-fable-5-1": "claude-fable-5-2",
    fable: "claude-fable-5-2",
  };
  for (const [stored, lineup] of Object.entries(cases)) {
    const r = migrateProviderModel("anthropic", stored);
    expect(r.model, stored).toBe(lineup);
    expect(r.diagnostics, stored).toEqual([]);
    assertValid(r, `anthropic/${stored}`);
  }
});

test("a Haiku id runs on Haiku 5.5, within its own family", () => {
  for (const stored of [
    "haiku",
    "claude-haiku-4-5",
    "claude-haiku-4-5-20251001",
  ]) {
    const r = migrateProviderModel("anthropic", stored);
    expect(r.model, stored).toBe("claude-haiku-5-5");
    expect(r.diagnostics, stored).toEqual([]);
    assertValid(r, `anthropic/${stored}`);
  }
});

test("an id with no Claude family falls to the default, said out loud", () => {
  const r = migrateProviderModel("anthropic", "claude-2.1");
  expect(r.model).toBe(DEFAULT_MODEL.anthropic);
  expect(r.diagnostics).toHaveLength(1);
  assertValid(r, "anthropic/claude-2.1");
});

test("CLI-era codex model ids map to the closest current tier", () => {
  const full = migrateProviderModel("openai", "gpt-5");
  expect(full.provider).toBe("openai-codex");
  expect(full.model).toBe("gpt-6-astra");
  expect(full.diagnostics).toEqual([]);
  assertValid(full, "openai/gpt-5");

  const mini = migrateProviderModel("codex", "gpt-5-mini");
  expect(mini.provider).toBe("openai-codex");
  expect(mini.model).toBe("gpt-6-luna");
  expect(mini.diagnostics).toEqual([]);
  assertValid(mini, "codex/gpt-5-mini");

  // A small-tier row an older picker offered and pi no longer ships.
  const dropped = migrateProviderModel("openai-codex", "gpt-5.4-mini");
  expect(dropped.model).toBe("gpt-6-luna");
  expect(dropped.diagnostics).toEqual([]);
  assertValid(dropped, "openai-codex/gpt-5.4-mini");
});

test("an already-valid pi provider+model passes through unchanged", () => {
  const r = migrateProviderModel("openai-codex", "gpt-5.6-sol");
  expect(r).toMatchObject({ provider: "openai-codex", model: "gpt-5.6-sol" });
  expect(r.diagnostics).toEqual([]);
  assertValid(r, "passthrough");
});

test("an unknown model id falls soft to the provider default WITH a diagnostic", () => {
  const r = migrateProviderModel("anthropic", "totally-made-up-9000");
  expect(r.provider).toBe("anthropic");
  // The provider's own default, read from the table that owns it rather than
  // restated here — restating it is how the app, the runtime and this table
  // came to name three different Anthropic defaults.
  expect(r.model).toBe(DEFAULT_MODEL.anthropic);
  expect(r.diagnostics).toHaveLength(1);
  expect(r.diagnostics[0]?.message).toContain("totally-made-up-9000");
  assertValid(r, "unknown anthropic model");
});

test("a genuinely new pi-ai provider id passes through UNCHANGED (not → Codex)", () => {
  // The pi-ai catalog is open (~35 providers, and it drifts). A provider id we
  // don't enumerate ("groq", "mistral") is a REAL provider, not a legacy typo —
  // it must pass through verbatim, never get silently rewritten to the cloud
  // default. Its model (open catalog for an unknown provider) passes through
  // too, with no diagnostic. This is the "unknown → Codex" trap we removed.
  const groq = migrateProviderModel("groq", "llama-3.3-70b");
  expect(groq.provider).toBe("groq");
  expect(groq.model).toBe("llama-3.3-70b");
  expect(groq.diagnostics).toEqual([]);

  const mistral = migrateProviderModel("mistral", "mistral-large-latest");
  expect(mistral.provider).toBe("mistral");
  expect(mistral.model).toBe("mistral-large-latest");
  expect(mistral.diagnostics).toEqual([]);
});

test("a stored id naming an Object prototype member is a table MISS, not an entry", () => {
  // Every table here is an object literal, so a plain `table[stored]` reads its
  // prototype: a stored provider of "constructor" answered the Object
  // CONSTRUCTOR where an id belongs, and a stored model of "toString" answered
  // a function the same way. Both then travel as the migrated value.
  expect(canonicalProviderId("constructor")).toBe("constructor");
  expect(canonicalProviderId("toString")).toBe("toString");
  expect(canonicalModelId("opencode", "constructor")).toBe("constructor");
  expect(canonicalModelId("anthropic", "toString")).toBe(null);
  // The whole migration answers strings, and never throws on the way (a
  // prototype read landed a function where `VALID_MODELS[provider]` is checked
  // for a `.has`).
  const r = migrateProviderModel("constructor", "toString");
  expect(r).toMatchObject({ provider: "constructor", model: "toString" });
  expect(typeof r.provider).toBe("string");
  expect(migrateProviderModel("toString", undefined).model).toBe("");
});

test("missing provider/model fall soft to the defaults with provider diagnostic", () => {
  const r = migrateProviderModel(undefined, undefined);
  expect(r.provider).toBe(DEFAULT_PROVIDER);
  expect(r.model).toBe(DEFAULT_MODEL[DEFAULT_PROVIDER]);
  // Both substitutions are reported: the config gained a provider AND a model
  // it never carried, and either can surprise the person reading it back.
  expect(r.diagnostics.some((d) => d.message.includes("provider"))).toBe(true);
  expect(r.diagnostics.some((d) => d.message.includes("model"))).toBe(true);
  assertValid(r, "all missing");
});

test("api-key gateway models pass through (open catalog, no throw on getModel)", () => {
  // opencode / opencode-go forward arbitrary model ids to the gateway, so a
  // model pi doesn't enumerate must NOT be rewritten or diagnosed.
  const r = migrateProviderModel("opencode-go", "deepseek-v4-pro");
  expect(r).toMatchObject({
    provider: "opencode-go",
    model: "deepseek-v4-pro",
  });
  expect(r.diagnostics).toEqual([]);
});

test("an open-catalog gateway's curated rename is applied, with no diagnostic", () => {
  // A gateway has no VALID_MODELS set, so every stored id passes through — but
  // a row pi RENAMED has no model object left to build a turn on, and the only
  // thing standing between the stored id and a dead pin is this table. opencode
  // 0.85.1's `mimo-v2.5-free` is 0.87.1's `mimo-v2.6-flash-free`: same free
  // tier (zero cost, text+image, 200k window), so the swap is not an upgrade.
  const r = migrateProviderModel("opencode", "mimo-v2.5-free");
  expect(r).toMatchObject({
    provider: "opencode",
    model: "mimo-v2.6-flash-free",
  });
  expect(r.diagnostics).toEqual([]);
});

test("an OpenCode Go row pi 0.99.1 dropped maps to its same-tier successor", () => {
  for (const [stale, successor] of [
    ["glm-5.1", "glm-5.3"],
    ["qwen3.7-max", "qwen3.8-max"],
  ] as const) {
    const r = migrateProviderModel("opencode-go", stale);
    expect(r, stale).toMatchObject({
      provider: "opencode-go",
      model: successor,
    });
    expect(r.diagnostics, stale).toEqual([]);
  }
});

test("a deepseek id the catalog renamed maps at the same tier", () => {
  // pi 0.87.1 renamed `deepseek-v4-flash` to `deepseek-flash` (DeepSeek V4.1
  // Flash) and folded the separate vision row into it. Without a row here the
  // stored ids read as unknown: the migration rewrites them to the provider
  // default and a routine pin on one is dropped entirely.
  for (const stale of ["deepseek-v4-flash", "deepseek-v4-flash-vision-exp"]) {
    const r = migrateProviderModel("deepseek", stale);
    expect(r.provider, stale).toBe("deepseek");
    expect(r.model, stale).toBe("deepseek-flash");
    expect(r.diagnostics, stale).toEqual([]);
    assertValid(r, `deepseek/${stale}`);
  }
  // The Pro tier stays Pro — a rename never moves a pin across tiers.
  expect(migrateProviderModel("deepseek", "deepseek-v4-pro").model).toBe(
    "deepseek-v4-pro",
  );
});

test("MiniMax global provider uses the pi-ai catalog, not minimax-cn", () => {
  const r = migrateProviderModel("minimax", "MiniMax-M3");
  expect(r).toMatchObject({ provider: "minimax", model: "MiniMax-M3" });
  expect(r.diagnostics).toEqual([]);
  assertValid(r, "minimax/MiniMax-M3");

  const fallback = migrateProviderModel("minimax", "MiniMax-M1");
  expect(fallback.provider).toBe("minimax");
  expect(fallback.model).toBe("MiniMax-M3.1-Flash");
  expect(fallback.diagnostics[0]?.message).toContain("MiniMax-M1");
  assertValid(fallback, "minimax fallback");
});

test("a saved retired MiniMax id migrates to the MiniMax default", () => {
  // `[1m]` is a Claude Code client suffix MiniMax's API rejects as an unknown
  // model, and MiniMax retired the M2.7 line; a config still naming one must
  // land on a model the key can run.
  for (const retired of [
    "MiniMax-M3[1m]",
    "MiniMax-M2.7",
    "MiniMax-M2.7-highspeed",
  ]) {
    const r = migrateProviderModel("minimax", retired);
    expect(r).toMatchObject({
      provider: "minimax",
      model: "MiniMax-M3.1-Flash",
    });
    expect(r.diagnostics[0]?.message).toContain(retired);
    assertValid(r, `minimax/${retired}`);
  }
});

test("deepseek provider models migrate against its finite pi catalog", () => {
  const valid = migrateProviderModel("deepseek", "deepseek-v4-pro");
  expect(valid).toMatchObject({
    provider: "deepseek",
    model: "deepseek-v4-pro",
  });
  expect(valid.diagnostics).toEqual([]);
  assertValid(valid, "deepseek valid model");

  const stale = migrateProviderModel("deepseek", "deepseek-coder-old");
  expect(stale).toMatchObject({
    provider: "deepseek",
    model: "deepseek-flash",
  });
  expect(stale.diagnostics[0]?.message).toContain("deepseek-coder-old");
  assertValid(stale, "deepseek stale model");
});

test("the diagnostic key defaults to the config doc path and is overridable", () => {
  // Any input that produces a diagnostic (here: an unknown anthropic model on a
  // finite-catalog provider) — the key names the source doc.
  expect(
    migrateProviderModel("anthropic", "totally-made-up").diagnostics[0]?.key,
  ).toBe(".houston/config/config.json");
  expect(
    migrateProviderModel("anthropic", "totally-made-up", "Work/Sales")
      .diagnostics[0]?.key,
  ).toBe("Work/Sales");
});

test("a stored Codex model the subscription no longer serves migrates to one it does", () => {
  // The retired full-tier rows. A migration that kept them verbatim handed the
  // runtime an id whose only outcome is a refusal on the first turn.
  for (const stale of ["gpt-5.4", "gpt-5.5-codex"]) {
    const r = migrateProviderModel("openai-codex", stale);
    expect(r.model, stale).toBe("gpt-6-astra");
    expect(r.diagnostics, stale).toEqual([]);
    assertValid(r, `openai-codex/${stale}`);
  }
  // Spark was a small/fast row, so it lands on the small/fast tier, not the
  // full one — a migration never upgrades what the user chose.
  const spark = migrateProviderModel("openai-codex", "gpt-5.3-codex-spark");
  expect(spark.model).toBe("gpt-6-luna");
  expect(spark.diagnostics).toEqual([]);
  assertValid(spark, "openai-codex/gpt-5.3-codex-spark");
  // The provider's own default is a model it serves — this is what a pin
  // naming a provider and NO model lands on.
  expect(DEFAULT_MODEL["openai-codex"]).toBe("gpt-6-luna");
  expect(VALID_MODELS["openai-codex"]?.has("gpt-6-luna")).toBe(true);
  for (const gone of ["gpt-5.3-codex-spark", "gpt-5.4"])
    expect(VALID_MODELS["openai-codex"]?.has(gone), gone).toBe(false);
});

test("a provider with no catalog default never inherits another provider's model", () => {
  // DEFAULT_MODEL is Partial over an OPEN ProviderId: many shipped providers
  // (cerebras, together, xai, …) have no entry. A universal floor keyed on
  // DEFAULT_PROVIDER rewrote every one of them to Codex's id and PERSISTED it —
  // a Groq agent whose stored model became an OpenAI one.
  expect(DEFAULT_MODEL.cerebras).toBeUndefined();
  for (const provider of ["cerebras", "together", "xai", "fireworks"]) {
    const r = migrateProviderModel(provider, undefined);
    expect(r.provider, provider).toBe(provider);
    expect(r.model, provider).toBe("");
    expect(r.model, provider).not.toBe(DEFAULT_MODEL[DEFAULT_PROVIDER]);
    expect(r.model, provider).not.toBe(DEFAULT_MODEL.anthropic);
  }
});

test("an absent model that GAINS the provider's default says so", () => {
  // The migration writes the result back to the agent's config, so a config
  // that silently gained a model it never had must be visible — the same rule
  // an unknown model already followed.
  const r = migrateProviderModel("anthropic", undefined);
  expect(r.model).toBe(DEFAULT_MODEL.anthropic);
  expect(r.diagnostics).toHaveLength(1);
  expect(r.diagnostics[0]?.message).toContain(String(DEFAULT_MODEL.anthropic));
});

test("a Mistral config with no model gains Mistral Large 4, not pi's first row", () => {
  const r = migrateProviderModel("mistral", undefined);
  expect(r.provider).toBe("mistral");
  expect(r.model).toBe("mistral-large-4");
  expect(r.diagnostics).toHaveLength(1);
});

test("nothing is gained, so nothing is reported, when the provider has no default", () => {
  expect(migrateProviderModel("cerebras", undefined).diagnostics).toEqual([]);
});

test("a provider with no catalog default is ABSENT, never an empty string", () => {
  // Readers fall through with `DEFAULT_MODEL[id] ?? <next candidate>` (the app
  // catalog's `catalogDefaultModel(id) ?? models[0]?.id`). An "" entry is
  // non-nullish, so it stopped that fallback dead and the picker offered no
  // model at all for a local OpenAI-compatible server.
  expect(DEFAULT_MODEL["openai-compatible"]).toBeUndefined();
  expect("openai-compatible" in DEFAULT_MODEL).toBe(false);
  expect(DEFAULT_MODEL["openai-compatible"] ?? "first-served-model").toBe(
    "first-served-model",
  );
  // ...and the migration's own floor still answers "no opinion", not a guess.
  expect(migrateProviderModel("openai-compatible", undefined).model).toBe("");
});

test.each(["opus", "sonnet"])("a stored %s 5.5 agent runs on 5.6", (family) => {
  expect(
    migrateProviderModel("anthropic", `claude-${family}-5-5`),
  ).toMatchObject({
    provider: "anthropic",
    model: `claude-${family}-5-6`,
    diagnostics: [],
  });
});
