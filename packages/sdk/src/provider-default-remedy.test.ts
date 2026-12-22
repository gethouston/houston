import { expect, test } from "vitest";
import { providerDefaultRemedy } from "./provider-catalog";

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
