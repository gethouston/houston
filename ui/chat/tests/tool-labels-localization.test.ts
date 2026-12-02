import { strictEqual } from "node:assert";
import { it } from "node:test";
import { getToolActionLabel } from "../src/tool-labels.ts";

const labels = {
  read: "Leyendo archivo",
  "read.done": "Archivo leído",
  default: "Trabajando",
  "default.done": "Paso completado",
};
it("localizes both tool dialects and completed steps", () => {
  strictEqual(getToolActionLabel("Read", false, labels), "Leyendo archivo");
  strictEqual(
    getToolActionLabel("mcp__host__read", true, labels),
    "Archivo leído",
  );
});
it("uses localized copy for unknown tools instead of exposing their ids", () => {
  strictEqual(
    getToolActionLabel("unknown_internal_tool", false, labels),
    "Trabajando",
  );
  strictEqual(
    getToolActionLabel("unknown_internal_tool", true, labels),
    "Paso completado",
  );
});
