import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  LocalDirStore,
  type ObjectStore,
} from "@houston/runtime-client/object-sync";
import { expect, test } from "vitest";
import type { PiBackendDeps } from "../backends/pi/backend";
import { startTurnCheckpoints } from "./turn-checkpoint";
import { startTurnRequestFilesystem } from "./turn-claimed-hydration";
import { gateTurnTools } from "./turn-deferred-files";
import { syncTurnFilesystem } from "./turn-filesystem";

type TurnTool = PiBackendDeps["customTools"][number];

const prefix = "ws/w1/agent-1";
const agentRel = "workspaces/Personal/Bob";

/** An agent with three files of its own behind the prompt, and a store that
 *  records every key a download is asked for. */
async function claimedTurn() {
  const storeRoot = mkdtempSync(join(tmpdir(), "on-demand-store-"));
  const agent = join(storeRoot, prefix, agentRel);
  mkdirSync(join(agent, ".houston", "runtime", "conversations"), {
    recursive: true,
  });
  mkdirSync(join(agent, "uploads"), { recursive: true });
  mkdirSync(join(agent, "reports"), { recursive: true });
  writeFileSync(join(agent, "CLAUDE.md"), "# Bob\n");
  writeFileSync(join(agent, "uploads", "notes.md"), "notes");
  writeFileSync(join(agent, "uploads", "photo.png"), "png");
  writeFileSync(join(agent, "reports", "q3.md"), "q3");
  const inner = new LocalDirStore(storeRoot);
  const asked: string[] = [];
  const counting: ObjectStore = {
    list: (p) => inner.list(p),
    manifest: (p) => inner.manifest(p),
    download: async (key, destination, options) => {
      asked.push(key.slice(`${prefix}/${agentRel}/`.length));
      return inner.download(key, destination, options);
    },
    upload: (source, key, options) => inner.upload(source, key, options),
    delete: (key, options) => inner.delete(key, options),
  };
  const preparation = await startTurnRequestFilesystem({
    store: counting,
    prefix,
    root: mkdtempSync(join(tmpdir(), "on-demand-root-")),
    turn: {
      claim: {
        id: "claim-1",
        token: "token-1",
        bootId: "boot-1",
        heartbeatUrl: "https://heartbeat.test",
      },
      conversationId: "c1",
    },
    timings: {},
  });
  const fs = await preparation.hydrated;
  const ownFiles = () =>
    asked.filter((rel) => !rel.startsWith(".") && rel !== "CLAUDE.md");
  const tool = (name: string): TurnTool => {
    const [gated] = gateTurnTools(
      [
        {
          name,
          execute: async () => ({ content: [], details: undefined }),
        } as unknown as TurnTool,
      ],
      fs.deferredGate,
      fs.workspaceDir,
    );
    if (!gated) throw new Error("gate dropped the tool");
    return gated;
  };
  const call = (name: string, params: object = {}) =>
    tool(name).execute(
      "call-1",
      params as never,
      undefined,
      undefined,
      {} as never,
    );
  const sync = () =>
    syncTurnFilesystem({
      store: inner,
      prefix,
      filesystem: fs,
      conversationId: "c1",
      claimed: true,
    });
  return { fs, preparation, agent, inner, ownFiles, call, sync };
}

test("a claimed turn downloads only the agent files its tools name", async () => {
  const turn = await claimedTurn();
  await turn.call("read", { path: "uploads/notes.md" });
  expect(turn.ownFiles()).toEqual(["uploads/notes.md"]);
  expect(existsSync(join(turn.fs.workspaceDir, "uploads", "notes.md"))).toBe(
    true,
  );
  expect(existsSync(join(turn.fs.workspaceDir, "uploads", "photo.png"))).toBe(
    false,
  );

  // The turn edits the one file it read; the prompt ends.
  writeFileSync(join(turn.fs.workspaceDir, "uploads", "notes.md"), "edited");
  turn.fs.abandonDeferred?.();
  const synced = await turn.sync();
  expect(synced.uploaded).toEqual([`${agentRel}/uploads/notes.md`]);
  expect(synced.deleted).toEqual([]);
  expect(readFileSync(join(turn.agent, "uploads", "notes.md"), "utf8")).toBe(
    "edited",
  );
  expect(existsSync(join(turn.agent, "uploads", "photo.png"))).toBe(true);
  expect(existsSync(join(turn.agent, "reports", "q3.md"))).toBe(true);
  expect(turn.ownFiles()).toEqual(["uploads/notes.md"]);
  expect(await turn.preparation.settled).toMatchObject({ ok: false });
});

test("a search loads only the folder it searches", async () => {
  const turn = await claimedTurn();
  await turn.call("grep", { path: "reports" });
  expect(turn.ownFiles()).toEqual(["reports/q3.md"]);
});

test("a shell command loads every agent file before it runs", async () => {
  const turn = await claimedTurn();
  await turn.call("bash", { command: "ls -R" });
  expect(turn.ownFiles().sort()).toEqual([
    "reports/q3.md",
    "uploads/notes.md",
    "uploads/photo.png",
  ]);
  for (const rel of ["reports/q3.md", "uploads/notes.md", "uploads/photo.png"])
    expect(existsSync(join(turn.fs.workspaceDir, ...rel.split("/")))).toBe(
      true,
    );
  await turn.fs.workspaceReady;
  const synced = await turn.sync();
  expect(synced.uploaded).toEqual([]);
  expect(synced.deleted).toEqual([]);
  expect(await turn.preparation.settled).toMatchObject({ ok: true });
});

test("a checkpoint saves the turn's edits while its other files stay unloaded", async () => {
  const turn = await claimedTurn();
  await turn.call("read", { path: "uploads/notes.md" });
  writeFileSync(join(turn.fs.workspaceDir, "uploads", "notes.md"), "edited");
  let saved: (rels: readonly string[]) => void = () => undefined;
  const landed = new Promise<readonly string[]>((resolve) => {
    saved = resolve;
  });
  const checkpoints = startTurnCheckpoints({
    store: turn.inner,
    prefix,
    filesystem: turn.fs,
    conversationId: "c1",
    heartbeat: { fenced: false },
    landed: { add: (rels) => saved(rels) },
    intervalMs: 1,
  });
  checkpoints.observe({ type: "tool_start", data: { name: "Edit" } } as never);
  checkpoints.observe({ type: "tool_end", data: { name: "Edit" } } as never);
  expect(await landed).toEqual([`${agentRel}/uploads/notes.md`]);
  await checkpoints.stop();
  expect(readFileSync(join(turn.agent, "uploads", "notes.md"), "utf8")).toBe(
    "edited",
  );
  expect(existsSync(join(turn.agent, "uploads", "photo.png"))).toBe(true);
  expect(turn.ownFiles()).toEqual(["uploads/notes.md"]);
});
