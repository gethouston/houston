import { useEffect, useRef } from "react";
import { analytics } from "../lib/analytics";
import { readBootPreference } from "../lib/boot-preference";
import {
  providerConnectionState,
  providerNotConfirmedDisconnected,
} from "../lib/provider-connection";
import { useAgentCatalogStore } from "../stores/agent-catalog";
import { useAgentStore } from "../stores/agents";
import { useUIStore } from "../stores/ui";
import { useWorkspaceStore } from "../stores/workspaces";
import { useProviderStatuses } from "./use-provider-statuses";

/**
 * App initialization hook. Called once in App.tsx.
 */
export function useHoustonInit() {
  const initRef = useRef(false);
  const providerSignalSent = useRef(false);
  const { statuses, isLoading, isError } = useProviderStatuses();
  const loadConfigs = useAgentCatalogStore((s) => s.loadConfigs);
  const loadWorkspaces = useWorkspaceStore((s) => s.loadWorkspaces);
  const loadAgents = useAgentStore((s) => s.loadAgents);
  const settleAgentsEmpty = useAgentStore((s) => s.settleEmpty);
  const setCurrent = useAgentStore((s) => s.setCurrent);
  const setClaudeAvailable = useUIStore((s) => s.setClaudeAvailable);

  useEffect(() => {
    // Capabilities can still be loading when an empty provider scan settles.
    if (isLoading || isError || Object.keys(statuses).length === 0) return;
    // A missing last pick says nothing about the person's connections. The
    // shared scan also defers while provider routing or the host is unsettled.
    const available = Object.values(statuses).some(
      providerNotConfirmedDisconnected,
    );
    setClaudeAvailable(available);
    if (
      providerSignalSent.current ||
      Object.values(statuses).some(
        (status) => providerConnectionState(status, false) === "checking",
      )
    )
      return;
    providerSignalSent.current = true;
    if (!available) analytics.track("provider_not_configured");
  }, [statuses, isLoading, isError, setClaudeAvailable]);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    async function init() {
      await loadConfigs();
      await loadWorkspaces();

      const currentWorkspace = useWorkspaceStore.getState().current;

      // Read BEFORE loadAgents: its auto-selection of agents[0] runs the
      // same side effects a user selection does, which OVERWRITE this
      // preference — reading it afterwards always restored agents[0]
      // (surfaced by HOU-693's relaunch-mid-warm-up flow, but generic).
      const lastAgentId = await readBootPreference("last_agent_id");

      if (currentWorkspace) {
        await loadAgents(currentWorkspace.id);
      } else {
        // No space resolved, so `loadAgents` never runs. Settle the store
        // instead of leaving `loaded` false forever: the boot splash and the
        // provider probe both gate on it, and a load that can never arrive is
        // an infinite spinner, not a wait. The failure itself is already
        // surfaced (the workspace call toasts + reports, and the store's
        // `loadError` drives the Settings retry).
        settleAgentsEmpty();
      }

      if (lastAgentId) {
        const agents = useAgentStore.getState().agents;
        const saved = agents.find((a) => a.id === lastAgentId);
        // Restoring the last agent makes it CURRENT for provider routing and
        // preferences. The desktop landing follows sidebar order separately.
        if (saved) setCurrent(saved);
      }
    }

    init();
  }, [loadConfigs, loadWorkspaces, loadAgents, settleAgentsEmpty, setCurrent]);
}
