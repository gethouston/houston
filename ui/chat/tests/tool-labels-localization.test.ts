import { strictEqual } from "node:assert";
import { it } from "node:test";
import { getToolActionLabel } from "../src/tool-labels.ts";

const labels = {
  read: "Leyendo archivo",
  "read.done": "Archivo leído",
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
    getToolActionLabel("unknown_internal_tool", false, labels, "Trabajando"),
    "Trabajando",
  );
  strictEqual(
    getToolActionLabel(
      "unknown_internal_tool",
      true,
      labels,
      "Paso completado",
    ),
    "Paso completado",
  );
});

it("a known English verb wins over the generic localized fallback", () => {
  strictEqual(
    getToolActionLabel("houston_call", false, {}, "Trabajando"),
    "Updating Houston",
  );
  strictEqual(
    getToolActionLabel("houston_call", true, {}, "Paso completado"),
    "Updated Houston",
  );
});
it("standalone unknown tools use English defaults", () => {
  strictEqual(getToolActionLabel("mcp__external__mystery", false), "Working");
  strictEqual(
    getToolActionLabel("mcp__external__mystery", true),
    "Step completed",
  );
});
