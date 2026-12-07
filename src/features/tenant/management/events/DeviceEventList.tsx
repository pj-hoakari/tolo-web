"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { observationPath } from "@/features/tenant/observation/routes";
import { useTenantEvents } from "./useTenantEvents";

export function DeviceEventList({ tenantId }: { tenantId: string }) {
  const t = useTranslations("TenantManagement.list");
  const list = useTenantEvents(tenantId, false);

  if (list.status === "loading") return <p role="status">{t("loading")}</p>;
  if (list.status === "error") {
    return (
      <Alert
        variant="destructive"
        className="flex flex-wrap items-center gap-3 *:[svg]:translate-y-0"
      >
        <CircleAlert aria-hidden />
        <AlertTitle className="flex-1">{t("error")}</AlertTitle>
        <Button onPress={list.refresh}>{t("retry")}</Button>
      </Alert>
    );
  }
  if (list.events.length === 0) return <p>{t("empty")}</p>;

  return (
    <ul className="divide-y rounded-lg border">
      {list.events.map(({ eventId, name }) => (
        <li key={eventId}>
          <Link
            href={observationPath(encodeURIComponent(eventId))}
            variant="ghost"
            className="h-auto min-h-11 w-full justify-start text-start wrap-anywhere whitespace-normal"
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
