import { wireTurnPin } from "@houston/engine-adapter/turn-pin";
import { expect, test } from "vitest";

/**
 * The send-time app→engine pin mapping (HOU-695): every send forwards the
 * chat's OWN provider/model so the runtime runs the turn on exactly that
 * pick instead of the agent-wide settings. The mapping must be fail-soft —
 * a stale/unknown UI id must degrade the pin, never hard-fail the turn.
 */

test("maps the app dialect to engine ids (openai → openai-codex, legacy aliases)", () => {
  expect(
    wireTurnPin({ provider: "openai", model: "gpt-6-astra", effort: "high" }),
  ).toEqual({ provider: "openai-codex", model: "gpt-6-astra", effort: "high" });
  // CLI-era bare tier aliases map at the same tier.
  expect(wireTurnPin({ provider: "claude", model: "opus" })).toEqual({
    provider: "anthropic",
    model: "claude-opus-5-6",
  });
});

test("a retired Claude id pins its own family's lineup model", () => {
  // A chat or mission picked before the Claude lineup moved still carries the
  // old id; the send must stay in its family (Opus never becomes Sonnet).
  expect(
    wireTurnPin({ provider: "anthropic", model: "claude-opus-4-8" }),
  ).toEqual({ provider: "anthropic", model: "claude-opus-5-6" });
  expect(
    wireTurnPin({ provider: "anthropic", model: "claude-sonnet-5" }),
  ).toEqual({ provider: "anthropic", model: "claude-sonnet-5-6" });
  for (const model of ["fable", "claude-fable-5", "claude-fable-5-1"])
    expect(wireTurnPin({ provider: "anthropic", model })).toEqual({
      provider: "anthropic",
      model: "claude-fable-5-2",
    });
});

test("modern engine ids pass through verbatim", () => {
  expect(
    wireTurnPin({ provider: "openai-codex", model: "gpt-6-astra" }),
  ).toEqual({
    provider: "openai-codex",
    model: "gpt-6-astra",
  });
});

test("open-catalog gateways keep the stored model verbatim", () => {
  expect(
    wireTurnPin({ provider: "opencode", model: "some-gateway-model" }),
  ).toEqual({ provider: "opencode", model: "some-gateway-model" });
});

test("an unknown model pins verbatim — dropping it let the gateway substitute another provider (HOU-1103)", () => {
  // Behind the hosted gateway a model-less pin reads as NO pin, and the
  // gateway then injects the acting user's stored choice — provider included.
  // A stale domain table must degrade to a visible runtime "model not
  // available" on the CHOSEN provider, never a silent provider switch.
  expect(wireTurnPin({ provider: "anthropic", model: "claude-99" })).toEqual({
    provider: "anthropic",
    model: "claude-99",
  });
});

test("the GPT-5.6 family and GPT-6 Astra ride the pin intact (HOU-1103 regression)", () => {
  // These ids shipped in the picker while the domain catalog still ended at
  // gpt-5.5, so every send dropped the model and the gateway swapped the turn
  // onto the user's stored (e.g. Gemini) choice.
  for (const model of [
    "gpt-5.6-luna",
    "gpt-5.6-sol",
    "gpt-5.6-terra",
    "gpt-6-astra",
  ]) {
    expect(wireTurnPin({ provider: "openai", model })).toEqual({
      provider: "openai-codex",
      model,
    });
  }
});

test("a new pi-ai provider passes through — the open catalog means the adapter no longer gatekeeps provider ids", () => {
  // Validity is enforced upstream (the frontend's effective-provider resolution
  // against the live /v1/catalog) and by the runtime; the adapter can't know
  // every pi-ai id, so a genuinely new provider must pin, not be dropped.
  expect(wireTurnPin({ provider: "groq", model: "llama-3.3-70b" })).toEqual({
    provider: "groq",
    model: "llama-3.3-70b",
  });
  expect(wireTurnPin({ provider: "groq", effort: "low" })).toEqual({
    provider: "groq",
    effort: "low",
  });
});

test("a model without a provider cannot be ownership-checked and is dropped", () => {
  expect(wireTurnPin({ model: "gpt-5.5" })).toBeUndefined();
});

test("mode passes through verbatim alongside the pin", () => {
  expect(
    wireTurnPin({
      provider: "anthropic",
      model: "claude-opus-5-6",
      mode: "plan",
    }),
  ).toEqual({
    provider: "anthropic",
    model: "claude-opus-5-6",
    mode: "plan",
  });
});

test("a mode-only send still pins the mode (plan mode with no provider override)", () => {
  expect(wireTurnPin({ mode: "plan" })).toEqual({ mode: "plan" });
});

test("no mode key when the send carries no mode", () => {
  const pin = wireTurnPin({ provider: "anthropic", model: "claude-opus-5-6" });
  expect(pin).not.toHaveProperty("mode");
});

test("no overrides → no pin (the runtime's own resolution is untouched)", () => {
  expect(wireTurnPin({})).toBeUndefined();
});

test.each(["opus", "sonnet"])(
  "a chat pinned to %s 5.5 sends the 5.6 model",
  (family) => {
    expect(
      wireTurnPin({ provider: "anthropic", model: `claude-${family}-5-5` }),
    ).toEqual({ provider: "anthropic", model: `claude-${family}-5-6` });
  },
);
