"use client";

import { useLocale, useTranslations } from "next-intl";
import type { TenantEvent } from "./type";

export function EventSchedule({
  event,
  className,
}: {
  event: TenantEvent;
  className?: string;
}) {
  const t = useTranslations("TenantManagement.details");
  const locale = useLocale();
  const { venueName, startsAt, endsAt } = event;
  if (!venueName && !startsAt && !endsAt) return null;
  const format = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const period =
    startsAt && endsAt
      ? format.formatRange(new Date(startsAt), new Date(endsAt))
      : startsAt
        ? t("from", { start: format.format(new Date(startsAt)) })
        : endsAt
          ? t("until", { end: format.format(new Date(endsAt)) })
          : null;
  return (
    <p className={className}>
      {[venueName, period].filter(Boolean).join(" · ")}
    </p>
  );
}
