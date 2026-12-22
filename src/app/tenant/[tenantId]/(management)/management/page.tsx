import { TenantEvents } from "@/features/tenant/management/events/TenantEvents";
import { readTenantMemberAccess } from "@/features/tenant/management/headerAccess";
import { eventListPath } from "@/features/tenant/management/routes";
import { getTenantName } from "@/features/tenant/management/tenantName";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";

import { requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function TenantEventManagement({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  await requireStaff(eventListPath);
  const { tenantId } = await params;
  const [members, tenantName] = await Promise.all([
    readTenantMemberAccess(),
    getTenantName(tenantId),
  ]);
  return (
    <TenantEvents
      tenantId={tenantId}
      tenantName={tenantName}
      canReadMembers={members.canRead}
      canAssignSelf={members.canWrite}
    />
  );
}
