"use client";

import { type CalendarDateTime, parseDateTime } from "@internationalized/date";
import { useTranslations } from "next-intl";
import { FormDateTimeField } from "@/components/ui/date-time-field";
import { FormTextField } from "@/components/ui/textfield";
import { type EventDetailsValues, isScheduleReversed } from "./eventDetails";

export function EventDetailsFields({
  values,
  onChange,
  isDisabled,
}: {
  values: EventDetailsValues;
  onChange: (values: EventDetailsValues) => void;
  isDisabled: boolean;
}) {
  const t = useTranslations("TenantManagement");
  const reversed = isScheduleReversed(values);
  const field = (key: keyof EventDetailsValues) => ({
    value: values[key],
    onChange: (value: string) => onChange({ ...values, [key]: value }),
    isDisabled,
  });
  const dateTimeField = (key: "startsAt" | "endsAt") => ({
    value: values[key] ? parseDateTime(values[key]) : null,
    onChange: (value: CalendarDateTime | null) =>
      onChange({ ...values, [key]: value?.toString() ?? "" }),
    isDisabled,
  });
  return (
    <>
      <FormTextField label={t("create.label")} {...field("name")} />
      <FormTextField label={t("details.venueName")} {...field("venueName")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormDateTimeField
          label={t("details.startsAt")}
          {...dateTimeField("startsAt")}
        />
        <FormDateTimeField
          label={t("details.endsAt")}
          isInvalid={reversed}
          errorMessage={t("details.endBeforeStart")}
          {...dateTimeField("endsAt")}
        />
      </div>
    </>
  );
}
