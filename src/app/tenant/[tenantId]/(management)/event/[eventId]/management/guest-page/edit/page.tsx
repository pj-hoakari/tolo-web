import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { readStaffEventNavigationAccess } from "@/features/tenant/management/headerAccess";
import { guestPageEditPath } from "@/features/tenant/management/routes";
import { GuestPageEditor } from "@/features/tenant/management/settings/GuestPageEditor";
import { getTenantName } from "@/features/tenant/management/tenantName";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function TenantGuestPageEdit({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(guestPageEditPath(eventId));
  const [t, access, tenantName] = await Promise.all([
    getTranslations("Management"),
    readStaffEventNavigationAccess(eventId),
    getTenantName(tenantId),
  ]);
  if (!access.canViewObservationDevices) notFound();

  return (
    <div className="flex w-full flex-col">
      <ManagementPageHeading title={t("guestPageEditTitle", { tenantName })} />
      <ManagementMain className="w-full px-4 pb-6">
        <GuestPageEditor key={eventId} eventId={eventId} />
      </ManagementMain>
    </div>
  );
}
