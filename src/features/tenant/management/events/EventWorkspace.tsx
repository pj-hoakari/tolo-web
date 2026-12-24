"use client";

import {
  Activity,
  ChevronRight,
  CircleAlert,
  ExternalLink,
  LayoutList,
  Map as MapIcon,
  QrCode,
  Radio,
  Route,
  Settings,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { guideMapEditPath } from "@/features/guide-map-studio/routes";
import { observationPath } from "@/features/tenant/observation/routes";
import {
  eventGraphPath,
  eventMembersPath,
  eventSettingsPath,
  flowConsolePath,
  guestPageEditPath,
  qrLocationsPath,
} from "../routes";
import { ArchiveEventDialog } from "./ArchiveEventDialog";
import { EventOverview } from "./EventOverview";
import { EventSchedule } from "./EventSchedule";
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
      <Alert
        variant="destructive"
        className="mt-4 flex flex-wrap items-center gap-3"
      >
        <CircleAlert aria-hidden />
        <AlertTitle className="flex-1">{t("list.error")}</AlertTitle>
        <Button onPress={list.refresh}>{t("list.retry")}</Button>
      </Alert>
    );
  const event = list.events.find((item) => item.eventId === eventId);
  if (!event)
    return (
      <p role="status" className="mt-4">
        {t("eventWorkspace.unavailable")}
      </p>
    );

  const id = encodeURIComponent(event.eventId);
  const setup = [
    {
      href: eventSettingsPath(id),
      label: t("eventWorkspace.settings"),
      icon: Settings,
    },
    {
      href: eventGraphPath(id),
      label: t("eventWorkspace.graph"),
      icon: Route,
    },
    {
      href: qrLocationsPath(id),
      label: t("eventWorkspace.qrLocations"),
      icon: QrCode,
    },
    ...(canEdit
      ? [
          {
            href: guideMapEditPath(id),
            label: tManagement("guideMapEditLink"),
            icon: MapIcon,
          },
          {
            href: guestPageEditPath(id),
            label: tManagement("guestPageEditLink"),
            icon: LayoutList,
          },
        ]
      : []),
  ];
  const operations = [
    {
      href: observationPath(id),
      label: tManagement("observationDevicesLink"),
      icon: Radio,
    },
    {
      href: flowConsolePath(id),
      label: t("eventWorkspace.flowConsole"),
      icon: Activity,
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
  ];
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3">
            <h2 className="min-w-0 text-xl font-bold wrap-anywhere sm:text-3xl">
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
          <EventSchedule
            event={event}
            className="mt-1 text-sm wrap-anywhere text-muted-foreground"
          />
        </div>
        <Link
          href={`/event/${id}/guest`}
          target="_blank"
          rel="noopener noreferrer"
          variant="default"
          className="min-h-11 max-w-full whitespace-normal"
        >
          {t("eventWorkspace.guest")}
          <ExternalLink aria-hidden />
        </Link>
      </div>
      <EventOverview
        tenantId={tenantId}
        eventId={eventId}
        canReadMembers={canReadMembers}
      />
      <div className="mt-5 grid items-start gap-5 md:mt-7 md:grid-cols-2 md:gap-6">
        {[
          { title: t("eventWorkspace.setup"), links: setup },
          { title: t("eventWorkspace.operations"), links: operations },
        ].map(({ title, links }) => (
          <section key={title} className="min-w-0">
            <h3 className="mb-2 text-lg font-semibold">{title}</h3>
            <ul className="divide-y rounded-xl border bg-card">
              {links.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    variant="ghost"
                    className="h-auto min-h-12 w-full justify-start gap-3 px-3 py-2 text-start whitespace-normal sm:min-h-16 sm:px-4"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted sm:size-9">
                      <Icon aria-hidden className="size-5" />
                    </span>
                    <span className="min-w-0 wrap-anywhere">{label}</span>
                    <ChevronRight
                      aria-hidden
                      className="ml-auto text-muted-foreground"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
