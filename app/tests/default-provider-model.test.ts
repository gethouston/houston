import { deepStrictEqual, notStrictEqual } from "node:assert";
import { describe, it } from "node:test";
import { pickDefaultProviderModel } from "../src/lib/default-provider-model.ts";
import { getDefaultModel, PROVIDERS } from "../src/lib/providers.ts";

describe("pickDefaultProviderModel", () => {
  it("keeps a connected last-used provider and uses its catalog default", () => {
    deepStrictEqual(
      pickDefaultProviderModel({
        lastUsedProvider: "openrouter",
        connectedProviders: ["anthropic", "openrouter"],
      }),
      {
        provider: "openrouter",
        model: getDefaultModel("openrouter"),
        confirmed: true,
      },
    );
  });

  it("uses the first canonical connected provider when last-used is disconnected", () => {
    const connectedProviders = ["anthropic", "openai"];
    const firstConnected = PROVIDERS.find((provider) =>
      connectedProviders.includes(provider.id),
    )?.id;
    notStrictEqual(firstConnected, undefined);

    deepStrictEqual(
      pickDefaultProviderModel({
        lastUsedProvider: "openrouter",
        connectedProviders,
      }),
      {
        provider: firstConnected,
        model: getDefaultModel(firstConnected as string),
        confirmed: true,
      },
    );
  });

  it("uses the Anthropic catalog default", () => {
    deepStrictEqual(
      pickDefaultProviderModel({
        lastUsedProvider: "anthropic",
        connectedProviders: ["anthropic"],
      }),
      {
        provider: "anthropic",
        model: getDefaultModel("anthropic"),
        confirmed: true,
      },
    );
  });

  it("falls back to Anthropic when no provider or model was stored", () => {
    deepStrictEqual(
      pickDefaultProviderModel({
        lastUsedProvider: null,
        connectedProviders: [],
      }),
      {
        provider: "anthropic",
        model: getDefaultModel("anthropic"),
        confirmed: false,
      },
    );
  });

  it("retains the provider fallback with its catalog default while statuses are empty", () => {
    deepStrictEqual(
      pickDefaultProviderModel({
        lastUsedProvider: "openrouter",
        connectedProviders: new Set<string>(),
      }),
      {
        provider: "openrouter",
        model: getDefaultModel("openrouter"),
        confirmed: false,
      },
    );
  });
});

it("a new agent uses Sonnet even after the last pick was Fable", () => {
  const previousPick = {
    lastUsedProvider: "anthropic",
    lastUsedModel: "claude-fable-5-2",
    connectedProviders: ["anthropic"],
  };
  deepStrictEqual(pickDefaultProviderModel(previousPick), {
    provider: "anthropic",
    model: "claude-sonnet-5-6",
    confirmed: true,
  });
});
