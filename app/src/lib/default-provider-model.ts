import { pickNewAgentModel } from "@houston/sdk/provider-catalog";
import { PROVIDERS } from "./providers.ts";

export interface PickDefaultProviderModelOptions {
  lastUsedProvider: string | null | undefined;
  connectedProviders: ReadonlySet<string> | readonly string[];
}

/** Bind the live catalog order and custom-provider defaults to the SDK rule. */
export function pickDefaultProviderModel(
  options: PickDefaultProviderModelOptions,
) {
  return pickNewAgentModel({ ...options, catalog: PROVIDERS });
}
