import type { RoutineTriggerBinding } from "@houston/protocol";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Composio's replacement trigger names the channel field differently. */
export function upgradeSlackTrigger(
  trigger: RoutineTriggerBinding,
): RoutineTriggerBinding;
export function upgradeSlackTrigger(trigger: unknown): unknown;
export function upgradeSlackTrigger(trigger: unknown): unknown {
  if (
    !isRecord(trigger) ||
    trigger.kind === "webhook" ||
    trigger.toolkit !== "slack" ||
    trigger.trigger_slug !== "SLACK_RECEIVE_MESSAGE" ||
    !isRecord(trigger.trigger_config)
  )
    return trigger;
  const config = { ...trigger.trigger_config };
  if (Object.hasOwn(config, "channel")) {
    if (!Object.hasOwn(config, "channel_id"))
      config.channel_id = config.channel;
    delete config.channel;
  }
  return {
    ...trigger,
    trigger_slug: "SLACK_CHANNEL_MESSAGE_RECEIVED",
    trigger_config: config,
  };
}
