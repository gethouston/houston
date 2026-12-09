import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HoustonEngineError } from "@houston/engine-adapter/client/errors";
import {
  type MigrationErrorCopy,
  type MigrationGatewayEngine,
  migrationCall,
} from "../src/lib/cloud-migration-errors.ts";
import {
  runStep,
  taskFailureOutcome,
} from "../src/lib/cloud-migration-step.ts";
import { classifyQuietError } from "../src/lib/quiet-error-class.ts";

/**
 * HOUSTON-APP-5NG: the gateway answers a migration import it cannot run right
 * now with 503 `compute_busy` ("agent busy; retry in a moment"). The settle
 * path reports `outcome.cause` through `reportError`, which sends any class
 * `classifyQuietError` names to the burst-collapsed warning instead of a
 * Sentry issue. The failure the wizard hands over must still carry the
 * gateway's refusal code, or every busy answer files an error-level issue.
 */

const COPY: MigrationErrorCopy = {
  notConnected: "We can't reach the cloud right now.",
  signedOut: "Sign in again to keep moving your data.",
};

function busyEngine(): MigrationGatewayEngine {
  const refuse = async (): Promise<never> => {
    throw new HoustonEngineError(
      503,
      { error: "agent busy; retry in a moment", code: "compute_busy" },
      2000,
    );
  };
  return {
    migrationImport: refuse,
    migrationComplete: refuse,
    migrationStatus: refuse,
  };
}

async function failedUpload(): Promise<unknown> {
  return runStep(
    "uploading",
    () =>
      migrationCall(
        "migration import",
        { engine: busyEngine, copy: COPY },
        (engine) => engine.migrationImport("a1", new ArrayBuffer(0)),
      ),
    () => false,
  ).catch((err: unknown) => err);
}

describe("a busy gateway during a migration import", () => {
  it("keeps the row's labelled server reason", async () => {
    const outcome = taskFailureOutcome(await failedUpload(), false);
    assert.equal(outcome.kind, "failed");
    if (outcome.kind !== "failed") return;
    assert.equal(outcome.step, "uploading");
    assert.equal(
      outcome.message,
      "migration import: agent busy; retry in a moment",
    );
    assert.equal(outcome.transport, false);
  });

  it("reports as the quiet compute_busy class, not a Sentry issue", async () => {
    const outcome = taskFailureOutcome(await failedUpload(), false);
    assert.equal(outcome.kind, "failed");
    if (outcome.kind !== "failed") return;
    assert.equal(classifyQuietError(outcome.cause), "compute_busy");
  });
});
