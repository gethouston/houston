import type { TFunction } from "i18next";
import { REGIONAL_SUFFIX } from "../../lib/provider-overrides/pi-catalog-filters.ts";

/** Unknown catalog arrivals have no authored copy yet; never show an English fallback. */
export function providerRowDescription(
  t: TFunction<"aiHub">,
  id: string,
): string {
  return t(`providerRows.${id}`, {
    defaultValue: t(`providerRows.${id.replace(REGIONAL_SUFFIX, "")}`, {
      defaultValue: "",
    }),
  });
}
