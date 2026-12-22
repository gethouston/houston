import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import * as slack from "../migrate/slack-trigger";
import { LocalPaths } from "../paths";
import { LocalWorkspaceStore } from "../store/local";
import { BootTelemetry } from "../telemetry/boot";
import { FsVfs } from "../vfs";
import { runHostMigrations } from "./host-migrations";
import type { LocalHostState } from "./host-state";

const roots: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

test("a Slack migration workspace-listing failure is reported and boot continues", async () => {
  const root = mkdtempSync(join(tmpdir(), "host-migrations-"));
  roots.push(root);
  const error = new Error("workspace listing failed");
  vi.spyOn(slack, "migrateSlackTriggers").mockImplementationOnce(() => {
    throw error;
  });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const boot = new BootTelemetry();
  const record = vi.spyOn(boot, "record");
  const state = {
    boot,
    store: new LocalWorkspaceStore(root, "local-owner"),
    vfs: new FsVfs(root),
    paths: new LocalPaths(),
  } as LocalHostState;
  await expect(
    runHostMigrations(
      {
        workspacesRoot: root,
        credentialsPath: join(root, "credentials.json"),
        port: 0,
        token: "test-token",
        runtimeCommand: ["true"],
      },
      state,
    ),
  ).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledWith(
    "[local-host] Slack trigger migration failed (continuing)",
    error,
  );
  expect(record).toHaveBeenCalledWith("migrations", expect.any(Number));
});
