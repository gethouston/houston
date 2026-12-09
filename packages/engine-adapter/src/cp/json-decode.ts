import { isUnfinishedJsonPrefix } from "./json-prefix";

/**
 * Decode a gateway response's `json()` as `text()` then `JSON.parse`.
 *
 * WebKit (the macOS desktop webview) rejects `Response.json()` with one
 * generic DOMException, "The string did not match the expected pattern.",
 * for every body it cannot parse: an HTML page, an empty 200, a 204. Those
 * reports (HOUSTON-APP-5BD, -5F0, -5CD) named neither the cause nor the body,
 * so a dropped stream and a gateway bug read the same. Split in two, each
 * failure says which it is:
 *
 * - A stream that drops mid-body makes `text()` reject with the engine's own
 *   transport `TypeError` ("Load failed"), which `@houston/sdk/transport-failure`
 *   already classifies as connectivity.
 * - A 2xx JSON-typed body that is valid JSON up to its last byte but stops
 *   before its outer container closes fails as the same transport `TypeError`.
 *   The gateway encodes a body whole before writing it, so it never sends
 *   one; the probable cause is a cut connection whose partial bytes the
 *   engine still handed to `text()` (HOUSTON-APP-5NZ: one catalog read at
 *   exactly 16 KiB and 32 KiB).
 * - Any other body that is not JSON fails as a `SyntaxError` naming the
 *   status, content type and length (never the body, which can hold user
 *   data), so it stays a reported failure with something to triage.
 *
 * Every caller gets the same parsed value `json()` would have answered.
 */
export function withTextDecodedJson(res: Response): Response {
  res.json = async () => {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      // Neither the parser's message nor the parse error as `cause`: V8
      // quotes the input in it ("hello" is not valid JSON), and a reported
      // error ships its message, stack and cause chain.
      const type = res.headers.get("content-type");
      const what = `gateway answered ${res.status} (${type ?? "no content type"}, ${text.length} chars)`;
      if (res.ok && isJsonType(type) && isUnfinishedJsonPrefix(text)) {
        throw new TypeError(
          `The network connection was lost: ${what} of JSON that stops before it closes`,
        );
      }
      throw new SyntaxError(`${what} that is not JSON`);
    }
  };
  return res;
}

const isJsonType = (type: string | null) =>
  type !== null && /^application\/(?:[\w.+-]+\+)?json\s*(?:;|$)/i.test(type);
