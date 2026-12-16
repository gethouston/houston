import { EngineError } from "@houston/runtime-client";
import { expect, test } from "vitest";
import { truncateOutcome } from "./conversation-truncate";

const refusing = (status: number, error: string) => () =>
  Promise.reject(new EngineError(status, JSON.stringify({ error })));

test("a cut the runtime made answers ok with what it removed", async () => {
  await expect(
    truncateOutcome(async () => ({ ok: true, removed: 3 })),
  ).resolves.toEqual({ ok: true, removed: 3 });
});

// HOUSTON-APP-5PE: a mission chat painted from the local copy after its
// history read answered 404. Every edit then threw "turn not found" and the
// person could never resend. The server holds nothing to cut, so the edit
// goes ahead as that chat's first turn.
test("a conversation the server does not hold rewinds on the client alone", async () => {
  await expect(
    truncateOutcome(refusing(404, "conversation not found")),
  ).resolves.toEqual({ ok: true, removed: 0 });
});

test("an unknown turn in a known conversation is a refusal, not a throw", async () => {
  await expect(
    truncateOutcome(refusing(404, "turn not found")),
  ).resolves.toEqual({ ok: false, refusal: "turn_not_found" });
});

test("a turn that raced the edit is a refusal, not a throw", async () => {
  await expect(truncateOutcome(refusing(409, "turn running"))).resolves.toEqual(
    { ok: false, refusal: "turn_running" },
  );
});

test("any other failure still throws", async () => {
  await expect(
    truncateOutcome(refusing(404, "agent not found")),
  ).rejects.toMatchObject({ status: 404 });
  await expect(truncateOutcome(refusing(500, "boom"))).rejects.toMatchObject({
    status: 500,
  });
});
