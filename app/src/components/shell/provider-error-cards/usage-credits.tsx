import type { ProviderError } from "@houston-ai/chat";
import { providerDefaultRemedy } from "@houston/sdk/provider-catalog";
import { AlertTriangleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RowCard } from "../../cards/row-card";
import { RowCardButton } from "../../cards/row-card-button";
import { providerErrorModelLabel, providerLabel } from "./labels";

export function UsageCreditsRequiredCard({
  error,
  onApplyModel,
  onSwitchModel,
}: {
  error: Extract<ProviderError, { kind: "usage_credits_required" }>;
  onApplyModel?: (model: string) => void;
  onSwitchModel?: () => void;
}) {
  const { t } = useTranslation("shell");
  const fallback = providerDefaultRemedy(error);
  const model = error.model
    ? providerErrorModelLabel(error.provider, error.model)
    : providerLabel(error.provider);
  const fallbackLabel = fallback
    ? providerErrorModelLabel(error.provider, fallback)
    : "";
  return (
    <div className="w-full px-1 py-2">
      <RowCard
        media={<AlertTriangleIcon className="size-5" />}
        title={t("providerError.usageCreditsRequired.title")}
        description={t("providerError.usageCreditsRequired.body", {
          model,
          default: fallbackLabel,
        })}
        action={
          fallback && onApplyModel ? (
            <RowCardButton
              label={t("providerError.usageCreditsRequired.switchModel", {
                default: fallbackLabel,
              })}
              onClick={() => onApplyModel(fallback)}
            />
          ) : onSwitchModel ? (
            <RowCardButton
              label={t("providerError.modelUnavailable.pickAnother")}
              onClick={onSwitchModel}
            />
          ) : undefined
        }
      />
    </div>
  );
}
