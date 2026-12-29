import assert from "node:assert/strict";
import test from "node:test";
import type { Workspace } from "../src/lib/types.ts";
import { workspaceGateState } from "../src/lib/workspace-switch.ts";

const ws = (id: string, isDefault = false): Workspace => ({
  id,
  name: id,
  isDefault,
  createdAt: "2026-01-01T00:00:00.000Z",
});

const PERSONAL = ws("ws_personal", true);

// HOU-818: the Settings gate used to spin forever on a failed workspace load,
// because "loading" and "load failed" both read as `current === null`.

test("gate is loading while the store is still fetching", () => {
  assert.equal(
    workspaceGateState({ current: null, loading: true, loadError: false }),
    "loading",
  );
});

test("gate is failed once a THROWN load leaves no workspace", () => {
  assert.equal(
    workspaceGateState({ current: null, loading: false, loadError: true }),
    "failed",
  );
});

test("gate is empty when the load succeeded with nothing to show", () => {
  // Nothing is broken here, so the screen must not blame the connection.
  assert.equal(
    workspaceGateState({ current: null, loading: false, loadError: false }),
    "empty",
  );
});

test("gate is ready as soon as a workspace is current", () => {
  assert.equal(
    workspaceGateState({ current: PERSONAL, loading: false, loadError: false }),
    "ready",
  );
});

test("gate prefers a current workspace over an in-flight refresh", () => {
  // Reachable state: App.tsx's boot splash now gates on `loaded` (has a load
  // ever settled), so a retry or a later refresh re-raises `loading` while the
  // shell keeps rendering. An already-resolved workspace must keep its content
  // rather than flashing a spinner over it.
  assert.equal(
    workspaceGateState({ current: PERSONAL, loading: true, loadError: false }),
    "ready",
  );
});

test("gate spins during a retry that follows a failure", () => {
  // The Settings retry path: `loadError` is still true from the failed attempt
  // until the new one settles, but a load IS in flight, so the user sees
  // progress instead of the error card they just clicked.
  assert.equal(
    workspaceGateState({ current: null, loading: true, loadError: true }),
    "loading",
  );
});
