import { SEED_AGENT_ID } from "@houston/fake-host";
import { expect, test } from "./support/fixtures";
import { openTeamSection } from "./support/team-nav";

/**
 * The host's global reactivity stream (`/v1/events`) must actually reach the
 * app: a server-side domain event has to invalidate the matching query and
 * trigger a refetch. Regression guard for the unbound-fetch "Illegal
 * invocation" bug that silently killed the whole stream in browsers — every
 * unit test passed (Node's fetch is receiver-agnostic) while no server event
 * ever reached a real client, so agent-written routines/skills/files never
 * refreshed without a remount.
 */
test.use({ teamBoard: true });

test("a server-emitted domain event triggers a client refetch", async ({
  page,
  emitHostEvent,
}) => {
  const routinePath = `/agents/${SEED_AGENT_ID}/routines`;
  let routineFetches = 0;
  page.on("request", (req) => {
    if (req.method() === "GET" && new URL(req.url()).pathname === routinePath)
      routineFetches += 1;
  });

  await Promise.all([
    page.waitForResponse(
      (res) => new URL(res.url()).pathname === "/v1/events" && res.ok(),
    ),
    page.goto("/"),
  ]);
  const [initial] = await Promise.all([
    page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === routinePath,
    ),
    openTeamSection(page, "Routines"),
  ]);
  expect(await initial.finished()).toBeNull();
  await expect(
    page.getByRole("button", { name: "New routine" }).first(),
  ).toBeVisible();
  const baseline = routineFetches;

  // A host-side change (e.g. the agent writing routines.json caught by the
  // host's watcher) emits RoutinesChanged on /v1/events → the app must
  // refetch the routines query without any navigation.
  await emitHostEvent("RoutinesChanged", SEED_AGENT_ID);
  await expect
    .poll(() => routineFetches, { timeout: 10_000 })
    .toBeGreaterThan(baseline);
});
