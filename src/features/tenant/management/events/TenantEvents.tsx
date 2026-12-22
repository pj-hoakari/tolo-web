"use client";

import {
  Archive,
  CalendarDays,
  CheckCircle2,
  CircleAlert,
  FileText,
  Layers,
  List,
  Lock,
  Radio,
  Users,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Link } from "@/components/ui/link";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { matchesSearch } from "@/lib/matchesSearch";
import { ListFilters } from "../components/ListFilters";
import { ManagementMain } from "../components/ManagementShell";
import {
  eventSettingsPath,
  managementPath,
  tenantDevicesPath,
  tenantMembersPath,
} from "../routes";
import { ArchiveEventDialog } from "./ArchiveEventDialog";
import { AssignSelfButton } from "./AssignSelfButton";
import { CreateEventForm } from "./CreateEventForm";
import { EventId } from "./EventId";
import { EventSchedule } from "./EventSchedule";
import { EventStatusControl } from "./EventStatusControl";
import { RestoreEventButton } from "./RestoreEventButton";
import {
  ARCHIVABLE_STATUSES,
  type EventStatus,
  RESTORABLE_STATUSES,
  type TenantEvent,
} from "./type";
import { useEventListPosition, useEventListState } from "./useEventListState";
import { useTenantEvents } from "./useTenantEvents";

type Props = {
  tenantId: string;
  tenantName: string;
  canReadMembers: boolean;
  canAssignSelf: boolean;
};

