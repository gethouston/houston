import { describe, expect, it } from "vitest";
import { ONBOARDING_COMPANY_SIZES } from "./onboarding.ts";

// The gateway (cloud repo) accepts and answers these exact values: a change
// here is a wire change on both sides.
describe("onboarding wire contract", () => {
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
