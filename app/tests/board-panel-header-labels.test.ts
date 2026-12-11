import { ok } from "node:assert";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// AIBoard's detail-panel header reads "Last message: <time>" from
// `cardLabels.lastMessage` and dates it with `formatTime`; ui/board only has
// the English label and an English date. Every mount that shows that header
// passes both, directly or through a chat wiring hook's `chatProps` (HOU-241:
// the routine chat header stayed English).
const SRC = fileURLToPath(new URL("../src/", import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return name.endsWith(".tsx") ? [full] : [];
  });
}

describe("board panel header labels", () => {
  it("each AIBoard mount with a panel header localizes its last-message line", () => {
    for (const file of sources(SRC)) {
      const src = readFileSync(file, "utf8");
      // A JSX mount, not a `<AIBoard>` mention in a comment.
      if (!/<AIBoard\s/.test(src)) continue;
      // No header, so no last-message line to localize (the assistant chat).
      if (/\bhidePanelHeader\b/.test(src)) continue;
      // Gets both through a wiring hook's chatProps, checked below.
      if (/\{\.\.\.(\w+\.)?chatProps\}/.test(src)) continue;
      ok(/cardLabels=\{cardLabels\}/.test(src), `${file}: no cardLabels`);
      ok(
        /formatTime=\{(?!undefined\})\w+\}/.test(src),
        `${file}: no formatTime`,
      );
    }
  });

  it("each AIBoard chat wiring hook passes cardLabels and formatTime", () => {
    for (const hook of [
      "components/board/use-board-chat-wiring.tsx",
      "components/board/use-archived-chat-props.tsx",
    ]) {
      const src = readFileSync(path.join(SRC, hook), "utf8");
      ok(/\bcardLabels(,|: \{)/.test(src), `${hook}: no cardLabels`);
      ok(/\bformatTime,/.test(src), `${hook}: no formatTime`);
      ok(/= useMessageTime\(\)/.test(src), `${hook}: formatTime unset`);
    }
  });
});
