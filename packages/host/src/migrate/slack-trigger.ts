import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { upgradeSlackTrigger } from "@houston/domain";
import { atomicTempPath } from "@houston/protocol";
import { agentRoots } from "./chat-history";

/** Only the replaced array entries are serialized; all other bytes survive. */
function rewrite(raw: string, entries: unknown[]): string {
  let depth = 0;
  let quoted = false;
  let escaped = false;
  let start = raw.indexOf("[") + 1;
  let index = 0;
  let next = "";
  let copied = 0;
  for (let pos = start; pos < raw.length; pos++) {
    const char = raw[pos];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === "{" || char === "[") depth++;
    else if (depth > 0 && (char === "}" || char === "]")) depth--;
    else if (depth === 0 && (char === "," || char === "]")) {
      const entry: unknown = entries[index++];
      if (typeof entry === "object" && entry !== null && "trigger" in entry) {
        const trigger = upgradeSlackTrigger(entry.trigger);
        if (trigger !== entry.trigger) {
          const text = raw.slice(start, pos);
          next +=
            raw.slice(copied, start) +
            text.replace(/\S[\s\S]*\S|\S/, () =>
              JSON.stringify({ ...entry, trigger }),
            );
          copied = pos;
        }
      }
      start = pos + 1;
      if (char === "]") break;
    }
  }
  return copied ? next + raw.slice(copied) : raw;
}

export function migrateAgentSlackTriggers(agentRoot: string): void {
  const path = join(agentRoot, ".houston", "routines", "routines.json");
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return;
  const next = rewrite(raw, parsed);
  if (next === raw) return;
  const tmp = atomicTempPath(join(dirname(path), `.${crypto.randomUUID()}`));
  writeFileSync(tmp, next, "utf8");
  renameSync(tmp, path);
}

export function migrateSlackTriggers(opts: {
  workspacesRoot: string;
  log: (message: string, error?: unknown) => void;
}): void {
  for (const root of agentRoots(opts.workspacesRoot)) {
    try {
      migrateAgentSlackTriggers(root);
    } catch (error) {
      opts.log(`[slack-trigger] ${root}: migration failed`, error);
    }
  }
}
