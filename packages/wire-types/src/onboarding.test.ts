import { describe, expect, it } from "vitest";
import {
  ONBOARDING_ANSWER_SKIPPED,
  ONBOARDING_ANSWER_SOMETHING_ELSE,
  ONBOARDING_COMPANY_SIZES,
  ONBOARDING_INVALID_ROLE,
} from "./onboarding.ts";

// The gateway (cloud repo) accepts and answers these exact values: a change
// here is a wire change on both sides.
describe("onboarding wire contract", () => {
  it("pins the two answers outside a catalog and the role refusal", () => {
    expect(ONBOARDING_ANSWER_SKIPPED).toBe("skipped");
    expect(ONBOARDING_ANSWER_SOMETHING_ELSE).toBe("something_else");
    expect(ONBOARDING_INVALID_ROLE).toBe("invalid_role");
  });

  it("pins the company-size buckets, smallest first", () => {
    expect(ONBOARDING_COMPANY_SIZES).toEqual([
      "solo",
      "2_10",
      "11_50",
      "51_200",
      "201_1000",
      "1000_plus",
    ]);
  });
});
