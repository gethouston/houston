import { deepStrictEqual, strictEqual } from "node:assert";
import { test } from "node:test";
import {
  applyActivityPatch,
  applyBulkPatch,
} from "../src/data/activity-bulk.ts";
import { activityWrites } from "../src/data/activity-writes.ts";
import type { Activity } from "../src/data/activity.ts";

/**
 * A8: a display alias ("openai") must never land on disk. The domain's own
 * persistence boundary is pinned in `packages/domain/src/activities.test.ts`;
 * this pins the APP's writer, which builds the activity row itself.
 */

test("the app's activity writer canonicalizes the provider it stores", async () => {
  let written: Activity[] = [];
  const writes = activityWrites({
    list: async () => [],
    write: async (_agentPath, items) => {
      written = items;
    },
    now: () => "now",
    newId: () => "m1",
  });
  await writes.create("agent", "Tidy the deck", "", undefined, "openai");
  strictEqual(written[0]?.provider, "openai-codex");
});

const ROW = {
  id: "m1",
  title: "Tidy the deck",
  status: "needs_you",
} as Parameters<typeof applyActivityPatch>[0];

/**
 * The reproduction: the CREATE path canonicalized while the UPDATE path merged
 * the patch verbatim, so re-pinning a mission from the picker (which speaks
 * "openai") wrote a row the engine cannot read a pin from.
 */
test("an update canonicalizes the provider it stores, like the create does", () => {
  const patched = applyActivityPatch(ROW, { provider: "openai" }, "now");

  strictEqual(patched.provider, "openai-codex");
});

test("a bulk update canonicalizes every row it touches", () => {
  const rows = applyBulkPatch(
    [ROW, { ...ROW, id: "m2" }],
    new Set(["m1", "m2"]),
    { provider: "openai" },
    "now",
  );

  deepStrictEqual(
    rows.map((row) => row.provider),
    ["openai-codex", "openai-codex"],
  );
});

test("clearing a pin still deletes the key, and canonical ids pass through", () => {
  const pinned = applyActivityPatch(ROW, { provider: "anthropic" }, "now");
  strictEqual(pinned.provider, "anthropic");
  strictEqual(
    "provider" in applyActivityPatch(pinned, { provider: null }, "now"),
    false,
  );
});
