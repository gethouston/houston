import { match } from "node:assert";
import { it } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

Object.assign(globalThis, { React });

// The finished write/edit row comes from ToolsAndCards already labeled in the
// user's language; a bare ToolBlock here would read "Wrote file" in a Spanish
// chat (HOU-241). An error result renders no file card.
it("renderToolResult renders the labeled row it is handed", async (t) => {
  // FileCard and TurnFileSummary pull in svg assets node cannot load. The
  // test-scoped mocks restore when the test ends, and the query string gives
  // the hook its own module instance, so a shared test process keeps the real one.
  const stub = {
    namedExports: { FileCard: () => null, TurnFileSummary: () => null },
  };
  t.mock.module(
    new URL("../src/components/file-card.tsx", import.meta.url).href,
    stub,
  );
  t.mock.module(
    new URL("../src/components/turn-file-summary.tsx", import.meta.url).href,
    stub,
  );
  const { useFileToolRenderer } =
    await import("../src/hooks/use-file-tool-renderer.tsx?row-test");
  function Probe() {
    const { renderToolResult } = useFileToolRenderer("/agent", null);
    return renderToolResult(
      {
        name: "write",
        input: { path: "notas-qa.md" },
        result: { content: "failed", is_error: true },
      },
      0,
      React.createElement("span", null, "ROW"),
    );
  }
  match(renderToStaticMarkup(React.createElement(Probe)), /<span>ROW<\/span>/);
});
