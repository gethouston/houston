import type { ProviderOverride } from "./types.ts";

/**
 * The SUBSCRIPTION cards: a plan the user already pays for, connected by OAuth.
 */
export const SUBSCRIPTION_OVERRIDES: Record<string, ProviderOverride> = {
  openai: {
    name: "OpenAI",
    subtitle: "Codex",
    installUrl: "https://github.com/openai/codex",
    auth: "oauth",
    models: {
      "gpt-6-luna": {
        description: "The default pick. The lightest GPT-6 on your allowance.",
      },
      "gpt-6.1-terra": {
        description:
          "Newest balanced GPT-6. More depth than Luna, uses your allowance half as fast as Sol.",
      },
      "gpt-6-sol": {
        description: "Mid GPT-6 tier. More depth than Luna for harder work.",
      },
      "gpt-6.1-sol": {
        description:
          "Previous Sol. Same tier as GPT-6 Sol, handles longer conversations.",
      },
      "gpt-6.2-sol": {
        description:
          "Newest Sol. Same allowance use and conversation length as GPT-6.1 Sol.",
      },
      "gpt-6-astra": {
        description: "Older Astra. Uses your allowance 5x faster than Sol.",
      },
      "gpt-6.2-astra": {
        description: "Previous Astra. Uses your allowance 4x faster than Sol.",
      },
      "gpt-6.3-astra": {
        description:
          "Most capable GPT-6. Uses your allowance 4x faster than Sol.",
      },
      "gpt-5.6-sol": {
        description: "Previous frontier model. Strong for complex work.",
      },
      "gpt-5.6-terra": {
        description: "Balanced mid-tier model.",
      },
      "gpt-5.6-luna": {
        description: "Fast and cost-efficient for simpler tasks.",
      },
    },
  },
  anthropic: {
    name: "Anthropic",
    subtitle: "Claude Code",
    installUrl: "https://docs.anthropic.com/en/docs/claude-code/overview",
    auth: "oauth",
    // Rows in picker order: the picker ranks curated rows by this key order.
    models: {
      "claude-sonnet-5-6": {
        description: "Fast and capable. Best for everyday work.",
      },
      "claude-opus-5-6": {
        description: "Deeper reasoning for complex, long-running work.",
      },
      "claude-fable-5-2": {
        description:
          "Most capable. Needs usage credits on Claude Pro, and uses up Max limits faster.",
      },
      "claude-haiku-5-5": {
        description: "Fastest and lightest. Good for quick, simple tasks.",
      },
    },
  },
  "github-copilot": {
    // ONE Copilot card; connecting opens the Personal-vs-Enterprise dialog. Both
    // drive the single `github-copilot` engine provider. pi-ai `github-copilot`
    // ids use the DOTTED form (claude-sonnet-4.6).
    name: "GitHub Copilot",
    subtitle: "Personal or your company's plan",
    installUrl: "https://github.com/features/copilot",
    auth: "oauth",
    copilotConnect: true,
    models: {
      "gpt-6-luna": {
        description:
          "Fast and lightweight. Cheapest on every paid Copilot plan.",
      },
      // Sonnet 4.6 retired on Copilot 2026-09-01 (all but annual individual
      // plans); Sonnet 5 is GitHub's named replacement.
      "claude-sonnet-5": {
        description: "Best balance of speed and quality. Needs Copilot Pro.",
      },
      "claude-opus-5.5": {
        description:
          "Anthropic's flagship. Most capable, slower. Needs Copilot Pro+.",
      },
      // GitHub retired Opus 4.8 on 2026-11-16 for all but annual individual
      // plans; pi still lists it, so pins on it keep running there.
      "claude-opus-4.8": {
        description: "Previous Opus. Only on annual Copilot Pro+ plans.",
      },
      "claude-haiku-4.5": {
        description: "Anthropic's fastest, for quick tasks. Needs Copilot Pro.",
      },
      "gpt-6.1-terra": {
        description: "OpenAI's balanced mid-tier model. Needs Copilot Pro.",
      },
      "gemini-4-neon": {
        description:
          "Google's balanced Gemini 4, strong for agents and coding. Needs Copilot Pro+.",
      },
    },
  },
};
