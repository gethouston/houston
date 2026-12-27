import { expect, test } from "vitest";
import { AgentNameConflictError } from "../ports";
import { MemoryWorkspaceStore } from "./memory";

test("getOrCreatePersonalWorkspace is idempotent (same user => same workspace id)", async () => {
  const s = new MemoryWorkspaceStore();
  const a = await s.getOrCreatePersonalWorkspace("user-1");
  const b = await s.getOrCreatePersonalWorkspace("user-1");

  expect(a.id).toBe(b.id);
  expect(a.kind).toBe("personal");
  expect(a.name).toBe("Personal");
  expect(a.ownerUserId).toBe("user-1");
  expect(a.slug).toBe("user-1");
});

test("listWorkspaces / listAllAgents enumerate every tenant (admin view)", async () => {
  const s = new MemoryWorkspaceStore();
  const ws1 = await s.getOrCreatePersonalWorkspace("user-1");
  const ws2 = await s.getOrCreatePersonalWorkspace("user-2");
  await s.createAgent({ workspaceId: ws1.id, name: "A1" });
  await s.createAgent({ workspaceId: ws2.id, name: "B1" });
  await s.createAgent({ workspaceId: ws2.id, name: "B2" });

  const workspaces = await s.listWorkspaces();
  expect(workspaces.map((w) => w.ownerUserId).sort()).toEqual([
    "user-1",
    "user-2",
  ]);

  const all = await s.listAllAgents();
  expect(all.map((a) => a.name).sort()).toEqual(["A1", "B1", "B2"]);
});

test("renameAgent onto an existing sibling name is a typed conflict (#172)", async () => {
  const s = new MemoryWorkspaceStore();
  const ws = await s.getOrCreatePersonalWorkspace("u1");
  const hr = await s.createAgent({ workspaceId: ws.id, name: "HRAgent" });
  await s.createAgent({ workspaceId: ws.id, name: "SalesAgent" });

  await expect(s.renameAgent(hr.id, "SalesAgent")).rejects.toBeInstanceOf(
    AgentNameConflictError,
  );
  // Renaming to the CURRENT name stays a no-op success.
  expect((await s.renameAgent(hr.id, "HRAgent")).name).toBe("HRAgent");
});
