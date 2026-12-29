import { expect, test } from "vitest";
import { memberRoutinesSchema } from "./member-routines";

const routine = {
  routineId: "daily",
  name: "Daily summary",
  agentSlug: "0123456789abcdef",
  agentName: "Sales",
  kind: "schedule",
  enabled: true,
};

// The only check on how strict the gateway answer shape is: the SDK test's
// body is wrong in many fields at once, so it would still pass if one of
// these became optional.
test.each([
  ["an unknown kind", { routines: [{ ...routine, kind: "cron" }] }],
  ["a missing list", {}],
  [
    "a missing enabled flag",
    { routines: [{ ...routine, enabled: undefined }] },
  ],
])("memberRoutinesSchema refuses %s", (_label, body) => {
  expect(memberRoutinesSchema.safeParse(body).success).toBe(false);
});
