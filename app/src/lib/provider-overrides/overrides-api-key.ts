import type { ProviderOverride } from "./types.ts";

/** Provider connection metadata; localized list copy lives in aiHub:providerRows. */
export const API_KEY_OVERRIDES: Record<string, ProviderOverride> = {
  groq: {
    name: "Groq",
    subtitle: "Fast inference",
    installUrl: "https://groq.com",
    apiKeyUrl: "https://console.groq.com/keys",
  },
  cerebras: {
    name: "Cerebras",
    subtitle: "Very fast inference",
    installUrl: "https://www.cerebras.ai",
    apiKeyUrl: "https://cloud.cerebras.ai",
  },
  huggingface: {
    name: "Hugging Face",
    subtitle: "Open models hub",
    installUrl: "https://huggingface.co",
    apiKeyUrl: "https://huggingface.co/settings/tokens",
  },
  mistral: {
    name: "Mistral",
    subtitle: "La Plateforme",
    installUrl: "https://mistral.ai",
    apiKeyUrl: "https://console.mistral.ai/api-keys",
    models: {
      "mistral-large-4": {
        description: "Mistral's most capable model. Long context, reasoning.",
      },
    },
  },
  xai: {
    name: "xAI",
    subtitle: "Grok models",
    installUrl: "https://x.ai",
    apiKeyUrl: "https://console.x.ai",
  },
  zai: {
    name: "Z.ai",
    subtitle: "GLM models",
    installUrl: "https://z.ai",
    apiKeyUrl: "https://z.ai/manage-apikey/apikey-list",
  },
  nvidia: {
    name: "NVIDIA",
    subtitle: "NIM inference",
    installUrl: "https://build.nvidia.com",
    // The NGC Personal Key page, NOT build.nvidia.com's quick key flow: only
    // NGC offers the "Public API Endpoints" service picker a working key
    // needs (HOU-890) — the connect dialog walks the user through it
    // (`provider-api-key-guide.tsx`).
    apiKeyUrl: "https://org.ngc.nvidia.com/setup/api-keys",
  },
  // Houston's qwen extension provider (not a pi builtin — the host appends it
  // to /v1/catalog, see packages/host/src/providers/qwen-dashscope.ts): Qwen
  // on Alibaba Model Studio's INTERNATIONAL pay-as-you-go endpoint, the home
  // for regular (free-quota) Model Studio keys the Token Plan card rejects.
  // The three Qwen cards differ ONLY in which Alibaba key they accept, so
  // every user-facing string below leads with the KEY, not the product.
  qwen: {
    name: "Qwen",
    subtitle: "Standard Model Studio API key",
    installUrl: "https://modelstudio.console.alibabacloud.com",
    apiKeyUrl:
      "https://modelstudio.console.alibabacloud.com/?tab=playground#/api-key",
  },
  // Alibaba's prepaid token bundles for Qwen (+ hosted open models). The
  // endpoint only accepts the DEDICATED Token Plan API key minted after
  // purchasing a plan and assigning its seat — a regular Model Studio key gets
  // a 401 "Invalid API-key provided" (HOU-1077), so the connect guidance must
  // send users to the Token Plan setup guide, not a generic key console.
  "qwen-token-plan": {
    name: "Qwen Token Plan (Team)",
    subtitle: "Team token plan subscription",
    billing: "subscription",
    installUrl:
      "https://www.alibabacloud.com/help/en/model-studio/token-plan-team-quickstart",
    apiKeyUrl:
      "https://www.alibabacloud.com/help/en/model-studio/token-plan-team-quickstart",
  },
  // pi 0.84's individual (personal) tier of the same product — same endpoint,
  // its own dedicated-key + seat purchase flow, so the same guidance applies.
  "qwen-token-plan-individual": {
    name: "Qwen Token Plan (Individual)",
    subtitle: "Personal token plan subscription",
    billing: "subscription",
    installUrl:
      "https://www.alibabacloud.com/help/en/model-studio/token-plan-individual-quickstart",
    apiKeyUrl:
      "https://www.alibabacloud.com/help/en/model-studio/token-plan-individual-quickstart",
  },
  "google-vertex": {
    name: "Google Vertex AI",
    subtitle: "Gemini on Google Cloud",
    installUrl: "https://cloud.google.com/vertex-ai",
    apiKeyUrl: "https://console.cloud.google.com/apis/credentials",
  },
  fireworks: {
    name: "Fireworks",
    subtitle: "Serverless open models",
    installUrl: "https://fireworks.ai",
    apiKeyUrl: "https://app.fireworks.ai/settings/users/api-keys",
  },
  together: {
    name: "Together AI",
    subtitle: "Open models, hosted",
    installUrl: "https://together.ai",
    apiKeyUrl: "https://api.together.ai/settings/api-keys",
  },
  moonshotai: {
    name: "Moonshot AI",
    subtitle: "Kimi models",
    installUrl: "https://platform.moonshot.ai",
    apiKeyUrl: "https://platform.moonshot.ai/console/api-keys",
    models: {
      "kimi-k3": {
        description: "Moonshot's frontier model. Long context, vision.",
      },
    },
  },
  "zai-coding-cn": {
    name: "Z.ai Coding (China)",
    subtitle: "GLM coding plan, China endpoint",
    billing: "subscription",
    installUrl: "https://open.bigmodel.cn",
    apiKeyUrl: "https://open.bigmodel.cn/usercenter/apikeys",
  },
  "azure-openai-responses": {
    name: "Azure OpenAI",
    subtitle: "OpenAI on Microsoft Azure",
    installUrl:
      "https://azure.microsoft.com/products/ai-services/openai-service",
    // Azure keys live per-resource in the portal; there is no global key page.
    apiKeyUrl: "https://portal.azure.com",
  },
  "vercel-ai-gateway": {
    name: "Vercel AI Gateway",
    subtitle: "Many models, one key",
    installUrl: "https://vercel.com/ai-gateway",
    // The exact deep link Vercel's own 401 remedy points at: resolves to the
    // signed-in team's AI Gateway → API keys page with the create-key modal.
    apiKeyUrl:
      "https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys%3FshowCreateKeyModal",
  },
  xiaomi: {
    name: "Xiaomi MiMo",
    subtitle: "MiMo models",
    installUrl: "https://platform.xiaomimimo.com",
    apiKeyUrl: "https://platform.xiaomimimo.com",
  },
};
