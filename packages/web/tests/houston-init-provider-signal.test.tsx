import "../../../app/tests/support/dom-env";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useHoustonInit } from "../../../app/src/hooks/use-houston-init";

const fixture = vi.hoisted(() => ({
  statuses: {} as Record<
    string,
    {
      provider: string;
      cli_installed: boolean;
      auth_state: "authenticated" | "unauthenticated" | "unknown";
    }
  >,
  isLoading: false,
  isError: false,
  track: vi.fn(),
  available: vi.fn(),
  load: vi.fn(async () => {}),
  settle: vi.fn(),
}));
vi.mock("../../../app/src/hooks/use-provider-statuses", () => ({
  useProviderStatuses: () => fixture,
}));
vi.mock("../../../app/src/lib/analytics", () => ({
  analytics: { track: fixture.track },
}));
vi.mock("../../../app/src/lib/boot-preference", () => ({
  readBootPreference: async () => null,
}));
vi.mock("../../../app/src/lib/tauri", () => ({
  tauriProvider: { getDefault: async () => "" },
}));
vi.mock("../../../app/src/stores/agent-catalog", () => ({
  useAgentCatalogStore: (
    select: (s: { loadConfigs: typeof fixture.load }) => unknown,
  ) => select({ loadConfigs: fixture.load }),
}));
vi.mock("../../../app/src/stores/workspaces", () => ({
  useWorkspaceStore: Object.assign(
    (select: (s: { loadWorkspaces: typeof fixture.load }) => unknown) =>
      select({ loadWorkspaces: fixture.load }),
    { getState: () => ({ current: null }) },
  ),
}));
vi.mock("../../../app/src/stores/agents", () => ({
  useAgentStore: Object.assign(
    (
      select: (s: {
        loadAgents: typeof fixture.load;
        settleEmpty: typeof fixture.settle;
        setCurrent: typeof fixture.settle;
      }) => unknown,
    ) =>
      select({
        loadAgents: fixture.load,
        settleEmpty: fixture.settle,
        setCurrent: fixture.settle,
      }),
    { getState: () => ({ agents: [] }) },
  ),
}));
vi.mock("../../../app/src/stores/ui", () => ({
  useUIStore: (
    select: (s: { setClaudeAvailable: typeof fixture.available }) => unknown,
  ) => select({ setClaudeAvailable: fixture.available }),
}));

function Init() {
  useHoustonInit();
  return null;
}
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.clearAllMocks();
  fixture.statuses = {};
  fixture.isLoading = false;
  fixture.isError = false;
  root = createRoot(document.createElement("div"));
});
afterEach(async () => {
  await act(async () => root.unmount());
});

test("an unset last pick with a connected provider is not an activation drop-off", async () => {
  fixture.statuses = {
    anthropic: {
      provider: "anthropic",
      cli_installed: true,
      auth_state: "authenticated",
    },
  };
  await act(async () => root.render(<Init />));
  expect(fixture.track).not.toHaveBeenCalled();
  expect(fixture.available).toHaveBeenLastCalledWith(true);
});

test("only a confirmed empty connection set emits provider_not_configured, once", async () => {
  fixture.statuses = {
    anthropic: {
      provider: "anthropic",
      cli_installed: true,
      auth_state: "unauthenticated",
    },
  };
  await act(async () => root.render(<Init />));
  fixture.statuses = { ...fixture.statuses };
  await act(async () => root.render(<Init />));
  expect(fixture.track).toHaveBeenCalledExactlyOnceWith(
    "provider_not_configured",
  );
  expect(fixture.available).toHaveBeenLastCalledWith(false);
});

test.each(["loading", "failed", "unknown"])(
  "a %s scan is no evidence of an activation drop-off",
  async (state) => {
    fixture.isLoading = state === "loading";
    fixture.isError = state === "failed";
    if (state === "unknown")
      fixture.statuses = {
        anthropic: {
          provider: "anthropic",
          cli_installed: true,
          auth_state: "unknown",
        },
      };
    await act(async () => root.render(<Init />));
    expect(fixture.track).not.toHaveBeenCalled();
  },
);

test("an unknown scan can later confirm a disconnected account", async () => {
  fixture.statuses = {
    anthropic: {
      provider: "anthropic",
      cli_installed: true,
      auth_state: "unknown",
    },
  };
  await act(async () => root.render(<Init />));
  expect(fixture.track).not.toHaveBeenCalled();
  fixture.statuses = {
    anthropic: {
      provider: "anthropic",
      cli_installed: true,
      auth_state: "unauthenticated",
    },
  };
  await act(async () => root.render(<Init />));
  expect(fixture.track).toHaveBeenCalledExactlyOnceWith(
    "provider_not_configured",
  );
});

test("an empty scan while deployment capabilities load has no connection evidence", async () => {
  await act(async () => root.render(<Init />));
  expect(fixture.track).not.toHaveBeenCalled();
  expect(fixture.available).not.toHaveBeenCalled();
});
