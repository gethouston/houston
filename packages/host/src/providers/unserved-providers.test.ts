import { expect, test } from "vitest";
import {
  CLOUD_CAPABILITIES,
  LOCAL_CAPABILITIES,
  MANAGED_CLOUD_CAPABILITIES,
} from "../capabilities";
import { isKnownProvider } from "./lookup";

// pi 1.9.0 ships `google-ai-ultra`, which Houston may not serve yet
// (UNSERVED_PI_PROVIDERS). A pin to it must refuse as an unknown provider at
// write time instead of reaching the runtime, and no listing may advertise it.
test("the host never lists or accepts google-ai-ultra", () => {
  for (const caps of [
    LOCAL_CAPABILITIES,
    CLOUD_CAPABILITIES,
    MANAGED_CLOUD_CAPABILITIES,
  ]) {
    expect(caps.providers).not.toContain("google-ai-ultra");
    expect(caps.providers).toContain("openai-codex");
  }
  expect(isKnownProvider("google-ai-ultra")).toBe(false);
  expect(isKnownProvider("openai-codex")).toBe(true);
});
