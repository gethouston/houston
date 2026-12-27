import "../../../app/tests/support/dom-env";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { UsageCreditsRequiredCard } from "../../../app/src/components/shell/provider-error-cards/usage-credits";
import en from "../../../app/src/locales/en/shell.json";
import es from "../../../app/src/locales/es/shell.json";
import pt from "../../../app/src/locales/pt/shell.json";

const locale = vi.hoisted(() => ({ copy: {} as Record<string, string> }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values: Record<string, string> = {}) =>
      Object.entries(values).reduce(
        (text, [name, value]) => text.replaceAll(`{{${name}}}`, value),
        locale.copy[key.split(".").at(-1) ?? ""] ?? key,
      ),
  }),
}));

test("the en card names the model and switches directly to the catalog default", async () => {
  locale.copy = en.providerError.usageCreditsRequired;
  const host = document.createElement("div");
  const root = createRoot(host);
  const apply = vi.fn();
  try {
    await act(async () =>
      root.render(
        <UsageCreditsRequiredCard
          error={{
            kind: "usage_credits_required",
            provider: "anthropic",
            model: "claude-fable-5-2",
            message: "Fable 5.2 requires usage credits.",
          }}
          onApplyModel={apply}
        />,
      ),
    );
    expect(host.textContent).toContain(
      en.providerError.usageCreditsRequired.title.replace(
        "{{model}}",
        "Fable 5.2",
      ),
    );
    expect(host.textContent).toContain(
      en.providerError.usageCreditsRequired.body,
    );
    expect(host.textContent?.match(/Sonnet 5.6/g)).toHaveLength(1);
    expect(host.textContent).toContain("Sonnet 5.6");
    expect(host.textContent).not.toContain("claude-");
    const button = host.querySelector("button");
    expect(button?.textContent).toContain("Sonnet 5.6");
    await act(async () => button?.click());
    expect(apply).toHaveBeenCalledExactlyOnceWith("claude-sonnet-5-6");
  } finally {
    await act(async () => root.unmount());
  }
});

for (const [language, copy] of Object.entries({ es, pt })) {
  test(`the ${language} card copy names both models and explains the switch`, () => {
    const { title, switchModel, body } =
      copy.providerError.usageCreditsRequired;
    expect(title).toContain("{{model}}");
    expect(switchModel).toContain("{{default}}");
    expect(body.trim()).not.toBe("");
  });
}
