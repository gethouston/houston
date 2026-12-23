/**
 * Subpath re-export of the shared provider tables (`@houston/sdk/provider-catalog`).
 *
 * The provider id DIALECT (pi's canonical `openai-codex` ↔ Houston's display
 * `openai`), each provider's DEFAULT MODEL, the curated MODEL DISPLAY NAMES and
 * the legacy MODEL ALIASES all live once in `@houston/domain`. Surfaces import
 * them from here rather than restating them: the app used to carry its own copy
 * of each, and the copies drifted — the icon path aliased the dialect while the
 * label path did not, the Anthropic default read `claude-sonnet-5` in the app
 * but `claude-sonnet-4-6` in the migration that rewrites user data, and the
 * picker's model names were hand-synced against the assistant's.
 *
 * This subpath (like `@houston/sdk/agent-name`) stays loadable under plain
 * `node --experimental-strip-types` — the app's unit-test runner — where the
 * barrels' extensionless internal imports do not resolve.
 */

export {
  ANTHROPIC_LINEUP,
  legacyModelAlias,
  MODEL_ALIASES,
  modelAliasesFor,
} from "@houston/domain/model-aliases";
export {
  humanizedModelName,
  MODEL_DISPLAY,
  modelDisplayName,
} from "@houston/domain/model-display-names";
export { DEFAULT_MODEL } from "@houston/domain/provider-default-models";
export {
  PROVIDER_CANONICAL_RENAME,
  PROVIDER_DISPLAY_RENAME,
  toCanonicalProviderId,
  toCanonicalProviderIdOrNull,
  toDisplayProviderId,
  toDisplayProviderIdOrNull,
} from "@houston/domain/provider-dialect";
export { VALID_MODELS } from "@houston/domain/provider-valid-models";
export {
  DROP_PI_PROVIDERS,
  isHiddenProviderId,
  REGIONAL_SUFFIX,
} from "@houston/domain/provider-visibility";

import { DEFAULT_MODEL } from "@houston/domain/provider-default-models";
import {
  toCanonicalProviderIdOrNull,
  toDisplayProviderId,
  toDisplayProviderIdOrNull,
} from "@houston/domain/provider-dialect";
import type { ProviderError } from "@houston/protocol";

/** The same-provider remedy for a plan that requires usage credits. */
export function providerDefaultRemedy(
  error: Pick<ProviderError, "kind" | "provider">,
): string | null {
  if (error.kind !== "usage_credits_required") return null;
  const provider = toCanonicalProviderIdOrNull(error.provider);
  return provider ? (DEFAULT_MODEL[provider] ?? null) : null;
}

/**
 * New agents inherit a provider choice, never another agent's model pick.
 * Normalize both stored and connected ids into the display dialect: a stored
 * `openai-codex` must match the display catalog's `openai` row rather than
 * acquire a model belonging to a different provider. Catalog order breaks
 * ties among confirmed providers; custom providers supply their own default.
 */
export function pickNewAgentModel({
  lastUsedProvider,
  connectedProviders,
  catalog,
}: {
  lastUsedProvider: string | null | undefined;
  connectedProviders: ReadonlySet<string> | readonly string[];
  catalog: readonly { id: string; defaultModel: string }[];
}): { provider: string; model: string; confirmed: boolean } {
  const connected = new Set([...connectedProviders].map(toDisplayProviderId));
  const lastUsed = toDisplayProviderIdOrNull(lastUsedProvider);
  const confirmedProvider =
    lastUsed && connected.has(lastUsed)
      ? lastUsed
      : catalog.find((row) => connected.has(row.id))?.id;
  const provider = confirmedProvider ?? lastUsed ?? "anthropic";
  const canonical = toCanonicalProviderIdOrNull(provider);
  return {
    provider,
    model:
      (canonical ? DEFAULT_MODEL[canonical] : undefined) ??
      catalog.find((row) => row.id === provider)?.defaultModel ??
      "",
    confirmed: confirmedProvider !== undefined,
  };
}
