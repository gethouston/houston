import { doesNotMatch, match } from "node:assert";
import { it } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ToolsAndCards } from "../src/chat-helpers.tsx";
import type { ChatProcessLabels } from "../src/chat-process-labels.ts";

Object.assign(globalThis, { React });
const processLabels: ChatProcessLabels = {
  processing: "Procesando...",
  defaultActive: "Trabajando",
  defaultDone: "Paso completado",
};
it("process fields localize processing and unknown tools without tool-map entries", () => {
  const html = renderToStaticMarkup(
    React.createElement(ToolsAndCards, {
      tools: [
        {
          name: "mcp__external__unknown",
          result: { content: "ok", is_error: false },
        },
      ],
      isStreaming: true,
      processLabels,
    }),
  );
  match(html, /Procesando\.\.\./);
  match(html, /Paso completado/);
  doesNotMatch(html, /Processing|Step completed/);
});
it("standalone consumers retain English process defaults", () => {
  const html = renderToStaticMarkup(
    React.createElement(ToolsAndCards, {
      tools: [{ name: "unknown", result: { content: "ok", is_error: false } }],
      isStreaming: true,
    }),
  );
  match(html, /Processing\.\.\./);
  match(html, /Step completed/);
});
