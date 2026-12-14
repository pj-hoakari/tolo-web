import type { TenantEvent } from "./type";

export type EventDetailsValues = {
  name: string;
  venueName: string;
  startsAt: string;
  endsAt: string;
};

export const EMPTY_EVENT_DETAILS: EventDetailsValues = {
  name: "",
  venueName: "",
  startsAt: "",
  endsAt: "",
};

function toLocalInput(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

export function eventDetailsValues(event: TenantEvent): EventDetailsValues {
  return {
    name: event.name,
    venueName: event.venueName ?? "",
    startsAt: toLocalInput(event.startsAt),
    endsAt: toLocalInput(event.endsAt),
  };
}

export function isScheduleReversed({ startsAt, endsAt }: EventDetailsValues) {
  return Boolean(startsAt && endsAt && new Date(endsAt) < new Date(startsAt));
}

export function canSubmitEventDetails(values: EventDetailsValues) {
  return Boolean(values.name.trim()) && !isScheduleReversed(values);
}

export function toEventDetailsInput(values: EventDetailsValues) {
  return {
    name: values.name,
    venueName: values.venueName,
    startsAt: values.startsAt ? new Date(values.startsAt) : undefined,
    endsAt: values.endsAt ? new Date(values.endsAt) : undefined,
  };
}
