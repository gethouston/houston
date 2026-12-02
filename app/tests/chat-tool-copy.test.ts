import { ok, strictEqual } from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import { it } from "node:test";
import { createInstance } from "i18next";
import { getToolActionLabel } from "../../ui/chat/src/tool-labels.ts";
import en from "../src/locales/en/chat.json" with { type: "json" };
import es from "../src/locales/es/chat.json" with { type: "json" };
import pt from "../src/locales/pt/chat.json" with { type: "json" };

const root = new URL(
  "../../packages/runtime/src/session/tools/",
  import.meta.url,
);
const names = new Set(["houston_fallback"]);
for (const file of readdirSync(root, { recursive: true })) {
  if (
    typeof file !== "string" ||
    !file.endsWith(".ts") ||
    file.endsWith(".test.ts")
  )
    continue;
  const source = readFileSync(new URL(file, root), "utf8");
  for (const match of source.matchAll(
    /(?:\bname:\s*|\b\w+_TOOL_NAME\s*=\s*)"([a-z_]+)"/g,
  ))
    names.add(match[1]);
}
for (const [lang, chat] of Object.entries({ en, es, pt })) {
  it(`${lang} names every registered product tool in active and completed steps`, async () => {
    const i18n = createInstance();
    await i18n.init({ lng: lang, resources: { [lang]: { chat } } });
    const tools: Record<string, { active: string; done: string }> =
      chat.process.tools;
    const labels = Object.fromEntries(
      Object.entries(tools).flatMap(([name, label]) => [
        [name, label.active],
        [`${name}.done`, label.done],
      ]),
    );
    for (const name of names) {
      ok(tools[name]?.active.trim(), `${lang}: missing active ${name}`);
      ok(tools[name]?.done.trim(), `${lang}: missing done ${name}`);
      strictEqual(
        getToolActionLabel(name, false, labels, chat.process.defaultActive),
        tools[name].active,
      );
      strictEqual(
        getToolActionLabel(
          `mcp__houston__${name}`,
          true,
          labels,
          chat.process.defaultDone,
        ),
        tools[name].done,
      );
    }
    strictEqual(labels.processing, undefined);
    strictEqual(labels.default, undefined);
    strictEqual(labels["default.done"], undefined);
    const skipped = i18n.getFixedT(lang, "chat")(
      "interaction.skippedQuestionsLine",
      { questions: "Question A; Question B" },
    );
    ok(skipped.includes("Question A; Question B"));
    ok(!skipped.includes("{{"));
  });
}
