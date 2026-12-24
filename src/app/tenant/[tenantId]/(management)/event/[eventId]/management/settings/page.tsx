import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { EventDetailsSection } from "@/features/tenant/management/events/EventDetailsSection";
import { readStaffEventNavigationAccess } from "@/features/tenant/management/headerAccess";
import { eventSettingsPath } from "@/features/tenant/management/routes";
import { ObservationSettingsSection } from "@/features/tenant/management/settings/ObservationSettingsSection";
import { getTenantName } from "@/features/tenant/management/tenantName";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function EventSettings({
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
    <div className="flex flex-col">
      <ManagementPageHeading
        title={t("title", { tenantName })}
        className="mx-auto w-full max-w-3xl sm:px-4"
      />
      <ManagementMain className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4">
        {access.canEditGuideMap && (
          <EventDetailsSection
            key={eventId}
            tenantId={tenantId}
            eventId={eventId}
          />
        )}
        <ObservationSettingsSection key={eventId} eventId={eventId} />
      </ManagementMain>
    </div>
  );
}
