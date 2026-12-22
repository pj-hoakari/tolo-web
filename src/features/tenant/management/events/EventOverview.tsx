"use client";

import { ArrowRight, Radio, TriangleAlert, Users, Wifi } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/components/ui/link";
import { observationPath } from "@/features/tenant/observation/routes";
import { useEdgeDevices } from "@/features/tenant/webrtc/hooks/useEdgeDevices";
import { useTenantMembers } from "../members/useTenantMembers";

function StaffCount({
  tenantId,
  eventId,
}: {
  tenantId: string;
  eventId: string;
}) {
  const t = useTranslations("TenantManagement.eventWorkspace");
  const { members } = useTenantMembers(tenantId, false);
  const count =
    members.status === "ready"
      ? members.value.filter((member) =>
          member.eventRoles.some((role) => role.eventId === eventId),
        ).length
      : null;
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-xl border bg-card px-2 py-3 sm:p-5">
      <dt className="flex items-center gap-1 text-xs font-medium wrap-anywhere sm:gap-2 sm:text-sm">
        <Users aria-hidden className="size-4 shrink-0 max-[390px]:hidden" />
        {t("staffCount")}
      </dt>
      <dd className="mt-2 text-xl font-bold wrap-anywhere tabular-nums sm:text-3xl">
        {count === null ? (
          members.status === "error" ? (
            <span className="text-xs">{t("loadFailed")}</span>
          ) : (
            "…"
          )
        ) : (
          t("people", { count })
        )}
      </dd>
    </div>
  );
}

export function EventOverview({
  tenantId,
  eventId,
  canReadMembers,
}: {
  tenantId: string;
  eventId: string;
  canReadMembers: boolean;
}) {
  const t = useTranslations("TenantManagement.eventWorkspace");
  const { edges, status } = useEdgeDevices({ eventId, intervalMs: 30000 });
  const ready = status === "ready";
  const total = edges.length;
  const online = edges.filter((edge) => edge.online === true).length;
  const offline = edges.filter((edge) => edge.online === false).length;
  const unknown = total - online - offline;
  const percent =
    total > 0 && unknown === 0 ? Math.round((online / total) * 100) : null;
  const pending =
    status === "error" ? (
      <span className="text-xs">{t("loadFailed")}</span>
    ) : (
      "…"
    );
  return (
    <>
      <dl
        className={`grid gap-2 sm:gap-4 ${canReadMembers ? "grid-cols-3" : "grid-cols-2"}`}
      >
        {canReadMembers && <StaffCount tenantId={tenantId} eventId={eventId} />}
        <div className="flex min-w-0 flex-col justify-between rounded-xl border bg-card px-2 py-3 sm:p-5">
          <dt className="flex items-center gap-1 text-xs font-medium wrap-anywhere sm:gap-2 sm:text-sm">
            <Radio aria-hidden className="size-4 shrink-0 max-[390px]:hidden" />
            {t("devices")}
          </dt>
          <dd className="mt-2 text-xl font-bold wrap-anywhere tabular-nums sm:text-3xl">
            {ready ? t("units", { count: total }) : pending}
          </dd>
        </div>
        <div className="relative flex min-w-0 flex-col justify-between rounded-xl border bg-card px-2 py-3 sm:p-5">
          <dt className="flex items-center gap-1 text-xs font-medium wrap-anywhere sm:gap-2 sm:text-sm">
            <Wifi
              aria-hidden
              className="size-4 shrink-0 text-emerald-600 max-[390px]:hidden"
            />
            {t("online")}
          </dt>
          <dd className="mt-2 text-xl font-bold wrap-anywhere tabular-nums sm:text-3xl lg:pr-16">
            {ready && total === 0 ? (
              "—"
            ) : ready ? (
              <>
                {online}
                <span className="text-sm font-medium text-muted-foreground sm:text-xl">
                  {" "}
                  / {total}
                </span>
              </>
            ) : (
              pending
            )}
            {ready && percent !== null && (
              <span
                aria-hidden
                className="absolute top-1/2 right-5 hidden size-16 -translate-y-1/2 place-items-center rounded-full lg:grid"
                style={{
                  background: `conic-gradient(var(--color-emerald-500) ${percent}%,var(--muted) 0)`,
                }}
              >
                <span className="grid size-13 place-items-center rounded-full bg-card text-sm">
                  {percent}%
                </span>
              </span>
            )}
          </dd>
        </div>
      </dl>
      {ready && (offline > 0 || unknown > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 rounded-lg border border-amber-300 bg-amber-50 px-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
          <div
            role="status"
            className="flex min-w-0 flex-1 basis-40 items-center gap-2 py-2"
          >
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            <span className="wrap-anywhere">
              {offline > 0 && t("offline", { count: offline })}{" "}
              {unknown > 0 && t("unknown", { count: unknown })}
            </span>
          </div>
          <Link
            href={observationPath(encodeURIComponent(eventId))}
            className="ml-auto flex min-h-11 items-center gap-1 font-medium underline underline-offset-4"
          >
            {t("check")}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      )}
    </>
  );
}
