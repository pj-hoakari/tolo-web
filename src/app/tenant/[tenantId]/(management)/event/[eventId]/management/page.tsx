import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { EventWorkspace } from "@/features/tenant/management/events/EventWorkspace";
import {
  readStaffEventNavigationAccess,
  readTenantMemberAccess,
} from "@/features/tenant/management/headerAccess";
import { managementPath } from "@/features/tenant/management/routes";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";

export const generateMetadata = () => getStaffPwaMetadata();

export default async function EventManagement({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(managementPath(encodeURIComponent(eventId)));
  const access = await readStaffEventNavigationAccess(eventId);
  if (!access.canViewObservationDevices) notFound();

  const [t, members] = await Promise.all([
    getTranslations("TenantManagement"),
    readTenantMemberAccess(),
  ]);
  return (
    <ManagementMain className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6">
      <h1 className="mb-1 text-sm font-medium text-muted-foreground">
        {t("eventWorkspace.title")}
      </h1>
      <EventWorkspace
        key={eventId}
        tenantId={tenantId}
        eventId={eventId}
        canEdit={access.canEditGuideMap}
        canReadMembers={members.canRead}
      />
    </ManagementMain>
  );
}
