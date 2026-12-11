import { expect, test } from "vitest";
import { VALID_MODELS } from "./provider-model-catalog";
import {
  MODEL_DISPLAY,
  modelDisplayName,
  namedModelList,
  resolveSpokenModel,
} from "./provider-model-display";

/**
 * The spoken half of the identifier ladder. The incident: asked to "use Luna"
 * or "use Sonnet", the assistant sent the PROVIDER only — nothing anywhere
 * turned the name the user says into the id a pin carries — and every mission
 * silently ran the provider's default instead of what was asked for.
 */

test("a spoken name only ever resolves to a model the provider runs", () => {
  // The table keeps names for models a provider no longer runs (older chats
  // and activity rows still name them), but a name must never resolve to one.
  for (const [provider, rows] of Object.entries(MODEL_DISPLAY)) {
    const valid = VALID_MODELS[provider];
    if (!valid) continue;
    for (const name of Object.values(rows ?? {})) {
      const spoken = resolveSpokenModel(provider, name);
      if (spoken)
        expect(valid.has(spoken.id), `${provider} ${name}`).toBe(true);
    }
  }
});

test("the codex codenames a user speaks resolve to their ids", () => {
  const cases: Record<string, string> = {
    "GPT-6 Astra": "gpt-6-astra",
    "GPT-6.2 Astra": "gpt-6.2-astra",
    "GPT-6.3 Astra": "gpt-6.3-astra",
    "GPT-6.2 Sol": "gpt-6.2-sol",
    "GPT-5.6 Terra": "gpt-5.6-terra",
    "GPT-5.6 Luna": "gpt-5.6-luna",
    "GPT-5.6 Sol": "gpt-5.6-sol",
    "GPT-6 Luna": "gpt-6-luna",
    "GPT-6.1 Terra": "gpt-6.1-terra",
    "GPT-6.1 Sol": "gpt-6.1-sol",
  };
  for (const [spoken, id] of Object.entries(cases)) {
    expect(resolveSpokenModel("openai-codex", spoken)).toEqual({
      id,
      name: modelDisplayName("openai-codex", id),
      ambiguous: false,
    });
  }
});

test("an anthropic display name resolves to the exact lineup id it names", () => {
  const cases: Record<string, string> = {
    "Sonnet 5.5": "claude-sonnet-5-5",
    "Opus 5.5": "claude-opus-5-5",
    "opus 5.5": "claude-opus-5-5",
    "Fable 5.2": "claude-fable-5-2",
    "Haiku 5.5": "claude-haiku-5-5",
    haiku: "claude-haiku-5-5",
  };
  for (const [spoken, id] of Object.entries(cases)) {
    expect(resolveSpokenModel("anthropic", spoken)?.id).toBe(id);
  }
  // A retired model's name resolves to nothing: the caller refuses with the
  // lineup rather than pinning a model the provider no longer runs.
  for (const spoken of ["Opus 4.8", "Sonnet 4.6", "Haiku 4.5"])
    expect(resolveSpokenModel("anthropic", spoken)).toBeNull();
});

test("a bare family name lands on that family's one lineup model", () => {
  expect(resolveSpokenModel("anthropic", "Sonnet")).toEqual({
    id: "claude-sonnet-5-5",
    name: "Sonnet 5.5",
    ambiguous: false,
  });
  expect(resolveSpokenModel("anthropic", "opus")).toEqual({
    id: "claude-opus-5-5",
    name: "Opus 5.5",
    ambiguous: false,
  });
  // Codex codenames repeat across generations: a bare "Sol", "Astra" or "Luna"
  // lands on the newest row and says so.
  expect(resolveSpokenModel("openai-codex", "Sol")).toEqual({
    id: "gpt-6.2-sol",
    name: "GPT-6.2 Sol",
    ambiguous: true,
  });
  expect(resolveSpokenModel("openai-codex", "astra")).toEqual({
    id: "gpt-6.3-astra",
    name: "GPT-6.3 Astra",
    ambiguous: true,
  });
  expect(resolveSpokenModel("openai-codex", "luna")).toEqual({
    id: "gpt-6-luna",
    name: "GPT-6 Luna",
    ambiguous: true,
  });
  expect(resolveSpokenModel("openai-codex", "Terra")).toEqual({
    id: "gpt-6.1-terra",
    name: "GPT-6.1 Terra",
    ambiguous: true,
  });
});

test("a bare Gemini stays on the free-key Flash; Neon answers to its own name", () => {
  expect(resolveSpokenModel("google", "gemini")).toEqual({
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    ambiguous: true,
  });
  // Copilot stopped serving 3.8 Flash (pi 1.9.1), so Neon is its one Gemini.
  expect(resolveSpokenModel("github-copilot", "gemini")).toEqual({
    id: "gemini-4-neon",
    name: "Gemini 4 Neon",
    ambiguous: false,
  });
  for (const provider of ["google", "github-copilot"] as const) {
    expect(resolveSpokenModel(provider, "Neon")).toEqual({
      id: "gemini-4-neon",
      name: "Gemini 4 Neon",
      ambiguous: false,
    });
    expect(resolveSpokenModel(provider, "Gemini 4")?.id).toBe("gemini-4-neon");
  }
});

test("a name no row carries resolves to nothing at all", () => {
  expect(resolveSpokenModel("anthropic", "Luna")).toBeNull();
  expect(resolveSpokenModel("openai-codex", "Sonnet")).toBeNull();
  expect(resolveSpokenModel("anthropic", "")).toBeNull();
  expect(resolveSpokenModel("openrouter", "Luna")).toBeNull();
});

test("the listing pairs each id with the name the user would say", () => {
  const text = namedModelList("openai-codex", [
    "gpt-6-astra",
    "gpt-5.6-luna",
    "some/gateway-id",
  ]);
  expect(text).toContain("gpt-6-astra = GPT-6 Astra");
  expect(text).toContain("gpt-5.6-luna = GPT-5.6 Luna");
  // An id with no display name is still listed — bare, never invented.
  expect(text).toContain("some/gateway-id");
  expect(text).not.toContain("some/gateway-id =");
});

test("the listing is capped and counts what it left out", () => {
  const many = Array.from({ length: 30 }, (_, i) => `m-${i}`);
  expect(namedModelList("openrouter", many, 4)).toBe(
    "m-0, m-1, m-2, m-3 (+26 more)",
  );
});

test("a name resolves only among the models the caller actually offers", () => {
  // The provider serves one GPT row, and it is not the newest one: "gpt" must
  // land on what it CAN run, never on a row this caller does not offer.
  expect(resolveSpokenModel("openai-codex", "gpt", ["gpt-5.6-luna"])).toEqual({
    id: "gpt-5.6-luna",
    name: "GPT-5.6 Luna",
    ambiguous: false,
  });
  expect(
    resolveSpokenModel("anthropic", "opus", ["claude-sonnet-5-5"]),
  ).toBeNull();
});
