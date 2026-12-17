import { EngineError } from "@houston/runtime-client";
import { expect, test } from "vitest";
import { truncateOutcome } from "./conversation-truncate";

const refusing = (status: number, body: Record<string, string>) => () =>
  Promise.reject(new EngineError(status, JSON.stringify(body)));

test("a cut the runtime made answers ok with what it removed", async () => {
  await expect(
    truncateOutcome(async () => ({ ok: true, removed: 3 })),
  ).resolves.toEqual({ ok: true, removed: 3 });
});

// HOUSTON-APP-5PE: a mission chat painted from the saved copy after its
// history read answered 404. Every edit threw "turn not found" and was
// reported as a bug. The server holds nothing to rewind: a refusal.
test("a conversation the server does not hold is the conversation_gone refusal", async () => {
  await expect(
    truncateOutcome(
      refusing(404, {
        error: "conversation not found",
        code: "conversation_not_found",
      }),
    ),
  ).resolves.toEqual({ ok: false, refusal: "conversation_gone" });
});

test("an unknown turn in a known conversation is a refusal, not a throw", async () => {
  await expect(
    truncateOutcome(
      refusing(404, { error: "turn not found", code: "turn_not_found" }),
    ),
  ).resolves.toEqual({ ok: false, refusal: "turn_not_found" });
});

test("the code wins over the prose", async () => {
  await expect(
    truncateOutcome(
      refusing(404, {
        error: "turn not found",
        code: "conversation_not_found",
      }),
    ),
  ).resolves.toEqual({ ok: false, refusal: "conversation_gone" });
});

test("a runtime older than the code is read by its prose", async () => {
  await expect(
    truncateOutcome(refusing(404, { error: "conversation not found" })),
  ).resolves.toEqual({ ok: false, refusal: "conversation_gone" });
  await expect(
    truncateOutcome(refusing(404, { error: "turn not found" })),
  ).resolves.toEqual({ ok: false, refusal: "turn_not_found" });
});

test("a turn that raced the edit is a refusal, not a throw", async () => {
  await expect(
    truncateOutcome(refusing(409, { error: "turn running" })),
  ).resolves.toEqual({ ok: false, refusal: "turn_running" });
});

test("any other failure still throws", async () => {
  await expect(
    truncateOutcome(refusing(404, { error: "agent not found" })),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    truncateOutcome(refusing(404, { error: "constructor" })),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    truncateOutcome(refusing(500, { error: "boom" })),
  ).rejects.toMatchObject({ status: 500 });
});