export function TenantEvents({
  tenantId,
  tenantName,
  canReadMembers,
  canAssignSelf,
}: Props) {
  const t = useTranslations("TenantManagement");
  const tFilters = useTranslations("Management.filters");
  const {
    query,
    selectedStatus,
    includeArchived,
    updateFilters,
    rememberList,
  } = useEventListState(tenantId);
  const [notice, setNotice] = useState<ReactNode>(null);
  const list = useTenantEvents(tenantId, includeArchived);
  useEventListPosition(tenantId, list.status === "ready");
  const resetFilters = () =>
    updateFilters({ query: "", selectedStatus: "all", includeArchived: false });
  const hasFilters = Boolean(
    query || selectedStatus !== "all" || includeArchived,
  );
  const visibleEvents =
    list.events?.filter(
      (event) =>
        (selectedStatus === "all" || event.status === selectedStatus) &&
        matchesSearch(query, event.name, event.eventId),
    ) ?? [];

  function selectStatus(value: EventStatus | "all") {
    updateFilters({
      selectedStatus: value,
      ...(value === "archived" ? { includeArchived: true } : {}),
    });
  }

  function handleCreated(event: TenantEvent, settingsSaved: boolean) {
    updateFilters({ query: "", selectedStatus: "all" });
    setNotice(
      settingsSaved ? (
        <span className="mt-1 block">
          {t("create.created", { name: event.name })}
        </span>
      ) : (
        <span className="mt-1 block">
          {t("create.settingsFailed", { name: event.name })}{" "}
          <Link
            href={eventSettingsPath(event.eventId)}
            onPress={rememberList}
            variant="outline"
            size="sm"
            className="mt-2 min-h-11"
          >
            {t("create.setEventType")}
          </Link>
        </span>
      ),
    );
    list.refresh();
  }

  const tenantLinks = [
    ...(canReadMembers
      ? [{ href: tenantMembersPath, label: t("membersLink"), icon: Users }]
      : []),
    {
      href: tenantDevicesPath,
      label: t("overview.devicesLink"),
      icon: Radio,
    },
  ];

  const views = [
    { id: "all", label: t("workspace.allEvents"), icon: List },
    { id: "draft", label: t("status.draft"), icon: FileText },
    { id: "open", label: t("status.open"), icon: Radio },
    { id: "locked", label: t("status.locked"), icon: Lock },
    { id: "closed", label: t("status.closed"), icon: CheckCircle2 },
    { id: "archived", label: t("status.archived"), icon: Archive },
  ] as const;

  return (
    <>
      <aside
        data-management-event-sidebar
        className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground lg:flex"
      >
        <div className="flex h-[73px] shrink-0 items-center gap-3 px-5">
          <span className="flex size-8 items-center justify-center rounded-lg border border-sidebar-border bg-background">
            <Layers aria-hidden className="size-4" />
          </span>
          <span className="text-base font-semibold tracking-tight">
            {t("workspace.brand")}
          </span>
        </div>
        <div className="px-4 pt-4 pb-8">
          <CreateEventForm
            tenantId={tenantId}
            onCreated={handleCreated}
            triggerClassName="w-full justify-start"
          />
        </div>
        <nav aria-label={t("workspace.navigation")} className="px-3">
          <p className="mb-3 px-3 text-xs font-medium text-muted-foreground">
            {t("list.heading")}
          </p>
          <ToggleGroup
            orientation="vertical"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[selectedStatus]}
            onSelectionChange={(keys) => {
              const view = views.find((item) => keys.has(item.id));
              if (view) selectStatus(view.id);
            }}
            aria-label={t("workspace.navigation")}
            className="items-stretch gap-1"
          >
            {views.map(({ id, label, icon: Icon }) => (
              <ToggleGroupItem
                key={id}
                id={id}
                className="selected:bg-primary/10 selected:font-semibold selected:text-foreground selected:hover:bg-primary/15 dark:selected:bg-sidebar-accent dark:selected:font-medium dark:selected:text-sidebar-accent-foreground dark:selected:hover:bg-sidebar-accent relative h-10 justify-start gap-3 px-3 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                {selectedStatus === id && (
                  <span
                    aria-hidden
                    className="absolute inset-y-2 left-0 w-1 rounded-r bg-primary dark:hidden"
                  />
                )}
                <Icon aria-hidden className="size-4 shrink-0" />
                <span>{label}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </nav>
        <nav aria-label={t("workspace.tenantSection")} className="mt-8 px-3">
          <p className="mb-3 px-3 text-xs font-medium text-muted-foreground">
            {t("workspace.tenantSection")}
          </p>
          <ul className="flex flex-col gap-1">
            {tenantLinks.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  variant="ghost"
                  className="h-10 w-full justify-start gap-3 px-3 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-auto border-t border-sidebar-border px-5 py-5 text-xs text-muted-foreground">
          <p className="leading-5 break-all">{tenantName}</p>
        </div>
      </aside>
      <ManagementMain data-management-events>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 lg:hidden">
          <nav aria-label={t("workspace.tenantSection")}>
            <ul className="flex flex-wrap gap-2">
              {tenantLinks.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    variant="outline"
                    size="sm"
                    className="min-h-11 gap-2"
                  >
                    <Icon aria-hidden className="size-4 shrink-0" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <CreateEventForm tenantId={tenantId} onCreated={handleCreated} />
        </div>
        {notice && (
          <div
            role="status"
            className="flex items-start justify-between gap-4 border-b border-border bg-muted/40 px-4 py-3 text-sm sm:px-6"
          >
            <div className="min-w-0">{notice}</div>
            <Button
              variant="ghost"
              size="icon"
              className="size-11 shrink-0"
              aria-label={t("list.dismissNotice")}
              onPress={() => setNotice(null)}
            >
              <X aria-hidden className="size-4" />
            </Button>
          </div>
        )}
        <section
          aria-label={t("list.heading")}
          className="min-w-0 bg-background text-foreground"
        >
          <div className="border-b border-border px-4 py-4 sm:px-6">
            <ListFilters<EventStatus | "all">
              query={query}
              onQueryChange={(query) => updateFilters({ query }, true)}
              hideStatusOnDesktop
              searchLabel={t("list.search")}
              filterLabel={t("list.state")}
              selected={selectedStatus}
              onSelectionChange={selectStatus}
              options={[
                { id: "all", label: t("list.allStatuses") },
                ...(
                  ["draft", "open", "locked", "closed", "archived"] as const
                ).map((id) => ({ id, label: t(`status.${id}`) })),
              ]}
              resetLabel={tFilters("reset")}
              isResetDisabled={
                !query && selectedStatus === "all" && !includeArchived
              }
              onReset={resetFilters}
              additionalFilters={
                <CheckboxField
                  className="min-h-11 lg:min-h-10"
                  labelClassName="font-normal"
                  isSelected={includeArchived}
                  onChange={(value) => {
                    updateFilters({
                      includeArchived: value,
                      ...(!value && selectedStatus === "archived"
                        ? { selectedStatus: "all" as const }
                        : {}),
                    });
                    setNotice(null);
                  }}
                >
                  {t("list.showArchived")}
                </CheckboxField>
              }
            />
          </div>
          {hasFilters && (
            <section
              aria-label={t("list.activeFilters")}
              className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2 sm:px-6"
            >
              {query && (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 max-w-full gap-2 lg:min-h-8"
                  aria-label={t("list.clearSearch")}
                  onPress={() => updateFilters({ query: "" })}
                >
                  <span className="truncate">
                    {t("list.searchCondition", { query })}
                  </span>
                  <X aria-hidden className="size-3 shrink-0" />
                </Button>
              )}
              {selectedStatus !== "all" && (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 gap-2 lg:min-h-8"
                  aria-label={t("list.clearStatus")}
                  onPress={() => updateFilters({ selectedStatus: "all" })}
                >
                  {t(`status.${selectedStatus}`)}
                  <X aria-hidden className="size-3" />
                </Button>
              )}
              {includeArchived && (
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-11 gap-2 lg:min-h-8"
                  aria-label={t("list.clearArchived")}
                  onPress={() =>
                    updateFilters({
                      includeArchived: false,
                      ...(selectedStatus === "archived"
                        ? { selectedStatus: "all" as const }
                        : {}),
                    })
                  }
                >
                  {t("list.showArchived")}
                  <X aria-hidden className="size-3" />
                </Button>
              )}
            </section>
          )}
          <div className="grid grid-cols-1 items-center gap-4 border-b border-border bg-muted/40 px-4 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_8rem_10rem]">
            <div className="flex min-w-0 items-center gap-2">
              <CalendarDays
                aria-hidden
                className="size-4 text-muted-foreground"
              />
              <h2 className="text-sm font-medium">{t("list.heading")}</h2>
              {list.status === "ready" && (
                <p
                  role="status"
                  className="text-xs text-muted-foreground tabular-nums"
                >
                  {query.trim() || selectedStatus !== "all"
                    ? t("list.results", {
                        shown: visibleEvents.length,
                        total: list.events.length,
                      })
                    : t("list.count", { count: list.events.length })}
                </p>
              )}
            </div>
            <span
              aria-hidden
              className="hidden text-xs text-muted-foreground md:block"
            >
              {t("list.state")}
            </span>
            <span
              aria-hidden
              className="hidden text-right text-xs text-muted-foreground md:block"
            >
              {t("list.actions")}
            </span>
          </div>
          {list.status === "loading" && (
            <p
              role="status"
              className="px-6 py-10 text-sm text-muted-foreground"
            >
              {t("list.loading")}
            </p>
          )}
          {list.status === "error" && (
            <Alert
              variant="destructive"
              className="mx-6 my-10 flex w-auto flex-wrap items-center gap-3"
            >
              <CircleAlert aria-hidden />
              <AlertTitle>{t("list.error")}</AlertTitle>
              <Button size="sm" onPress={list.refresh}>
                {t("list.retry")}
              </Button>
            </Alert>
          )}
          {list.status === "ready" &&
            list.events.length === 0 &&
            !hasFilters && (
              <div className="flex flex-col items-start gap-4 px-6 py-10">
                <p className="text-sm text-muted-foreground">
                  {t("list.empty")}
                </p>
                <CreateEventForm
                  tenantId={tenantId}
                  onCreated={handleCreated}
                />
              </div>
            )}
          {list.status === "ready" &&
            (list.events.length > 0 || hasFilters) &&
            visibleEvents.length === 0 && (
              <div className="flex flex-col items-start gap-4 px-6 py-10">
                <p className="text-sm text-muted-foreground">
                  {t("list.noResults")}
                </p>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onPress={resetFilters}
                >
                  {t("list.clearConditions")}
                </Button>
              </div>
            )}
          {list.status === "ready" && visibleEvents.length > 0 && (
            <ul className="divide-y divide-border">
              {visibleEvents.map((event) => (
                <li
                  key={event.eventId}
                  className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-4 gap-y-2 px-4 py-2 transition-colors duration-150 focus-within:bg-muted/50 hover:bg-muted/50 sm:px-6 md:min-h-16 md:grid-cols-[minmax(0,1fr)_8rem_10rem]"
                >
                  <div className="col-span-2 min-w-0 md:col-span-1">
                    {canAssignSelf && event.assigned === false ? (
                      <span
                        title={event.name}
                        className="block truncate text-sm leading-5 font-medium"
                      >
                        {event.name}
                      </span>
                    ) : (
                      <Link
                        href={managementPath(event.eventId)}
                        onPress={rememberList}
                        className="block min-w-0 rounded-sm text-sm leading-5 font-medium underline-offset-4 hover:bg-accent hover:text-accent-foreground hover:underline focus-visible:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <span title={event.name} className="block truncate">
                          {event.name}
                        </span>
                      </Link>
                    )}
                    <EventSchedule
                      event={event}
                      className="truncate text-xs text-muted-foreground"
                    />
                    <EventId id={event.eventId} name={event.name} />
                  </div>
                  <div className="min-w-0">
                    <span className="sr-only">{t("list.state")}: </span>
                    <EventStatusControl
                      event={event}
                      onChanged={(updated) => {
                        setNotice(
                          t("transition.success", {
                            name: updated.name,
                            status: t(`status.${updated.status}`),
                          }),
                        );
                        list.refresh();
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-2 lg:grid-cols-[minmax(0,1fr)_2.5rem]">
                    {canAssignSelf && event.assigned === false ? (
                      <AssignSelfButton
                        event={event}
                        onAssigned={rememberList}
                      />
                    ) : (
                      <Link
                        href={managementPath(event.eventId)}
                        onPress={rememberList}
                        variant="outline"
                        size="sm"
                        className="min-h-11 w-full px-2 lg:min-h-8 lg:text-xs"
                      >
                        {t("list.open")}
                      </Link>
                    )}
                    {ARCHIVABLE_STATUSES.has(event.status) ? (
                      <div className="justify-self-end">
                        <ArchiveEventDialog
                          event={event}
                          actionsLabel={t("list.moreActions", {
                            name: event.name,
                          })}
                          onArchived={() => {
                            setNotice(
                              t("archive.success", { name: event.name }),
                            );
                            list.refresh();
                          }}
                        />
                      </div>
                    ) : RESTORABLE_STATUSES.has(event.status) ? (
                      <RestoreEventButton
                        event={event}
                        onRestored={() => {
                          setNotice(t("restore.success", { name: event.name }));
                          list.refresh();
                        }}
                      />
                    ) : (
                      <span aria-hidden />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </ManagementMain>
    </>
  );
}
