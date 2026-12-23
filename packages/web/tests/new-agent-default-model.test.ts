import { expect, test } from "vitest";
import { pickDefaultProviderModel } from "../../../app/src/lib/default-provider-model";
import {
  PROVIDERS,
  hydrateProviderCatalog,
} from "../../../app/src/lib/providers";
import { SAMPLE_CATALOG } from "../../../app/tests/fixtures/sample-catalog";

test("a new agent defaults to Sonnet after Fable, and to Luna after another Codex model", () => {
  const previousCatalog = [...PROVIDERS];
  try {
    hydrateProviderCatalog(SAMPLE_CATALOG);
    const previousPick = {
      lastUsedProvider: "anthropic",
      lastUsedModel: "claude-fable-5-2",
      connectedProviders: ["anthropic"],
    };
    expect(pickDefaultProviderModel(previousPick)).toEqual({
      provider: "anthropic",
      model: "claude-sonnet-5-6",
      confirmed: true,
    });
    expect(
      pickDefaultProviderModel({
        ...previousPick,
        lastUsedProvider: "openai-codex",
        lastUsedModel: "gpt-6.3-astra",
        connectedProviders: ["openai-codex"],
      }),
    ).toEqual({ provider: "openai", model: "gpt-6-luna", confirmed: true });
  } finally {
    PROVIDERS.splice(0, PROVIDERS.length, ...previousCatalog);
  }
});
