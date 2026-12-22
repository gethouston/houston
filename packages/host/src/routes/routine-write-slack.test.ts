import { expect, test } from "vitest";
import { MemoryVfs } from "../vfs";
import { createRoutineChecked, updateRoutineChecked } from "./routine-write";

const ROOT = "workspace/agent";
const opts = { triggersEnabled: true, nowIso: "2026-12-22T00:00:00Z" };
const trigger = {
  toolkit: "slack",
  trigger_slug: "SLACK_RECEIVE_MESSAGE",
  trigger_config: { channel: "channel-old", extra: true },
};

test("creating a retired Slack trigger writes the replacement without waiting for a read", async () => {
  const vfs = new MemoryVfs();
  const result = await createRoutineChecked(
    vfs,
    ROOT,
    "workspace",
    {
      name: "Slack",
      prompt: "check",
      trigger,
    },
    opts,
  );
  const expected = {
    ...trigger,
    trigger_slug: "SLACK_CHANNEL_MESSAGE_RECEIVED",
    trigger_config: { channel_id: "channel-old", extra: true },
  };
  expect(result).toMatchObject({ routine: { trigger: expected } });
  expect(
    JSON.parse(
      (await vfs.readText(`${ROOT}/.houston/routines/routines.json`)) ?? "",
    )[0].trigger,
  ).toEqual(expected);
});

test("updating a routine to the retired Slack trigger writes the replacement and keeps channel_id", async () => {
  const vfs = new MemoryVfs();
  const created = await createRoutineChecked(
    vfs,
    ROOT,
    "workspace",
    {
      name: "Scheduled",
      prompt: "check",
      schedule: "0 9 * * *",
    },
    opts,
  );
  if (!("routine" in created)) throw new Error("setup failed");
  const result = await updateRoutineChecked(
    vfs,
    ROOT,
    "workspace",
    created.routine.id,
    {
      trigger: {
        ...trigger,
        trigger_config: {
          ...trigger.trigger_config,
          channel_id: "channel-new",
        },
      },
    },
    opts,
  );
  const expected = {
    ...trigger,
    trigger_slug: "SLACK_CHANNEL_MESSAGE_RECEIVED",
    trigger_config: { channel_id: "channel-new", extra: true },
  };
  expect(result).toMatchObject({ routine: { trigger: expected } });
  const saved = JSON.parse(
    (await vfs.readText(`${ROOT}/.houston/routines/routines.json`)) ?? "",
  )[0];
  expect(saved.trigger).toEqual(expected);
  expect(saved).not.toHaveProperty("schedule");
});
