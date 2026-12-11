/**
 * Legacy / CLI-era model id → pi model id, AT THE SAME TIER (never an upgrade).
 * Keyed by the CANONICAL provider so the same bare alias resolves correctly per
 * provider. On a finite-catalog provider only ids that are NOT in
 * `VALID_MODELS` need an entry — a still-valid id is kept verbatim and never
 * consults this table. On an open-catalog gateway an entry is a RENAME and
 * nothing else: every other id passes straight through to the gateway.
 *
 * The `anthropic` provider has no table: it offers one model per Claude family
 * (`ANTHROPIC_LINEUP`), and every other Claude id resolves to its own family's
 * model by RULE (`anthropicLineupModel`), so a dated or CLI-era spelling no
 * table enumerated still lands in its family.
 *
 * A LEAF (see `provider-dialect.ts`): exposed as the
 * `@houston/domain/model-aliases` subpath so the app reads legacy model ids
 * through this module instead of restating it. Its dependencies are the
 * sibling `provider-dialect` and `model-aliases-gateways` leaves, reached
 * through the package's own subpaths so all stay loadable under plain
 * `node --experimental-strip-types`, where an extensionless relative specifier
 * does not resolve and a `.ts` one is a type error under this package's
 * emitting tsconfig.
 */

import { GATEWAY_MODEL_ALIASES } from "@houston/domain/model-aliases-gateways";
import { toCanonicalProviderId } from "@houston/domain/provider-dialect";
import type { ProviderId } from "./provider-ids";

/**
 * The Claude models the `anthropic` provider offers: exactly one per family, in
 * picker order. Every other Claude id on that provider is retired from it.
 *
 * Haiku comes last: it is the light, fast tier, not a step up from Sonnet. A
 * stored Haiku 4.5 pin runs on Haiku 5.5, within its own family like every
 * other Claude id.
 */
export const ANTHROPIC_LINEUP = {
  sonnet: "claude-sonnet-5-5",
  opus: "claude-opus-5-5",
  fable: "claude-fable-5-2",
  haiku: "claude-haiku-5-5",
} as const;

/**
 * A Claude id's family, in every spelling the provider has carried: current
 * (`claude-opus-4-8`), dated (`claude-opus-4-1-20250805`), Claude 3
 * (`claude-3-5-sonnet-20241022`), "latest" (`claude-sonnet-latest`), the CLI's
 * `[1m]` variants, and the bare tier names the Claude CLI accepted (`opus`).
 */
