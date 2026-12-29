import { ok } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (rel: string) =>
  readFileSync(new URL(rel, import.meta.url), "utf8");

/**
 * Skills have no screen of their own: a skill-setup chat's notification opens
 * the employee's own Skills section, where the chat reopens, unless the person
 * is already in that employee's settings.
 */
describe("the skill-setup notification", () => {
  const src = read("../src/hooks/session-notification-navigate.ts");

  it("lands on the employee's Skills section, arming the chat once there", () => {
    ok(src.includes('openAgentSettings(agent.id, "skills", {'), "opens it");
    // Armed on arrival, like the routine chat: a deferred navigation must not
    // leave the id for another employee's section to spend.
    ok(src.includes("onOpened: () =>"));
    ok(src.includes("setPendingSkillChatActivityId(target.activityId)"));
    ok(
      src.includes("canOpenAgentSettings(capabilities, agent)"),
      "only for someone who may open that employee's settings",
    );
  });

  it("stays put only when that employee's Skills section is on screen", () => {
    ok(src.includes("shown?.agentId === agent.id"));
    ok(src.includes('shown.section === "skills"'));
    const pane = read("../src/components/team-view/agent-settings-pane.tsx");
    ok(pane.includes("onSectionShown={"), "the pane reports what it shows");
  });
});

/**
 * The Integrations screen is the apps catalog and nothing else: no tab
 * cluster, no tab store, no gate.
 */
describe("the Integrations screen", () => {
  const header = read(
    "../src/components/integrations-view/integrations-header.tsx",
  );

  it("draws one static heading lozenge, never a switcher", () => {
    ok(header.includes("heading: true"), "the identity carries the h1");
    ok(!header.includes("PageHeaderSwitcher"), "nothing to switch");
    ok(!header.includes("usePageHeaderTabsCollapsed"));
    ok(
      header.includes('"data-integrations-tab": "catalog"'),
      "the marker the specs address",
    );
  });
});
