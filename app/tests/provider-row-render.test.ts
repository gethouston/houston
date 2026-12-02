import { doesNotMatch, match } from "node:assert";
import { after, before, describe, it } from "node:test";
import { createInstance } from "i18next";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { ProvidersPane } from "../src/components/ai-hub/providers-pane.tsx";
import { ProviderRow } from "../src/components/provider-browser/provider-row.tsx";
import type { ProviderConnections } from "../src/hooks/provider-connections/types.ts";
import type {
  CatalogModel,
  HubCatalog,
} from "../src/lib/ai-hub/catalog-types.ts";
import type { ProviderInfo } from "../src/lib/providers.ts";
import aiHub from "../src/locales/es/ai-hub.json" with { type: "json" };
import { snapshotGlobals } from "./support/restore-globals.ts";

const { createElement } = React;

const provider: ProviderInfo = {
  id: "unknown-provider",
  name: "Future Lab",
  subtitle: "",
  installUrl: "",
  cost: "",
  models: [],
  defaultModel: "",
  auth: "apiKey",
};
const connections: ProviderConnections = {
  ready: true,
  probed: true,
  statuses: {},
  busy: {},
  connectionState: () => "disconnected",
  refresh: async () => {},
  connect: () => {},
  cancel: async () => {},
  signOut: () => {},
  dialogProps: {
    confirmSignOutFor: null,
    onConfirmSignOutOpenChange: () => {},
    onConfirmSignOut: () => {},
    loginDialog: null,
    onCloseLoginDialog: () => {},
    apiKeyDialog: null,
    onCloseApiKeyDialog: () => {},
    customEndpointDialog: null,
    onCloseCustomEndpointDialog: () => {},
    copilotDialog: null,
  },
};
const models: CatalogModel[] = Array.from({ length: 18 }, (_, index) => ({
  key: `model-${index}`,
  name: `Model ${index}`,
  lab: "other",
  reasoning: false,
  toolCall: true,
  imageGen: false,
  inputModalities: ["text"],
  offers: [],
}));
const catalog: HubCatalog = {
  models,
  byKey: new Map(models.map((model) => [model.key, model])),
  byProvider: new Map([[provider.id, models]]),
  modelCount: 18,
  offerCount: 18,
};

describe("provider browse rows", () => {
  let restoreGlobals: () => void;
  before(() => {
    restoreGlobals = snapshotGlobals(["React"]);
    Object.assign(globalThis, { React });
  });
  after(() => restoreGlobals());
  it("both provider browse layouts show model counts without a trailing separator", async () => {
    const i18n = createInstance();
    await i18n.init({ lng: "es", resources: { es: { aiHub } } });
    const views = [
      createElement(ProvidersPane, {
        providers: [provider],
        connections,
        catalog,
        onOpen: () => {},
      }),
      createElement(ProviderRow, {
        provider,
        modelCount: 18,
        description: "",
        connection: "disconnected",
        connecting: false,
        signingOut: false,
        onConnect: () => {},
        onCancel: () => {},
        onSignOut: () => {},
      }),
    ];
    for (const view of views) {
      const html = renderToStaticMarkup(
        createElement(I18nextProvider, { i18n }, view),
      );
      match(html, /18 modelos/);
      doesNotMatch(html, / · /);
    }
  });
});
