import { CalendarDays, Radio, Users } from "lucide-react";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Link } from "@/components/ui/link";
import { ManagementBreadcrumb } from "@/features/tenant/management/components/ManagementBreadcrumb";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { readTenantMemberAccess } from "@/features/tenant/management/headerAccess";
import {
  eventListPath,
  tenantDevicesPath,
  tenantManagementPath,
  tenantMembersPath,
} from "@/features/tenant/management/routes";
import { resolveTenant } from "@/lib/control/tenant";
import { requireStaff } from "@/server/auth";

export default async function TenantOverview({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  await requireStaff(tenantManagementPath);
  const [{ tenantId }, requestHeaders, t, access] = await Promise.all([
    params,
    headers(),
    getTranslations("TenantManagement"),
    readTenantMemberAccess(),
  ]);
  const tenant = resolveTenant(requestHeaders.get("host") ?? "");
  const subdomain = tenant.type === "tenant" ? tenant.subdomain : undefined;

  return (
    <ManagementMain className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6">
      <ManagementBreadcrumb
        label={t("overview.breadcrumb")}
        workspace={t("overview.workspace")}
        tenantTitle={t("overview.title")}
      />
      <h1 className="mt-3 text-2xl font-bold">{t("overview.title")}</h1>
      <dl className="my-6 grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2">
        {subdomain && (
          <div className="min-w-0">
            <dt className="text-sm text-muted-foreground">
              {t("overview.subdomain")}
            </dt>
            <dd className="font-medium wrap-anywhere">{subdomain}</dd>
          </div>
        )}
        <div className="min-w-0">
          <dt className="text-sm text-muted-foreground">
            {t("overview.tenantId")}
          </dt>
          <dd className="font-medium wrap-anywhere">{tenantId}</dd>
        </div>
      </dl>
      <section aria-labelledby="tenant-management-functions">
        <h2 id="tenant-management-functions" className="text-lg font-semibold">
          {t("overview.functions")}
        </h2>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href={eventListPath}
            variant="outline"
            size="lg"
            className="gap-2"
          >
            <CalendarDays aria-hidden className="size-4 shrink-0" />
            {t("overview.eventsLink")}
          </Link>
          <Link
            href={tenantDevicesPath}
            variant="outline"
            size="lg"
            className="gap-2"
          >
            <Radio aria-hidden className="size-4 shrink-0" />
            {t("overview.devicesLink")}
          </Link>
          {access.canRead && (
            <Link
              href={tenantMembersPath}
              variant="outline"
              size="lg"
              className="gap-2"
            >
              <Users aria-hidden className="size-4 shrink-0" />
              {t("membersLink")}
            </Link>
          )}
        </div>
      </section>
    </ManagementMain>
  );
}
