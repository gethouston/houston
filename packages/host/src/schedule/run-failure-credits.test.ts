import { expect, test } from "vitest";
import { routineRunErrorSummary, routineRunFailure } from "./run-failure";

test("routine history names the usage-credit requirement without promising a reset", () => {
  const error = {
    kind: "usage_credits_required",
    provider: "anthropic",
    model: "claude-fable-5-2",
    message: "Fable 5.2 requires usage credits.",
  } as const;
  const summary = routineRunErrorSummary(routineRunFailure(error), error);
  expect(summary).toContain("requires usage credits");
  expect(summary).toContain("Choose another model");
  expect(summary).not.toContain("reset");
});
