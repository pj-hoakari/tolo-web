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
} from "@/features/tenant/management/routes";
import { GuestPageSettingsSection } from "@/features/tenant/management/settings/GuestPageSettingsSection";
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
          <Link href={observationPath(eventId)} variant="ghost" size="sm">
            {t("observationDevicesLink")}
          </Link>
        }
      />
      <ManagementMain className="flex min-h-0 w-full flex-1 flex-col gap-2 px-4 py-2 md:px-2">
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          <ObservationSettingsSection key={eventId} eventId={eventId} />
          <div className="lg:min-h-80 lg:overflow-y-auto lg:contain-size">
            <GuestPageSettingsSection
              key={`guest-${eventId}`}
              eventId={eventId}
            />
          </div>
        </div>
        <div className="min-h-0 w-full flex-1 overflow-hidden rounded-lg border border-border bg-background max-lg:h-[80dvh] max-lg:flex-none">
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
