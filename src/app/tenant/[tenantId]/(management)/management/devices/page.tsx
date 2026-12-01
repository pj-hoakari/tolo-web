import { getTranslations } from "next-intl/server";
import { ManagementBreadcrumb } from "@/features/tenant/management/components/ManagementBreadcrumb";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { DeviceEventList } from "@/features/tenant/management/events/DeviceEventList";
import { tenantDevicesPath } from "@/features/tenant/management/routes";
import { requireStaff } from "@/server/auth";

export default async function TenantDevices({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  await requireStaff(tenantDevicesPath);
  const [{ tenantId }, t] = await Promise.all([
    params,
    getTranslations("TenantManagement"),
  ]);
  const title = t("overview.devicesLink");

  return (
    <ManagementMain className="mx-auto w-full max-w-3xl px-4 py-5 sm:px-6">
      <ManagementBreadcrumb
        label={t("overview.breadcrumb")}
        workspace={t("overview.workspace")}
        tenantTitle={t("overview.title")}
        current={title}
      />
      <h1 className="mt-3 text-2xl font-bold">{title}</h1>
      <section aria-labelledby="device-events-heading" className="mt-6">
        <h2 id="device-events-heading" className="mb-3 text-lg font-semibold">
          {t("overview.chooseDeviceEvent")}
        </h2>
        <DeviceEventList tenantId={tenantId} />
      </section>
    </ManagementMain>
  );
}
