/**
 * Tool-name → human label resolution. Pure (no React imports) so the exact
 * same verb that a `ToolBlock` row shows ("Reading file", "Running command")
 * can also drive the process-block header, and so it can be unit-tested under
 * `node:test` without a DOM.
 *
 * English defaults serve standalone consumers; the app supplies localized verbs.
 */

// Two dialects share these maps: the Claude tool names (PascalCase) and the
// pi coding-agent tool names (lowercase: bash/read/write/edit/grep/find/ls).
// Both run through the same engine, so both must resolve to the same verbs —
// an unmapped name leaks a raw "bash" row into the mission log (HOU-717).
const ACTIVE_LABELS: Record<string, string> = {
  save_learning: "Saving what was learned",
  read_agent: "Reviewing an employee",
  list_agents: "Checking your team",
  request_provider_connection: "Asking to connect an AI provider",
  request_hands_on: "Asking you to finish a step",
  houston_fallback: "Finding another way",
  houston_recall: "Recalling context",
  houston_describe: "Checking action details",
  houston_capabilities: "Checking available actions",
  houston_call: "Updating Houston",
  custom_integration_remove: "Removing a custom app",
  browser: "Browsing the web",
  Read: "Reading file",
  Write: "Writing file",
  Edit: "Editing file",
  Bash: "Running command",
  Glob: "Searching files",
  Grep: "Searching code",
  WebSearch: "Searching the web",
  WebFetch: "Fetching page",
  ToolSearch: "Looking up tools",
  Agent: "Delegating task",
  read: "Reading file",
  write: "Writing file",
  edit: "Editing file",
  bash: "Running command",
  find: "Searching files",
  grep: "Searching code",
  ls: "Listing files",
  // Houston product tools (MCP-prefixed on the wire, resolved by short name).
  // Plain human verbs so the mission-log ROW never leaks a raw underscored
  // name; the process-block HEADER upgrades an execute to a branded
  // "Gmail · Sending email" line when the app resolves it.
  integration_execute: "Using an app",
  integration_search: "Looking through your apps",
  ask_user: "Checking with you",
  request_connection: "Asking to connect an app",
  request_credential: "Asking for access",
  suggest_reusable: "Offering to save this",
  suggest_actions: "Suggesting next steps",
  save_routine: "Saving a routine",
  run_code: "Running code",
  custom_integration_detect: "Inspecting a custom app",
  custom_integration_add: "Adding a custom app",
  plan_ready: "Sharing the plan",
  start_mission: "Starting a mission",
  list_missions: "Checking the board",
  read_mission: "Reviewing a mission",
  update_mission_status: "Updating the board",
};

const DONE_LABELS: Record<string, string> = {
  save_learning: "Saved what was learned",
  read_agent: "Reviewed an employee",
  list_agents: "Checked your team",
  request_provider_connection: "Asked to connect an AI provider",
  request_hands_on: "Asked you to finish a step",
  houston_fallback: "Found another way",
  houston_recall: "Recalled context",
  houston_describe: "Checked action details",
  houston_capabilities: "Checked available actions",
  houston_call: "Updated Houston",
  custom_integration_remove: "Removed a custom app",
  browser: "Browsed the web",
  Read: "Read file",
  Write: "Wrote file",
  Edit: "Edited file",
  Bash: "Ran command",
  Glob: "Searched files",
  Grep: "Searched code",
  WebSearch: "Searched the web",
  WebFetch: "Fetched page",
  ToolSearch: "Looked up tools",
  Agent: "Delegated task",
  read: "Read file",
  write: "Wrote file",
  edit: "Edited file",
  bash: "Ran command",
  find: "Searched files",
  grep: "Searched code",
  ls: "Listed files",
  integration_execute: "Used an app",
  integration_search: "Looked through your apps",
  ask_user: "Checked with you",
  request_connection: "Asked to connect an app",
  request_credential: "Asked for access",
  suggest_reusable: "Offered to save this",
  suggest_actions: "Suggested next steps",
  save_routine: "Saved a routine",
  run_code: "Ran code",
  custom_integration_detect: "Inspected a custom app",
  custom_integration_add: "Added a custom app",
  plan_ready: "Shared the plan",
  start_mission: "Started a mission",
  list_missions: "Checked the board",
  read_mission: "Reviewed a mission",
  update_mission_status: "Updated the board",
};

/** The bare tool name with any MCP `server__tool` prefix stripped. */
export function toolShortName(name: string): string {
  return name.includes("__") ? (name.split("__").at(-1) ?? name) : name;
}

/**
 * The clean-finish OFFER tools: they record the follow-up bubbles and the
 * save-as-reusable card that render above the composer, and do no work the
 * mission log needs to account for. A process block made of nothing else is
 * bookkeeping, not a task log (see `getChatDisplayItems`).
 */
const OFFER_TOOLS = new Set(["suggest_actions", "suggest_reusable"]);

/** Whether a tool call (plain or MCP-prefixed name) is a clean-finish offer. */
export function isOfferTool(name: string): boolean {
  return OFFER_TOOLS.has(toolShortName(name));
}

/**
 * Human label for a tool call. `done` picks past vs. present tense; `custom`
 * overrides by short name, with `.done` keys for completed steps. Unknown tools
 * use the generic localized default instead of exposing an internal id.
 */
export function getToolActionLabel(
  name: string,
  done: boolean,
  custom?: Record<string, string>,
  fallback?: string,
): string {
  const short = toolShortName(name);
  const localized =
    custom?.[`${short.toLowerCase()}${done ? ".done" : ""}`] ?? custom?.[short];
  if (localized) return localized;
  const map = done ? DONE_LABELS : ACTIVE_LABELS;
  return map[short] ?? fallback ?? (done ? "Step completed" : "Working");
}
