import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/components/ui/link";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { GraphViewer } from "@/features/tenant/management/graph";
import { readStaffEventNavigationAccess } from "@/features/tenant/management/headerAccess";
import {
  eventSettingsPath,
  graphEditPath,
  guestPageEditPath,
} from "@/features/tenant/management/routes";
import { ObservationSettingsSection } from "@/features/tenant/management/settings/ObservationSettingsSection";
import { getTenantName } from "@/features/tenant/management/tenantName";
import { observationPath } from "@/features/tenant/observation/routes";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function TenantManagement({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(eventSettingsPath(eventId));
  const [t, access, tenantName] = await Promise.all([
    getTranslations("Management"),
    readStaffEventNavigationAccess(eventId),
    getTenantName(tenantId),
  ]);
  if (!access.canViewObservationDevices) notFound();

  return (
    <div data-management-canvas="desktop" className="flex min-h-0 flex-col">
      <ManagementPageHeading
        title={t("title", { tenantName })}
        navigation={
          <>
            <Link href={guestPageEditPath(eventId)} variant="ghost" size="sm">
              {t("guestPageEditLink")}
            </Link>
            <Link href={observationPath(eventId)} variant="ghost" size="sm">
              {t("observationDevicesLink")}
            </Link>
          </>
        }
      />
      <ManagementMain className="flex min-h-0 w-full flex-1 flex-col gap-2 px-4 py-2 md:px-2">
        <ObservationSettingsSection key={eventId} eventId={eventId} />
        <div className="min-h-0 w-full flex-1 overflow-hidden rounded-lg border border-border bg-background max-md:h-[80dvh] max-md:flex-none">
          <GraphViewer
            tenantId={tenantId}
            eventId={eventId}
            editHref={graphEditPath(eventId)}
          />
        </div>
      </ManagementMain>
    </div>
  );
}
