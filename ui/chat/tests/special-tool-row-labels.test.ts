import { doesNotMatch, match } from "node:assert";
import { it } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ToolsAndCards } from "../src/chat-helpers.tsx";

Object.assign(globalThis, { React });

// A finished file-write step renders through the app's renderToolResult (file
// card beside the row). The row it receives must carry the chat's localized
// verbs, or the step reads "Wrote file" in a Spanish log (HOU-241).
it("special tool results receive a row labeled with the chat's tool labels", () => {
  const html = renderToStaticMarkup(
    React.createElement(ToolsAndCards, {
      tools: [
        {
          name: "write",
          input: { path: "notas-qa.md" },
          result: { content: "ok", is_error: false },
        },
      ],
      isStreaming: false,
      toolLabels: {
        write: "Escribiendo archivo",
        "write.done": "Archivo escrito",
      },
      isSpecialTool: (name) => name === "write",
      renderToolResult: (_tool, _index, row) =>
        React.createElement("div", { "data-special": "" }, row),
    }),
  );
  match(html, /data-special/);
  match(html, /Archivo escrito/);
  doesNotMatch(html, /Wrote file/);
});