const CLAUDE_FAMILY =
  /^(?:claude-(?:\d+-)*)?(opus|sonnet|fable|haiku)(?:$|[-[])/;

/**
 * The lineup model a Claude id on the `anthropic` provider runs on: its own
 * family's model, never another family's (an Opus pin is never moved to
 * Sonnet, a Haiku pin never up to Sonnet). Undefined for an id with no family
 * in the lineup (`claude-2.1`, a non-Claude id).
 */
export function anthropicLineupModel(model: string): string | undefined {
  const family = CLAUDE_FAMILY.exec(model)?.[1];
  return family && Object.hasOwn(ANTHROPIC_LINEUP, family)
    ? ANTHROPIC_LINEUP[family as keyof typeof ANTHROPIC_LINEUP]
    : undefined;
}

export const MODEL_ALIASES: Partial<
  Record<ProviderId, Readonly<Record<string, string>>>
> = {
  "openai-codex": {
    // Codex ids the subscription does not serve, mapped to the closest tier it
    // does. The full tier is gpt-6-astra; the small/cheap tier is gpt-6-luna.
    // gpt-5.4 is a full-tier id OpenAI retired and gpt-5.5-codex is one that
    // never shipped — they belong here for the same reason the CLI-era ids do:
    // a stored value that must land somewhere that runs.
    "gpt-5": "gpt-6-astra",
    "gpt-5-codex": "gpt-6-astra",
    "gpt-5.1": "gpt-6-astra",
    "gpt-5.2": "gpt-6-astra",
    "gpt-5.4": "gpt-6-astra",
    "gpt-5.5-codex": "gpt-6-astra",
    codex: "gpt-6-astra",
    "gpt-5-mini": "gpt-6-luna",
    "gpt-5.1-mini": "gpt-6-luna",
    "gpt-5.4-mini": "gpt-6-luna",
    // Spark is a small/fast row the 2026-09-23 probe reads as refused, and
    // stored pins on it exist; gpt-6-luna is the small/fast tier it maps to.
    "gpt-5.3-codex-spark": "gpt-6-luna",
    // Refused since 2026-10-22 and dropped by pi 1.4.0. The latest Sol is
    // cheaper per token than gpt-5.5 and is the successor GitHub names for it.
    "gpt-5.5": "gpt-6.1-sol",
  },
  // Rows GitHub retired from Copilot (2026-09-10 to 2026-10-19) and pi 1.4.0
  // dropped, each mapped to the successor GitHub's retirement table names when
  // it costs no more and stays on the same plan. GitHub names the latest Sol
  // for gpt-5.4 and gpt-5.5, but Sol needs Copilot Pro+ while both ran on Pro,
  // so they land on the Terra tier (Pro, cheaper than either). pi 1.6.1
  // dropped gpt-5.6-terra and claude-opus-5 as Copilot stopped serving them:
  // gpt-6.1-terra and claude-opus-5.5 each cost less per token. kimi-k2.7-code
  // has no row: GitHub's successor, Kimi K3, costs about 3.5x more. pi 1.9.1
  // dropped the rows GitHub deprecated: Fable 5, Grok 4.6 and Gemini 4 Argon
  // each map to the newest row of their line at no higher price. Kimi K3 and
  // Gemini 3.8 Flash get no row: Copilot serves no other Kimi, and its cheapest
  // Gemini left costs 2x more, so the older Flash pins lose their row too.
  // Copilot is open in VALID_MODELS, so each entry is a rename.
  "github-copilot": {
    "gpt-5-mini": "gpt-6-luna",
    "gpt-5.4-mini": "gpt-6-luna",
    "gpt-5.4": "gpt-6.1-terra",
    "gpt-5.5": "gpt-6.1-terra",
    "gpt-5.6-terra": "gpt-6.1-terra",
    "claude-opus-4.7": "claude-opus-5.5",
    "claude-opus-5": "claude-opus-5.5",
    "claude-fable-5": "claude-fable-5.2",
    "grok-4.6": "grok-4.7",
    "gemini-4-argon": "gemini-4-carbon",
    "mai-code-1-flash-picker": "mai-code-1.1-flash",
  },
  // pi 1.4.0 dropped the MiMo V2.5 line. Each V2.6 row costs the same as the
  // V2.5 row it replaces; UltraSpeed V2.6 costs 3x more, so the V2.5 UltraSpeed
  // pin lands on V2.6 Pro instead.
  xiaomi: {
    "mimo-v2.5": "mimo-v2.6-flash",
    "mimo-v2.5-pro": "mimo-v2.6-pro",
    "mimo-v2.5-pro-ultraspeed": "mimo-v2.6-pro",
  },
  deepseek: {
    // pi 0.87.1 names the Flash tier `deepseek-flash` (DeepSeek V4.1 Flash) and
    // serves text+image from it, so the separate vision row maps there too:
    // same tier, same modalities, nothing the pin was chosen for is lost.
    "deepseek-v4-flash": "deepseek-flash",
    "deepseek-v4-flash-vision-exp": "deepseek-flash",
  },
  // pi 1.6.0 dropped NVIDIA's gpt-oss-20b, the old NVIDIA default, so many
  // stored NVIDIA pins hold it. MiniMax M3.1 Flash is the new default and,
  // like every NVIDIA row, free.
  nvidia: {
    "openai/gpt-oss-20b": "minimaxai/minimax-m3.1-flash",
  },
  // pi 1.6.1 dropped a dated Large 4 snapshot and the undated Medium 3.5 id;
  // each successor is the same model at the same price. Nemo and Pixtral 12B
  // land on Ministral 8B: the same price, and it takes images like Pixtral.
  // No row for Devstral, Medium 3 and 3.1 (Medium 3.5 costs 3.75x more), Small
  // 3.2 (Small 4 costs 2x more per output token) or the free Labs previews
  // (no free Mistral row is left). pi 1.8.0 dropped both GLM-5.2 ids for
  // GLM-5.3 at the same price, window and output cap.
  mistral: {
    "mistral-large-4-0-8": "mistral-large-4",
    "mistral-medium-3.5": "mistral-medium-2604",
    "open-mistral-nemo": "ministral-8b-latest",
    "pixtral-12b": "ministral-8b-latest",
    "glm-5-2": "zai-glm-5-3",
    "zai-glm-5-2": "zai-glm-5-3",
  },
  // pi 1.6.1 dropped Groq's Llama rows. gpt-oss-120b costs less than Llama
  // 3.3 70B per input and output token. Llama 3.1 8B gets no row: every Groq
  // row left costs more.
  groq: { "llama-3.3-70b-versatile": "openai/gpt-oss-120b" },
  // The GA row of the same model at the same price.
  google: { "gemini-3.1-flash-lite-preview": "gemini-3.1-flash-lite" },
  ...GATEWAY_MODEL_ALIASES,
};

/**
 * The legacy aliases of ONE provider, in either id dialect, or an empty table
 * for a provider that has none.
 *
 * Per-provider by construction: the same bare id means different things to
 * different providers ("gpt-5.4" is a retired Codex row, and reading the
 * Anthropic row for it hands a Codex pin straight through as a hard pin on a
 * model the picker never showed).
 */
export function modelAliasesFor(
  provider: string | null | undefined,
): Readonly<Record<string, string>> {
  if (!provider) return {};
  const canonical = toCanonicalProviderId(provider);
  for (const [id, aliases] of Object.entries(MODEL_ALIASES))
    if (id === canonical && aliases) return aliases;
  return {};
}

/**
 * The id a stored `model` resolves to on `provider` (either id dialect) by the
 * provider's legacy aliases or, on `anthropic`, by its family lineup; undefined
 * when neither says anything. An id that is already current resolves to itself
 * on `anthropic` and to undefined elsewhere.
 */
export function legacyModelAlias(
  provider: string | null | undefined,
  model: string,
): string | undefined {
  const aliases = modelAliasesFor(provider);
  // `hasOwn` so a hand-edited "constructor"/"__proto__" never reads an
  // Object.prototype member as an alias.
  if (Object.hasOwn(aliases, model)) return aliases[model];
  if (provider && toCanonicalProviderId(provider) === "anthropic")
    return anthropicLineupModel(model);
  return undefined;
}
