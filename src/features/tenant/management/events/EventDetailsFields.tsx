"use client";

import { useTranslations } from "next-intl";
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
  return (
    <>
      <FormTextField label={t("create.label")} {...field("name")} />
      <FormTextField label={t("details.venueName")} {...field("venueName")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormTextField
          type="datetime-local"
          label={t("details.startsAt")}
          {...field("startsAt")}
        />
        <FormTextField
          type="datetime-local"
          label={t("details.endsAt")}
          isInvalid={reversed}
          errorMessage={t("details.endBeforeStart")}
          {...field("endsAt")}
        />
      </div>
    </>
  );
}
