import type {
  ProviderError,
  RoutineRunFailure,
  RoutineRunFailureCode,
} from "@houston/protocol";

/** Whose credential ran a failed turn. No acting identity = the creator's own. */
function isTeamCredential(err: ProviderError): boolean {
  return err.credential?.scope === "team";
}

/**
 * The typed failure for a turn's provider error, or undefined when the error
 * is not a wall a person has to clear: a rate limit, an outage, a network
 * blip, an overflowing conversation. Those leave the run's story in its
 * summary and never count toward a pause. A plan usage window that resets by
 * itself is typed too (`usage_limit`), not for the pause streak (it skips it)
 * but for the snooze that stops firing until the reset (routine-snooze.ts).
 */
export function routineRunFailure(
  err: ProviderError,
): RoutineRunFailure | undefined {
  if (err.kind === "usage_credits_required")
    return { code: "usage_credits_required", provider: err.provider };
  if (err.kind === "usage_limit_paused")
    return {
      code: "usage_limit",
      provider: err.provider,
      model: err.model,
      resets_at: err.resets_at,
    };
  if (err.kind === "quota_exhausted")
    return { code: "out_of_credits", provider: err.provider };
  if (err.kind === "model_unavailable")
    return { code: "model_unavailable", provider: err.provider };
  if (err.kind === "unknown")
    return { code: "provider_error", provider: err.provider };
  if (err.kind !== "unauthenticated") return undefined;
  const team = isTeamCredential(err);
  const code: RoutineRunFailureCode =
    err.cause === "no_credentials"
      ? team
        ? "team_not_connected"
        : "creator_not_connected"
      : team
        ? "team_needs_reconnect"
        : "creator_needs_reconnect";
  return { code, provider: err.provider };
}

/**
 * The typed failure for a routine fire that never reached a provider because
 * nothing usable was connected for the identity it runs as. It blames the
 * provider the turn would have run on: the routine's pin, else the agent's
 * saved provider (logged out, or its login expired). Only a routine that names
 * no model on an agent with nothing saved has no provider to name, and
 * choosing a model is the fix (PRODUCT-1982). All count toward the same
 * auto-pause streak, so the routine stops firing into nothing.
 */
export function unconnectedRoutineFailure(
  provider: string | null | undefined,
): Exclude<RoutineRunFailure, { code: "provider_error" | "usage_limit" }> {
  return provider
    ? { code: "creator_not_connected", provider }
    : { code: "no_model" };
}
