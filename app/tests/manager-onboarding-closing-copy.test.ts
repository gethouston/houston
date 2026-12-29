import { ok } from "node:assert";
import { readFileSync } from "node:fs";
import { it } from "node:test";

interface OnboardingCopy {
  teamCard: { abilities: Record<string, string> };
  goalCard: Record<string, string>;
}

function onboardingCopy(locale: "en" | "es" | "pt"): OnboardingCopy {
  const path = new URL(
    `../src/locales/${locale}/assistant.json`,
    import.meta.url,
  );
  return (
    JSON.parse(readFileSync(path, "utf8")) as { onboarding: OnboardingCopy }
  ).onboarding;
}

it("names the employee on every goal card step that has one, and asks nothing", () => {
  for (const locale of ["en", "es", "pt"] as const) {
    const { goalCard, teamCard } = onboardingCopy(locale);
    for (const key of ["hiring", "hired", "picked", "working", "open"])
      ok(goalCard[key]?.includes("{{name}}"), `${locale} ${key}`);
    ok(goalCard.goal?.includes("{{goal}}"));
    for (const line of [
      ...Object.values(goalCard),
      ...Object.values(teamCard.abilities),
    ])
      ok(!line.includes("?"), `${locale}: ${line}`);
  }
});
