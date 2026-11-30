"use client";

import {
  ExternalLink,
  Map as MapIcon,
  Network,
  Radio,
  Settings,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { guideMapEditPath } from "@/features/guide-map-studio/routes";
import { observationPath } from "@/features/tenant/observation/routes";
import { eventMembersPath, graphEditPath, managementPath } from "../routes";
import { ArchiveEventDialog } from "./ArchiveEventDialog";
import { EventStatusControl } from "./EventStatusControl";
import { RestoreEventButton } from "./RestoreEventButton";
import { ARCHIVABLE_STATUSES, RESTORABLE_STATUSES } from "./type";
import { useTenantEvents } from "./useTenantEvents";

export function EventWorkspace({
  tenantId,
  eventId,
  canEdit,
  canReadMembers,
}: {
  tenantId: string;
  eventId: string;
  canEdit: boolean;
  canReadMembers: boolean;
}) {
  const t = useTranslations("TenantManagement");
  const tManagement = useTranslations("Management");
  const list = useTenantEvents(tenantId, true);
  if (list.status === "loading")
    return (
      <p role="status" className="mt-4">
        {t("list.loading")}
      </p>
    );
  if (list.status === "error")
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p role="alert">{t("list.error")}</p>
        <Button variant="outline" onPress={list.refresh}>
          {t("list.retry")}
        </Button>
      </div>
    );
  const event = list.events.find((item) => item.eventId === eventId);
  if (!event)
    return (
      <p role="status" className="mt-4">
        {t("eventWorkspace.unavailable")}
      </p>
    );

  const id = encodeURIComponent(event.eventId);
  const cards = [
    {
      href: managementPath(id),
      label: t("eventWorkspace.settings"),
      icon: Settings,
    },
    ...(canEdit
      ? [
          {
            href: graphEditPath(id),
            label: t("eventWorkspace.graph"),
            icon: Network,
          },
          {
            href: guideMapEditPath(id),
            label: tManagement("guideMapEditLink"),
            icon: MapIcon,
          },
        ]
      : []),
    {
      href: observationPath(id),
      label: tManagement("observationDevicesLink"),
      icon: Radio,
    },
    ...(canReadMembers
      ? [
          {
            href: eventMembersPath(id),
            label: t("eventWorkspace.staff"),
            icon: Users,
          },
        ]
      : []),
    {
      href: `/event/${id}/guest`,
      label: t("eventWorkspace.guest"),
      icon: ExternalLink,
      newTab: true,
    },
  ];
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="min-w-0 text-lg font-semibold wrap-anywhere">
          {event.name}
        </h2>
        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            <EventStatusControl event={event} onChanged={list.refresh} />
            {ARCHIVABLE_STATUSES.has(event.status) && (
              <ArchiveEventDialog
                event={event}
                actionsLabel={t("list.moreActions", { name: event.name })}
                onArchived={list.refresh}
              />
            )}
            {RESTORABLE_STATUSES.has(event.status) && (
              <RestoreEventButton event={event} onRestored={list.refresh} />
            )}
          </div>
        ) : (
          <span className="text-sm text-muted-foreground">
            {t(`status.${event.status}`)}
          </span>
        )}
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ href, label, icon: Icon, newTab }) => (
          <li key={href} className="min-w-0">
            <Link
              href={href}
              target={newTab ? "_blank" : undefined}
              rel={newTab ? "noopener noreferrer" : undefined}
              variant="outline"
              className="h-full min-h-16 w-full justify-start gap-3 px-4 py-3 text-start whitespace-normal"
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
