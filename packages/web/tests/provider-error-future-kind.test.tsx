import "../../../app/tests/support/dom-env";
import type { ProviderError } from "@houston-ai/chat";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { ProviderErrorCard } from "../../../app/src/components/shell/provider-error-card";

vi.mock("../../../app/src/components/shell/provider-error-cards/auth", () => ({
  UnauthenticatedCard: () => null,
}));
vi.mock(
  "../../../app/src/components/shell/provider-error-cards/limits",
  () => ({ RateLimitedCard: () => null, UsageLimitPausedCard: () => null }),
);
vi.mock(
  "../../../app/src/components/shell/provider-error-cards/plan-limit",
  () => ({ PlanMessageLimitCard: () => null }),
);
vi.mock("../../../app/src/components/shell/provider-error-cards/quota", () => ({
  ContextOverflowCard: () => null,
  ModelUnavailableCard: () => null,
  QuotaExhaustedCard: () => null,
}));
vi.mock(
  "../../../app/src/components/shell/provider-error-cards/transient",
  () => ({
    MalformedResponseCard: () => null,
    NetworkUnreachableCard: () => null,
    ProviderInternalCard: () => null,
  }),
);
vi.mock(
  "../../../app/src/components/shell/provider-error-cards/usage-credits",
  () => ({ UsageCreditsRequiredCard: () => null }),
);
vi.mock(
  "../../../app/src/components/shell/provider-error-cards/terminal",
  () => ({
    SpawnFailedCard: () => null,
    SessionResumeMissingCard: () => null,
    UnknownErrorCard: ({
      error,
    }: {
      error: Extract<ProviderError, { kind: "unknown" }>;
    }) => (
      <p>
        Unknown provider error: {error.provider}: {error.raw_excerpt}
      </p>
    ),
  }),
);

test("a future provider kind falls back to the unknown card with its reason", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const future = {
    kind: "future_requirement",
    provider: "anthropic",
    message: "This model needs a plan change.",
  } as unknown as ProviderError;
  const queryClient = new QueryClient();
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <ProviderErrorCard error={future} />
        </QueryClientProvider>,
      ),
    );
    expect(host.textContent).toBe(
      "Unknown provider error: anthropic: This model needs a plan change.",
    );
  } finally {
    await act(async () => root.unmount());
    queryClient.clear();
  }
});
