import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import {
  readStaffEventNavigationAccess,
  readTenantMemberAccess,
} from "@/features/tenant/management/headerAccess";
import { EventStaff } from "@/features/tenant/management/members/EventStaff";
import { eventMembersPath } from "@/features/tenant/management/routes";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { getViewer, requireStaff } from "@/server/auth";

export const generateMetadata = () => getStaffPwaMetadata();

export default async function EventMembers({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(eventMembersPath(encodeURIComponent(eventId)));
  const [eventAccess, memberAccess, t, viewer] = await Promise.all([
    readStaffEventNavigationAccess(eventId),
    readTenantMemberAccess(),
    getTranslations("TenantManagement.eventWorkspace"),
    getViewer(),
  ]);
  if (
    viewer.type !== "staff" ||
    !eventAccess.canViewObservationDevices ||
    !memberAccess.canRead
  )
    notFound();

  return (
    <ManagementMain className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-5 sm:px-6">
      <h1 className="text-2xl font-bold">{t("staff")}</h1>
      <EventStaff
        key={eventId}
        tenantId={tenantId}
        eventId={eventId}
        canWrite={memberAccess.canWrite}
        viewerUserId={viewer.userId}
      />
    </ManagementMain>
  );
}
