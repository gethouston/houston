import { expect, test } from "vitest";
import { toSdkEffort } from "./effort";

// Every model the anthropic provider offers (Sonnet 5.6, Opus 5.6, Fable 5.2,
// Haiku 5.5) supports low effort, so a stored `minimal` keeps thinking on.
test("minimal keeps thinking on at the lowest effort", () => {
  expect(toSdkEffort("minimal")).toEqual({
    thinking: { type: "adaptive" },
    effort: "low",
  });
});

test("low / medium / high enable thinking with the matching effort", () => {
  expect(toSdkEffort("low")).toEqual({
    thinking: { type: "adaptive" },
    effort: "low",
  });
  expect(toSdkEffort("medium")).toEqual({
    thinking: { type: "adaptive" },
    effort: "medium",
  });
  expect(toSdkEffort("high")).toEqual({
    thinking: { type: "adaptive" },
    effort: "high",
  });
});

test("xhigh sends the matching SDK effort", () => {
  expect(toSdkEffort("xhigh")).toEqual({
    thinking: { type: "adaptive" },
    effort: "xhigh",
  });
});
