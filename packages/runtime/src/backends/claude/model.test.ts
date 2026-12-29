import { expect, test } from "vitest";
import { toSdkModel } from "./model";

test("SDK model ids and bare family names pass through unchanged", () => {
  expect(toSdkModel("claude-sonnet-4-6")).toBe("claude-sonnet-4-6");
  expect(toSdkModel("claude-opus-9-9")).toBe("claude-opus-9-9");
  expect(toSdkModel("sonnet")).toBe("sonnet");
});
