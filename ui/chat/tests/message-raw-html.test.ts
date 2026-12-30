import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageResponse } from "../src/ai-elements/message.tsx";

describe("message raw HTML", () => {
  for (const [message, expected] of [
    ["<div>x</div>tail", "xtail"],
    ["<div>hello", "hello"],
    ["<table><tr><td>b", "b"],
  ]) {
    it(`preserves the text in ${message}`, () => {
      const markup = renderToStaticMarkup(
        createElement(MessageResponse, { mode: "static" }, message),
      );
      const dom = new JSDOM(markup);
      try {
        assert.equal(dom.window.document.body.textContent?.trim(), expected);
      } finally {
        dom.window.close();
      }
    });
  }
});
