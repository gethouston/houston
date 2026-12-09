import { gatewayAuthFetch } from "@houston/engine-adapter/control-plane";
import { isNetworkTransportError } from "@houston/engine-adapter/network-transport-error";
import { afterEach, expect, test, vi } from "vitest";

/**
 * A gateway response's `json()` reads the text, then parses it. WebKit's own
 * `Response.json()` rejects every unparseable body (an HTML page, an empty
 * 200, a 204) with one generic DOMException ("The string did not match the
 * expected pattern."), so it can tell neither a dropped stream from a gateway
 * bug nor one bad body from another (HOUSTON-APP-5BD, -5F0, -5CD). Read as
 * text, a stream that drops mid-body rejects with the engine's transport
 * `TypeError`, which is connectivity, and a body that is not JSON fails as a
 * `SyntaxError` naming the status, content type and length.
 */

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function answer(make: () => Response) {
  globalThis.fetch = vi.fn(async () => make()) as unknown as typeof fetch;
}

async function jsonError(): Promise<unknown> {
  const res = await gatewayAuthFetch("t")("https://gw.example/v1/x");
  return res.json().then(
    () => null,
    (e: unknown) => e,
  );
}

test("a stream WebKit drops mid-body reads as a transport failure", async () => {
  answer(() => {
    const res = new Response('{"items":[1', {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    res.text = () => Promise.reject(new TypeError("Load failed"));
    // WebKit's json() for the same response: the generic DOMException.
    res.json = () =>
      Promise.reject(
        new DOMException(
          "The string did not match the expected pattern.",
          "SyntaxError",
        ),
      );
    return res;
  });

  const err = await jsonError();

  expect(err).toBeInstanceOf(TypeError);
  expect(isNetworkTransportError(err)).toBe(true);
});

test("an HTML page fails loudly with what the gateway answered", async () => {
  answer(
    () =>
      new Response("<html>bad gateway</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
  );

  const err = await jsonError();

  expect(err).toBeInstanceOf(SyntaxError);
  expect(isNetworkTransportError(err)).toBe(false);
  expect((err as Error).message).toContain("200");
  expect((err as Error).message).toContain("text/html");
  expect((err as Error).message).toContain("24 chars");
});

test("WebKit's generic json() rejection on an HTML page is never connectivity", async () => {
  answer(() => {
    const res = new Response("<html>bad gateway</html>", {
      status: 502,
      headers: { "content-type": "text/html" },
    });
    res.json = () =>
      Promise.reject(
        new DOMException(
          "The string did not match the expected pattern.",
          "SyntaxError",
        ),
      );
    return res;
  });

  const err = await jsonError();

  expect(isNetworkTransportError(err)).toBe(false);
  expect((err as Error).message).toContain("text/html");
});

test("the failure carries nothing of the body, in message, stack or cause", async () => {
  // V8's JSON.parse message quotes the input ("hello secret" is not valid
  // JSON), and a reported error ships message, stack and cause chain.
  answer(
    () =>
      new Response("hello secret", {
        status: 200,
        headers: { "content-type": "text/plain" },
      }),
  );

  const err = await jsonError();

  expect(err).toBeInstanceOf(SyntaxError);
  expect((err as Error).message).toBe(
    "gateway answered 200 (text/plain, 12 chars) that is not JSON",
  );
  for (let e: unknown = err; e !== undefined; e = (e as Error).cause) {
    expect(e).toBeInstanceOf(Error);
    expect(String((e as Error).message)).not.toContain("secret");
    expect(String((e as Error).stack)).not.toContain("secret");
  }
  expect((err as Error).cause).toBeUndefined();
});

test("an empty 200 fails loudly, never as connectivity", async () => {
  answer(() => new Response("", { status: 200 }));

  const err = await jsonError();

  expect(err).toBeInstanceOf(SyntaxError);
  expect(isNetworkTransportError(err)).toBe(false);
  expect((err as Error).message).toContain("0 chars");
});

test("a JSON body cut at a network buffer boundary reads as a transport failure", async () => {
  // HOUSTON-APP-5NZ: WebKit resolved `text()` with the first 16 KiB and
  // 32 KiB of the same integrations catalog (16380 and 32764 chars, the
  // bytes less four multibyte characters). The gateway writes that list in
  // one buffered write, so a body that ends inside an open object is the
  // connection, not the gateway.
  const items = Array.from({ length: 400 }, (_, i) => ({
    slug: `toolkit-${i}`,
    name: i % 100 === 0 ? `Café ${i}` : `Toolkit secret ${i}`,
    description: "Connects an agent to a third-party app",
  }));
  const whole = new TextEncoder().encode(JSON.stringify({ items }));
  answer(
    () =>
      new Response(whole.slice(0, 16384), {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8" },
      }),
  );

  const err = await jsonError();

  expect(isNetworkTransportError(err)).toBe(true);
  expect((err as Error).message).toContain("application/json");
  expect((err as Error).message).not.toContain("secret");
  expect((err as Error).cause).toBeUndefined();
});

test.each([
  // Every container closed: nothing was cut, so the gateway sent it wrong.
  ["a closed malformed body", 200, "application/json", '{"items":[1,]}'],
  // Open at the end, but invalid before it: not a prefix of any JSON.
  ["an open body with garbage", 200, "application/json", '{"items":[garbage'],
  ["an open body with a bad escape", 200, "application/json", '{"a":"\\q'],
  ["an open body after a closed one", 200, "application/json", '{"a":1}{"b'],
  // A cut-looking prefix outside a successful JSON answer stays the gateway's.
  ["an unfinished prefix on a 500", 500, "application/json", '{"items":[1'],
  ["an unfinished prefix typed text/plain", 200, "text/plain", '{"items":[1'],
])("%s still fails loudly", async (_, status, type, body) => {
  answer(
    () => new Response(body, { status, headers: { "content-type": type } }),
  );
  const res = await gatewayAuthFetch("t")("https://gw.example/v1/x");
  const err = await res.json().then(
    () => null,
    (e: unknown) => e,
  );

  expect(err).toBeInstanceOf(SyntaxError);
  expect(isNetworkTransportError(err)).toBe(false);
});

test.each([
  ['{"items":[1,{"name":"Caf'],
  ['{"items":[1,{"name":"a\\u00'],
  ['{"items":[1,2.5e'],
  ['[{"ok":tr'],
  ['{"items" '],
])(
  "the unfinished JSON prefix %s reads as a transport failure",
  async (body) => {
    answer(
      () =>
        new Response(body, {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );

    expect(isNetworkTransportError(await jsonError())).toBe(true);
  },
);

test("a decoded body passes through unchanged", async () => {
  answer(() => new Response('{"items":[1]}', { status: 200 }));
  const res = await gatewayAuthFetch("t")("https://gw.example/v1/x");

  expect(await res.json()).toEqual({ items: [1] });
});
