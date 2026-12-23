import { expect, test } from "vitest";
import { pickNewAgentModel, providerDefaultRemedy } from "./provider-catalog";

test("a usage-credit requirement offers the same provider's catalog default", () => {
  expect(
    providerDefaultRemedy({
      kind: "usage_credits_required",
      provider: "anthropic",
    }),
  ).toBe("claude-sonnet-5-6");
  expect(
    providerDefaultRemedy({
      kind: "usage_credits_required",
      provider: "openai",
    }),
  ).toBe("gpt-6-luna");
  expect(
    providerDefaultRemedy({
      kind: "usage_credits_required",
      provider: "unknown",
    }),
  ).toBeNull();
  expect(
    providerDefaultRemedy({
      kind: "usage_limit_paused",
      provider: "anthropic",
    }),
  ).toBeNull();
});

test("new-agent defaults ignore the last model and preserve the provider dialect", () => {
  const previousPick = {
    lastUsedProvider: "anthropic",
    lastUsedModel: "claude-fable-5-2",
    connectedProviders: ["anthropic"],
    catalog: [
      { id: "anthropic", defaultModel: "claude-sonnet-5-6" },
      { id: "openai", defaultModel: "gpt-6-luna" },
    ],
  };
  expect(pickNewAgentModel(previousPick)).toEqual({
    provider: "anthropic",
    model: "claude-sonnet-5-6",
    confirmed: true,
  });
  expect(
    pickNewAgentModel({
      ...previousPick,
      lastUsedProvider: "openai-codex",
      connectedProviders: ["openai-codex"],
    }),
  ).toEqual({ provider: "openai", model: "gpt-6-luna", confirmed: true });
});
