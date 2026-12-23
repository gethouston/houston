/**
 * What the "From a friend" install DECIDES, kept apart from the engine
 * round-trip that carries it out (`import-install.ts`) so the decisions are
 * testable without a transport.
 */

import type { PortableInstallRequest } from "@houston/engine-adapter";

export interface InstallImportedAgentArgs {
  packageId: string;
  workspaceName: string;
  agentName: string;
  agentColor: string;
  include: {
    skillSlugs: string[];
    routineIds: string[];
    learningIds: string[];
  };
}

/**
 * The CLAUDE.md (instructions) always rides along — it is the agent's identity,
 * so there is no toggle for it anywhere in the flow.
 */
export function importInstallRequest({
  packageId,
  workspaceName,
  agentName,
  agentColor,
  include,
}: InstallImportedAgentArgs): PortableInstallRequest {
  return {
    packageId,
    workspaceName,
    agentName,
    agentColor,
    selection: {
      includeClaudeMd: true,
      includeSkillSlugs: include.skillSlugs,
      includeRoutineIds: include.routineIds,
      includeLearningIds: include.learningIds,
    },
  };
}
