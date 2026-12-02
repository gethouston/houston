import type { TFunction } from "i18next";

/** Unknown catalog arrivals have no authored copy yet; never show an English fallback. */
export function providerRowDescription(
  t: TFunction<"aiHub">,
  id: string,
): string {
  return t(`providerRows.${id}`, { defaultValue: "" });
}
