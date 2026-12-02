import { ok, strictEqual } from "node:assert";
import { describe, it } from "node:test";
import {
  API_KEY_ENDPOINT_PROVIDERS,
  DROP_PI_PROVIDERS,
  FEATURED_PROVIDER_IDS,
  PROVIDER_OVERRIDES,
} from "../src/lib/provider-overrides.ts";

describe("FEATURED_PROVIDER_IDS", () => {
  it("lists the five hub-pinned providers in order", () => {
    strictEqual(FEATURED_PROVIDER_IDS.length, 5);
    strictEqual(FEATURED_PROVIDER_IDS[0], "anthropic");
    strictEqual(FEATURED_PROVIDER_IDS[4], "openai-compatible");
  });
});

describe("provider catalog metadata", () => {
  it("retired providers are dropped from the catalog, not merely uncurated", () => {
    // 2026-07 provider QA: these cards are gone from every connect/pick
    // surface. The drop is presentation-only (legacy conversations still run),
    // so the ids must sit in DROP_PI_PROVIDERS and carry no override entry.
    // The Cloudflare pair is dropped for a different reason — connecting needs
    // the account/gateway id in the URL, which the single-key dialog can never
    // collect — but the mechanics are identical (revisit with multi-field
    // connect).
    for (const id of [
      "ant-ling",
      "kimi-coding",
      "moonshotai-cn",
      "xiaomi-token-plan-ams",
      "xiaomi-token-plan-cn",
      "xiaomi-token-plan-sgp",
      "cloudflare-ai-gateway",
      "cloudflare-workers-ai",
    ]) {
      ok(DROP_PI_PROVIDERS.has(id), `${id} must be in DROP_PI_PROVIDERS`);
      strictEqual(
        PROVIDER_OVERRIDES[id],
        undefined,
        `${id} must not keep a curated override`,
      );
    }
  });

  it("azure connects with an endpoint field, not a bare key (PRODUCT-1477)", () => {
    // Azure's base URL is per-resource, so it must NOT sit in the drop list
    // (that was the stopgap) and MUST be flagged for the endpoint-aware
    // connect dialog.
    ok(!DROP_PI_PROVIDERS.has("azure-openai-responses"));
    ok(API_KEY_ENDPOINT_PROVIDERS.has("azure-openai-responses"));
    ok(PROVIDER_OVERRIDES["azure-openai-responses"]?.apiKeyUrl);
  });
});

describe("api-key overrides", () => {
  it("every api-key override carries the key-dashboard URL", () => {
    // An api-key connect dialog without `apiKeyUrl` strands the user with no
    // "Get your API key" button (the Mistral/Z.ai reports): if we curate an
    // api-key provider at all, we must curate where its key comes from.
    for (const [id, override] of Object.entries(PROVIDER_OVERRIDES)) {
      if (override.auth === "oauth" || override.auth === "openaiCompatible")
        continue;
      ok(override.apiKeyUrl, `PROVIDER_OVERRIDES["${id}"] needs an apiKeyUrl`);
    }
  });
});
