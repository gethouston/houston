import { match, strictEqual } from "node:assert";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { createInstance } from "i18next";
import { getToolActionLabel } from "../../ui/chat/src/tool-labels.ts";
import { providerRowDescription } from "../src/components/provider-browser/provider-row-copy.ts";
import aiHubEn from "../src/locales/en/ai-hub.json" with { type: "json" };
import chatEn from "../src/locales/en/chat.json" with { type: "json" };
import aiHubEs from "../src/locales/es/ai-hub.json" with { type: "json" };
import chatEs from "../src/locales/es/chat.json" with { type: "json" };
import aiHubPt from "../src/locales/pt/ai-hub.json" with { type: "json" };
import chatPt from "../src/locales/pt/chat.json" with { type: "json" };

const resources = {
  en: { aiHub: aiHubEn, chat: chatEn },
  es: { aiHub: aiHubEs, chat: chatEs },
  pt: { aiHub: aiHubPt, chat: chatPt },
};

for (const [locale, expected] of [
  [
    "es",
    [
      "Tu suscripción de Claude",
      "Pago por uso",
      "Nivel gratuito en tu cuenta de Google",
      "Leyendo archivo",
      "Archivo editado",
      "Navegando por la web",
      "Trabajando",
    ],
  ],
  [
    "pt",
    [
      "Sua assinatura do Claude",
      "Pague pelo uso",
      "Plano gratuito na sua conta do Google",
      "Lendo arquivo",
      "Arquivo editado",
      "Navegando na web",
      "Trabalhando",
    ],
  ],
] as const) {
  it(`${locale} provider subtitles and tool verbs use the person's locale`, async () => {
    const i18n = createInstance();
    await i18n.init({ lng: locale, resources });
    const t = i18n.getFixedT(locale, "aiHub");
    strictEqual(providerRowDescription(t, "anthropic"), expected[0]);
    strictEqual(providerRowDescription(t, "fireworks"), expected[1]);
    strictEqual(providerRowDescription(t, "google"), expected[2]);
    for (const id of Object.keys(aiHubEn.providerRows)) {
      const translated = providerRowDescription(t, id);
      strictEqual(translated.length > 0, true, `${id} has no localized row`);
      strictEqual(
        translated ===
          providerRowDescription(i18n.getFixedT("en", "aiHub"), id),
        false,
        `${id} is English`,
      );
    }
    const chat = i18n.getFixedT(locale, "chat");
    const labels = Object.fromEntries(
      Object.entries(chat("process.tools", { returnObjects: true })).flatMap(
        ([name, verbs]) => [
          [name, verbs.active],
          [`${name}.done`, verbs.done],
        ],
      ),
    );
    strictEqual(getToolActionLabel("Read", false, labels), expected[3]);
    strictEqual(getToolActionLabel("edit", true, labels), expected[4]);
    strictEqual(
      getToolActionLabel("mcp__host__browser", false, labels),
      expected[5],
    );
    strictEqual(
      getToolActionLabel("unknown_internal_id", false, labels),
      expected[6],
    );
    strictEqual(
      chat("process.repeated", { count: 1, label: expected[3] }),
      expected[3],
    );
    strictEqual(
      chat("process.repeated", { count: 2, label: expected[3] }),
      `${expected[3]} x2`,
    );
  });
}

it("the provider-switch dialog passes the localized close label to the shared frame", () => {
  match(
    readFileSync(
      new URL("../src/components/provider-switch-dialog.tsx", import.meta.url),
      "utf8",
    ),
    /closeLabel=\{t\("common:actions.close"\)\}/,
  );
});
