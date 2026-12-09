/**
 * Whether `text` is a strict, unfinished prefix of a JSON object or array:
 * every character so far is valid JSON grammar and the input runs out before
 * the outer container closes. `{"items":[1,{"a":"b` is one; `{"items":[x`,
 * `{"a":1}` (complete), `{"a":1}}` (closed, then garbage), an empty body and
 * an HTML page are not.
 */
export function isUnfinishedJsonPrefix(text: string): boolean {
  let i = 0;
  const peek = (): string => {
    if (i >= text.length) throw ENDED;
    return text[i];
  };
  const expect = (ok: boolean) => {
    if (!ok) throw INVALID;
    i++;
  };
  const skipSpace = () => {
    while (i < text.length && " \t\n\r".includes(text[i])) i++;
  };
  const digits = () => {
    expect(isDigit(peek()));
    while (i < text.length && isDigit(text[i])) i++;
  };

  function string(): void {
    expect(peek() === '"');
    for (;;) {
      const c = peek();
      expect(c >= " ");
      if (c === '"') return;
      if (c !== "\\") continue;
      const escaped = peek();
      expect('"\\/bfnrtu'.includes(escaped));
      if (escaped === "u") for (let k = 0; k < 4; k++) expect(isHex(peek()));
    }
  }

  function number(): void {
    if (peek() === "-") i++;
    if (peek() === "0") i++;
    else digits();
    if (i < text.length && text[i] === ".") {
      i++;
      digits();
    }
    if (i < text.length && (text[i] === "e" || text[i] === "E")) {
      i++;
      if (peek() === "+" || peek() === "-") i++;
      digits();
    }
  }

  function members(close: string, member: () => void): void {
    i++;
    skipSpace();
    if (peek() === close) return void i++;
    for (;;) {
      member();
      skipSpace();
      const c = peek();
      expect(c === "," || c === close);
      if (c === close) return;
    }
  }

  function value(): void {
    skipSpace();
    const c = peek();
    if (c === "{") {
      return members("}", () => {
        skipSpace();
        string();
        skipSpace();
        expect(peek() === ":");
        value();
      });
    }
    if (c === "[") return members("]", value);
    if (c === '"') return string();
    if (c === "-" || isDigit(c)) return number();
    const word = LITERALS.find((w) => w[0] === c);
    expect(word !== undefined);
    for (const ch of (word ?? "").slice(1)) expect(peek() === ch);
  }

  skipSpace();
  if (text[i] !== "{" && text[i] !== "[") return false;
  try {
    value();
    return false;
  } catch (e) {
    if (e === ENDED) return true;
    if (e === INVALID) return false;
    throw e;
  }
}

const ENDED = new Error("JSON input ended");
const INVALID = new Error("JSON input invalid");
const LITERALS = ["true", "false", "null"];
const isDigit = (c: string) => c >= "0" && c <= "9";
const isHex = (c: string) => /^[0-9a-f]$/i.test(c);
