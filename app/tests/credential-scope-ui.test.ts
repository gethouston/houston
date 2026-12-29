import { ok } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

/**
 * HOU-976 personal-only — the RENDERING contracts the pure decisions cannot
 * cover. The node runner has no DOM, so (per the repo's React-test idiom) these
 * assert on component source.
 *
 * The model: a TEAM space has no shared AI account. Every agent runs on the AI
 * account of whoever messages it, so the hub a member opens manages THEIR
 * accounts, an empty picker is theirs to fix, and no surface may offer to
 * continue on somebody else's account or send them off to find an admin.
 */

const read = (rel: string) =>
  readFileSync(new URL(rel, import.meta.url), "utf8");

describe("a member with nothing connected can serve themselves", () => {
  it("the picker's team empty state points at the viewer, never at an admin", () => {
    const chat = JSON.parse(read("../src/locales/en/chat.json")) as {
      modelSelector: {
        picker: {
          noProviders: Record<string, { title: string; hint: string }>;
        };
      };
    };
    const noProviders = chat.modelSelector.picker.noProviders;
    ok(noProviders.team, "a team space has its own empty-state copy");
    ok(
      /your own AI account/i.test(noProviders.team.hint),
      "and it tells the viewer to connect their OWN account",
    );
    ok(
      !/admin|owner/i.test(
        `${noProviders.team.title} ${noProviders.team.hint}`,
      ),
      "with nobody else to go ask",
    );
  });
});

describe("designed states", () => {
  it("every RowCard action slot collapses to undefined, never to a fragment or false", () => {
    // `RowCard` tests its action slot with `!= null`, so BOTH an empty fragment
    // and `false` mount the action <span> and its `gap-2`: a phantom button
    // column on a card that has no buttons. The only two safe shapes are a plain
    // element and a ternary whose else-branch is `undefined`.
    for (const file of ["limits.tsx", "quota.tsx"]) {
      const src = read(`../src/components/shell/provider-error-cards/${file}`);
      const slots = src
        .split("action={")
        .slice(1)
        .map((rest) => rest.slice(0, rest.indexOf("\n        }")));
      ok(slots.length > 0, `${file}: has action slots to check`);
      for (const slot of slots) {
        const conditional = slot.includes("? (");
        ok(
          conditional
            ? slot.includes(": undefined")
            : slot.trimStart()[0] === "<",
          `${file}: an action slot may only be a plain element or a \`… ? … : undefined\` (got: ${slot.trim().slice(0, 60)})`,
        );
      }
    }
  });
});
