export const EVENT_TYPES = ["shortTerm", "longTerm"] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export interface ObservationSettings {
  historyWindowDays: number;
  eventType: EventType | null;
  restrictionProposalsEnabled: boolean;
}

export const UNSET_OBSERVATION_SETTINGS: ObservationSettings = {
  historyWindowDays: 30,
  eventType: null,
  restrictionProposalsEnabled: false,
};
