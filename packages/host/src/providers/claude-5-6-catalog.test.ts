import { expect, test } from "vitest";
import { buildProviderCatalog } from "./pi-catalog";

test.each(["opus", "sonnet"])(
  "catalog offers %s 5.6 and keeps 5.5 as a hidden alias",
  (family) => {
    const models = buildProviderCatalog().find(
      (row) => row.id === "anthropic",
    )?.models;
    const id = `claude-${family}-5-6`;
    expect(models?.find((row) => row.id === id)).toMatchObject({
      contextWindow: 1_000_000,
      maxTokens: 128_000,
      reasoning: true,
      vision: true,
      thinkingLevels: ["low", "medium", "high", "xhigh", "max"],
    });
    expect(models?.find((row) => row.id === id)?.runsAs).toBeUndefined();
    expect(
      models?.find((row) => row.id === `claude-${family}-5-5`)?.runsAs,
    ).toBe(id);
  },
);
