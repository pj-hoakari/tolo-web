import type { EventType, ObservationSettings } from "./type";

export type ObservationSettingsDraft = {
  eventType: EventType | null;
  historyWindowDays: string;
  restrictionProposalsEnabled: boolean;
};

export type ObservationSettingsInput = ObservationSettings & {
  eventType: EventType;
};

export function toObservationSettingsDraft(
  settings: ObservationSettings,
): ObservationSettingsDraft {
  return {
    ...settings,
    historyWindowDays: String(settings.historyWindowDays),
  };
}

export function parseObservationSettingsDraft({
  eventType,
  historyWindowDays,
  restrictionProposalsEnabled,
}: ObservationSettingsDraft): ObservationSettingsInput | null {
  const days = Number(historyWindowDays);
  if (eventType === null || !Number.isInteger(days) || days < 1) return null;
  return { eventType, historyWindowDays: days, restrictionProposalsEnabled };
}
