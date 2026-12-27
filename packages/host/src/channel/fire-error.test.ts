import { expect, test } from "vitest";
import { errorCodeFrom, TurnFireError } from "./fire-error";

test("errorCodeFrom reads the code out of a runtime JSON error body", () => {
  expect(
    errorCodeFrom('{"error":"No provider connected.","code":"no_provider"}'),
  ).toBe("no_provider");
});

test("errorCodeFrom is null for a code-less JSON body", () => {
  expect(errorCodeFrom('{"error":"boom"}')).toBeNull();
});

test("errorCodeFrom is null for non-JSON and empty bodies", () => {
  expect(errorCodeFrom("<html>502 Bad Gateway</html>")).toBeNull();
  expect(errorCodeFrom("")).toBeNull();
});

test("errorCodeFrom ignores a non-string or empty code", () => {
  expect(errorCodeFrom('{"code":7}')).toBeNull();
  expect(errorCodeFrom('{"code":""}')).toBeNull();
});

test("providerIn reads the provider a runtime refusal names, and nothing else", () => {
  expect(
    TurnFireError.providerIn(
      '{"error":"No provider connected.","code":"no_provider","provider":"anthropic"}',
    ),
  ).toBe("anthropic");
  expect(TurnFireError.providerIn('{"code":"no_provider"}')).toBeNull();
  expect(TurnFireError.providerIn('{"provider":""}')).toBeNull();
  expect(TurnFireError.providerIn('{"provider":7}')).toBeNull();
  expect(TurnFireError.providerIn("<html>bad gateway</html>")).toBeNull();
});
