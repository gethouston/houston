import { doesNotMatch, match } from "node:assert";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProviderGlyph } from "../src/components/shell/provider-logos.tsx";

for (const id of ["baseten", "meta", "radius"]) {
  it(`${id} renders its registered SVG mark instead of a letter`, () => {
    const html = renderToStaticMarkup(
      createElement(ProviderGlyph, { providerId: id }),
    );
    match(html, /<svg/);
    match(html, /<path/);
    doesNotMatch(html, /<text/);
    doesNotMatch(html, /<img/);
  });
}
