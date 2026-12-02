import { notEqual, ok, strictEqual } from "node:assert";
import { describe, it } from "node:test";
import { createInstance } from "i18next";
import { providerRowDescription } from "../src/components/provider-browser/provider-row-copy.ts";
import {
  DROP_PI_PROVIDERS,
  PROVIDER_ID_RENAME,
  PROVIDER_OVERRIDES,
} from "../src/lib/provider-overrides.ts";
import en from "../src/locales/en/ai-hub.json" with { type: "json" };
import es from "../src/locales/es/ai-hub.json" with { type: "json" };
import pt from "../src/locales/pt/ai-hub.json" with { type: "json" };

// The host's installed registry catches arrivals that have no Houston override yet.
const { getProviders } = (await import(
  new URL(
    "../../packages/host/node_modules/@earendil-works/pi-ai/dist/compat.js",
    import.meta.url,
  ).href
)) as { getProviders(): string[] };
const ids = new Set([
  ...Object.keys(PROVIDER_OVERRIDES),
  ...getProviders()
    .filter((id) => !DROP_PI_PROVIDERS.has(id))
    .map((id) => PROVIDER_ID_RENAME[id] ?? id),
  "qwen",
  "openai-compatible",
  "deepseek-cn",
  "minimax-cn",
  "moonshotai-cn",
]);

for (const [lang, aiHub] of Object.entries({ en, es, pt })) {
  describe(`${lang} provider rows`, () => {
    it("authors a subtitle for every override and provider the catalog can show", async () => {
      const i18n = createInstance();
      await i18n.init({ lng: lang, resources: { [lang]: { aiHub } } });
      const authored: Record<string, string> = aiHub.providerRows;
      for (const id of ids) {
        ok(authored[id]?.trim(), `${lang}: missing providerRows.${id}`);
        strictEqual(
          providerRowDescription(i18n.getFixedT(lang, "aiHub"), id),
          authored[id],
        );
      }
      strictEqual(
        providerRowDescription(
          i18n.getFixedT(lang, "aiHub"),
          "future-provider",
        ),
        "",
      );
    });
    it("keeps regional copy distinct and preserves the M Plan name", () => {
      for (const id of ["deepseek", "minimax", "moonshotai"] as const) {
        const regional: Record<string, string> = aiHub.providerRows;
        notEqual(regional[`${id}-cn`], regional[id]);
      }
      ok(aiHub.providerRows.minimax.includes("M Plan"));
      ok(!aiHub.providerRows.minimax.includes("Coding Plan"));
    });
  });
}
