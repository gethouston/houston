import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DeferredStreamdown } from "../src/deferred-streamdown.tsx";

describe("deferred markdown", () => {
  it("renders formatted prose immediately and preserves its markup after loading", async () => {
    const text = "Hello **ready**.\n\n- One\n- Two";
    const props = {
      className: "size-full",
      tableMaxHeight: 0,
    };
    const before = renderToStaticMarkup(
      createElement(DeferredStreamdown, props, text),
    );
    const dom = new JSDOM(before);
    assert.equal(
      dom.window.document.querySelector("p")?.textContent,
      "Hello ready.",
    );
    assert.equal(
      dom.window.document.querySelector('[data-streamdown="strong"]')
        ?.textContent,
      "ready",
    );
    assert.deepEqual(
      Array.from(
        dom.window.document.querySelectorAll("li"),
        (node) => node.textContent,
      ),
      ["One", "Two"],
    );
    dom.window.close();

    const { default: RichStreamdown } =
      await import("../src/rich-streamdown.tsx");
    assert.equal(
      renderToStaticMarkup(createElement(RichStreamdown, props, text)),
      before,
    );
    assert.equal(
      renderToStaticMarkup(createElement(DeferredStreamdown, props, text)),
      before,
    );

    const rich = new JSDOM(
      renderToStaticMarkup(
        createElement(
          DeferredStreamdown,
          null,
          "Formula:\n\n$$x^2 + y^2 = z^2$$\n\n```js\nconst answer = 42;\n```",
        ),
      ),
    );
    assert.equal(
      rich.window.document.querySelector("annotation")?.textContent,
      "x^2 + y^2 = z^2",
    );
    assert.equal(
      rich.window.document.querySelector("code")?.textContent?.trim(),
      "const answer = 42;",
    );
    rich.window.close();
  });
});
