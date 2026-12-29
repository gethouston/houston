import { FAKE_HOST_URL, SEED_AGENT_ID } from "@houston/fake-host";
import { expect, test } from "./support/fixtures";
import { missionCard } from "./support/team-nav";

/**
 * Event-bus handler health: firing every common global event type must not
 * make any subscribed handler throw. The engine-adapter bus CATCHES handler
 * throws (one bad subscriber must not starve the rest), which also means a
 * throwing handler fails silently in production — its invalidation/analytics/
 * notification work just stops. This guard turns that silence into a red test.
 *
 * (Born from a live incident: a recurring "Can only call Window.setTimeout on
 * instances of Window" TypeError in a desktop dev session, caught and eaten by
 * the bus on every event. The bus now logs the stack when it happens — see
 * engine-adapter/bus.ts — and this spec keeps the common event paths clean.)
 */
test("global events do not make any bus handler throw", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.stack ?? err}`));

  await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/v1/events" && response.ok(),
    ),
    page.goto("/"),
  ]);
  await expect(missionCard(page, "Plan a trip to Tokyo")).toBeVisible();

  for (const type of [
    "FilesChanged",
    "ActivityChanged",
    "ConversationsChanged",
    "RoutinesChanged",
    "RoutineRunsChanged",
    "SkillsChanged",
    "LearningsChanged",
    "ConfigChanged",
    "WorkspacesChanged",
    "CustomIntegrationsChanged",
  ]) {
    const emitted = await request.post(`${FAKE_HOST_URL}/__test__/emit`, {
      data: { type, agentPath: "Personal/Seed Agent" },
    });
    expect(emitted.ok()).toBe(true);
  }

  // This write emits the last ActivityChanged on the same ordered stream.
  const marker = "Event delivery marker";
  const written = await request.post(
    `${FAKE_HOST_URL}/agents/${SEED_AGENT_ID}/activities`,
    {
      data: { id: "event-delivery-marker", title: marker, status: "needs_you" },
    },
  );
  expect(written.ok()).toBe(true);
  await expect(missionCard(page, marker)).toBeVisible();

  const thrown = errors.filter((e) => /handler threw/i.test(e));
  for (const e of thrown) console.log("CAPTURED:", e);
  expect(thrown).toEqual([]);
});
