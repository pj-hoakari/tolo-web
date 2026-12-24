import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { readStaffEventNavigationAccess } from "@/features/tenant/management/headerAccess";
import { QrLocations } from "@/features/tenant/management/qrLocations/QrLocations";
import { qrLocationsPath } from "@/features/tenant/management/routes";
import { getTenantName } from "@/features/tenant/management/tenantName";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function EventQrLocations({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(qrLocationsPath(eventId));
  const [t, access, tenantName] = await Promise.all([
    getTranslations("QrLocations"),
    readStaffEventNavigationAccess(eventId),
    getTenantName(tenantId),
  ]);
  if (!access.canViewObservationDevices) notFound();

  return (
    <div className="flex flex-col">
      <ManagementPageHeading
        title={t("pageTitle", { tenantName })}
        className="mx-auto w-full max-w-3xl sm:px-4"
      />
      <ManagementMain className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4">
        <QrLocations
          key={eventId}
          tenantId={tenantId}
          eventId={eventId}
          canEdit={access.canEditGuideMap}
        />
      </ManagementMain>
    </div>
  );
}
