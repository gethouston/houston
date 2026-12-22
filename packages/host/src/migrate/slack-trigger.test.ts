import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { migrateAgentStore } from "./agent-store";
import { migrateSlackTriggers } from "./slack-trigger";

describe("Slack trigger migration", () => {
  const roots: string[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true });
  });
  function fixture(raw: string) {
    const root = mkdtempSync(join(tmpdir(), "slack-trigger-"));
    roots.push(root);
    const agent = join(root, "Workspace", "Agent");
    const path = join(agent, ".houston/routines/routines.json");
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, raw);
    return { root, agent, path };
  }
  const old = (config: Record<string, unknown>, enabled = true) => ({
    id: "routine",
    enabled,
    extra: "kept",
    trigger: {
      toolkit: "slack",
      trigger_slug: "SLACK_RECEIVE_MESSAGE",
      trigger_config: config,
      connected_account_id: "account-placeholder",
    },
  });
  it("rewrites enabled and disabled routines, preserving channel_id and other fields", () => {
    const entries = [
      old({ channel: "channel-old", extra: ["kept"] }),
      old({ channel: "discard", channel_id: "channel-new" }, false),
      old({}),
    ];
    const { root, path } = fixture(JSON.stringify(entries));
    migrateSlackTriggers({ workspacesRoot: root, log: () => {} });
    const next = JSON.parse(readFileSync(path, "utf8"));
    expect(next).toEqual(
      entries.map((entry, i) => ({
        ...entry,
        trigger: {
          ...entry.trigger,
          trigger_slug: "SLACK_CHANNEL_MESSAGE_RECEIVED",
          trigger_config: [
            { channel_id: "channel-old", extra: ["kept"] },
            { channel_id: "channel-new" },
            {},
          ][i],
        },
      })),
    );
    const before = statSync(path);
    const bytes = readFileSync(path, "utf8");
    migrateSlackTriggers({ workspacesRoot: root, log: () => {} });
    expect(readFileSync(path, "utf8")).toBe(bytes);
    expect(statSync(path).mtimeMs).toBe(before.mtimeMs);
    expect(readdirSync(dirname(path))).toEqual(["routines.json"]);
  });
  it("keeps unrelated entries byte-identical even inside a changed document", () => {
    const untouched =
      ' { "id" : "cron", "schedule":"0 9 * * *", "nested": ["a,]", {"x":true}] } ';
    const { root, path } = fixture(
      `[${untouched},${JSON.stringify(old({ channel: "channel-old" }))},null]`,
    );
    migrateSlackTriggers({ workspacesRoot: root, log: () => {} });
    expect(readFileSync(path, "utf8")).toContain(untouched);
  });
  it("does not rewrite other toolkits, current slugs, or malformed entries", () => {
    const other = old({ channel: "keep" });
    other.trigger.toolkit = "other";
    const current = old({ channel: "keep" });
    current.trigger.trigger_slug = "SLACK_CHANNEL_MESSAGE_RECEIVED";
    const raw = JSON.stringify(
      [
        other,
        current,
        null,
        "stray",
        {
          trigger: { toolkit: "slack", trigger_slug: "SLACK_RECEIVE_MESSAGE" },
        },
      ],
      null,
      4,
    );
    const { root, path } = fixture(raw);
    const before = statSync(path);
    migrateSlackTriggers({ workspacesRoot: root, log: () => {} });
    expect(readFileSync(path, "utf8")).toBe(raw);
    expect(statSync(path).mtimeMs).toBe(before.mtimeMs);
  });
  it("reports a malformed document and continues with the next agent", () => {
    const { root, agent, path } = fixture("{not json");
    const healthy = join(
      root,
      "Workspace",
      "Healthy",
      ".houston/routines/routines.json",
    );
    mkdirSync(dirname(healthy), { recursive: true });
    writeFileSync(healthy, JSON.stringify([old({ channel: "channel-old" })]));
    mkdirSync(join(root, "Workspace", "Empty", ".houston"), {
      recursive: true,
    });
    const errors: unknown[] = [];
    migrateSlackTriggers({
      workspacesRoot: root,
      log: (_message, error) => errors.push(error),
    });
    expect(errors).toEqual([expect.any(SyntaxError)]);
    expect(readFileSync(path, "utf8")).toBe("{not json");
    expect(
      JSON.parse(readFileSync(healthy, "utf8"))[0].trigger.trigger_slug,
    ).toBe("SLACK_CHANNEL_MESSAGE_RECEIVED");
    expect(readdirSync(agent)).toEqual([".houston"]);
  });
  it("finishes the pool migration with a malformed routines file", async () => {
    const { root, agent, path } = fixture("{not json");
    const errors: unknown[] = [];
    const report = await migrateAgentStore({
      workspacesRoot: root,
      agentRoot: agent,
      log: (_message, error) => {
        if (error) errors.push(error);
      },
    });
    expect(report.routinesStamped).toBe(0);
    expect(errors).toEqual([expect.any(SyntaxError)]);
    expect(readFileSync(path, "utf8")).toBe("{not json");
  });
  it("runs through the pool migration after copying legacy flat routines", async () => {
    const { root, agent, path } = fixture("[]");
    rmSync(path);
    writeFileSync(
      join(agent, ".houston/routines.json"),
      JSON.stringify([old({ channel: "channel-old" })]),
    );
    await migrateAgentStore({
      workspacesRoot: root,
      agentRoot: agent,
      log: () => {},
    });
    expect(JSON.parse(readFileSync(path, "utf8"))[0].trigger).toMatchObject({
      trigger_slug: "SLACK_CHANNEL_MESSAGE_RECEIVED",
      trigger_config: { channel_id: "channel-old" },
    });
  });
});
