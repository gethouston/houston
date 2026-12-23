import type { SDKAssistantMessageError } from "@anthropic-ai/claude-agent-sdk";
import type { ProviderError } from "@houston/runtime-client";
import { authCause } from "./auth-cause";
import {
  type ClaudeRateLimitContext,
  classifyClaudeRateLimit,
} from "./usage-limit";

const PROVIDER = "anthropic";

/** The enum-determined mappings; null falls through to the text classifier. */
export function mapSdkEnum(
  error: SDKAssistantMessageError,
  message: string,
  model: string | null,
  status: number | null,
  ctx: ClaudeRateLimitContext,
): ProviderError | null {
  switch (error) {
    case "authentication_failed":
      return {
        kind: "unauthenticated",
        provider: PROVIDER,
        cause: authCause(message.toLowerCase()),
        message,
      };
    case "oauth_org_not_allowed":
      // Deliberately NOT the shared authentication_failed handling: this is
      // Anthropic's org/policy enforcement (subscription access blocked for
      // this environment), not a credential-lifecycle failure. Reconnecting
      // cannot heal it — Anthropic's own remedy text says use an API key —
      // so the text-derived cause (whose loose "log in again" phrasings read
      // as token_revoked) would file it under the wrong family and render a
      // reconnect CTA that can only fail (PRODUCT-1393).
      return {
        kind: "unauthenticated",
        provider: PROVIDER,
        cause: "org_policy_blocked",
        message,
      };
    case "billing_error":
      return {
        kind: "quota_exhausted",
        provider: PROVIDER,
        model,
        scope: "unknown",
        resets_at: null,
        message,
      };
    case "rate_limit":
      // A subscription usage window and a 429 share this enum; the event
      // beside it and the CLI's own sentence tell them apart (usage-limit.ts).
      return classifyClaudeRateLimit(message, model, ctx);
    case "overloaded":
    case "server_error":
      return {
        kind: "provider_internal",
        provider: PROVIDER,
        http_status: status,
        message,
      };
    case "model_not_found":
      // `model_unavailable` needs a concrete model to name; without one it can't
      // render the "switch model" card, so fall through to the text classifier.
      if (model)
        return {
          kind: "model_unavailable",
          provider: PROVIDER,
          model,
          reason: "unknown",
          suggested_fallback: null,
          message,
        };
      return null;
    default:
      return null;
  }
}
