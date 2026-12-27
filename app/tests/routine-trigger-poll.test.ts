import { strictEqual } from "node:assert";
import { describe, it } from "node:test";
import type { TriggerStatusItem } from "@houston/engine-adapter";
import {
  TRIGGER_STATUS_POLL_MS,
  triggerActivationKind,
  triggerStatusPollInterval,
  webhookActivationState,
} from "../src/components/agent/routine-trigger-maps.ts";

const item = (
  routine_id: string,
  status: TriggerStatusItem["status"],
): TriggerStatusItem => ({ routine_id, status });

describe("triggerStatusPollInterval", () => {
  it("never polls when there are no trigger routines", () => {
    strictEqual(triggerStatusPollInterval([], null), false);
    strictEqual(triggerStatusPollInterval([], [item("r1", "pending")]), false);
  });

  it("polls while a routine has no status yet (host still resolving)", () => {
    // null: an older host feature-detected as no trigger backend.
    strictEqual(
      triggerStatusPollInterval(["r1"], null),
      TRIGGER_STATUS_POLL_MS,
    );
    // present list but this routine is missing from it.
    strictEqual(
      triggerStatusPollInterval(["r1"], [item("other", "active")]),
      TRIGGER_STATUS_POLL_MS,
    );
  });

  it("polls while any routine is pending or error", () => {
    strictEqual(
      triggerStatusPollInterval(["r1"], [item("r1", "pending")]),
      TRIGGER_STATUS_POLL_MS,
    );
    strictEqual(
      triggerStatusPollInterval(["r1"], [item("r1", "error")]),
      TRIGGER_STATUS_POLL_MS,
    );
  });

  it("polls when even one of several routines is still settling", () => {
    strictEqual(
      triggerStatusPollInterval(
        ["r1", "r2"],
        [item("r1", "active"), item("r2", "pending")],
      ),
      TRIGGER_STATUS_POLL_MS,
    );
  });

  it("stops once every routine is active", () => {
    strictEqual(
      triggerStatusPollInterval(
        ["r1", "r2"],
        [item("r1", "active"), item("r2", "active")],
      ),
      false,
    );
  });

  it("stops on a paused state — it waits on the user, not a poll", () => {
    strictEqual(
      triggerStatusPollInterval(["r1"], [item("r1", "paused_disconnected")]),
      false,
    );
    strictEqual(
      triggerStatusPollInterval(["r1"], [item("r1", "paused_revoked")]),
      false,
    );
  });
});

describe("triggerActivationKind", () => {
  it("maps each trigger status to its activation state", () => {
    for (const [status, expected] of [
      [undefined, "checking"],
      ["pending", "activating"],
      ["active", "active"],
      ["paused_disconnected", "alert"],
      ["paused_revoked", "alert"],
      ["error", "alert"],
    ] as const) {
      const trigger = status === undefined ? undefined : item("r1", status);
      strictEqual(triggerActivationKind(trigger), expected, String(status));
    }
  });
});

describe("webhookActivationState", () => {
  it("maps each trigger status to its activation state", () => {
    for (const [status, expected] of [
      [undefined, "checking"],
      ["pending", "needs_key"],
      ["active", "active"],
      ["error", "alert"],
      ["paused_disconnected", "alert"],
    ] as const) {
      const trigger = status === undefined ? undefined : item("r1", status);
      strictEqual(webhookActivationState(trigger), expected, String(status));
    }
  });
});
