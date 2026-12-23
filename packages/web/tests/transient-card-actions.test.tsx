import "../../../app/tests/support/dom-env";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import {
  NetworkUnreachableCard,
  ProviderInternalCard,
} from "../../../app/src/components/shell/provider-error-cards/transient";

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("../../../app/src/lib/tauri", () => ({
  tauriSystem: { openUrl: vi.fn() },
}));

vi.mock("../../../app/src/components/cards/report-bug-button", () => ({
  ReportBugButton: () => null,
}));

for (const kind of ["network_unreachable", "provider_internal"] as const) {
  test.each([
    { provider: "openai-compatible", retry: false, actions: 0 },
    { provider: "openai-compatible", retry: true, actions: 1 },
    { provider: "anthropic", retry: false, actions: 1 },
    { provider: "anthropic", retry: true, actions: 2 },
  ])(
    `${kind} renders only available actions: %j`,
    async ({ provider, retry, actions }) => {
      const host = document.createElement("div");
      const root = createRoot(host);
      const onRetry = retry ? () => {} : undefined;
      try {
        await act(async () =>
          root.render(
            kind === "network_unreachable" ? (
              <NetworkUnreachableCard
                error={{ kind, provider, message: "network unavailable" }}
                onRetry={onRetry}
              />
            ) : (
              <ProviderInternalCard
                error={{
                  kind,
                  provider,
                  message: "provider unavailable",
                  http_status: 500,
                }}
                onRetry={onRetry}
              />
            ),
          ),
        );
        const card = host.firstElementChild?.firstElementChild;
        expect(card).not.toBeNull();
        // Media and copy are always present; only real actions get a third slot.
        expect(card?.children.length).toBe(actions === 0 ? 2 : 3);
        expect(host.querySelectorAll("button")).toHaveLength(actions);
      } finally {
        await act(async () => root.unmount());
      }
    },
  );
}
