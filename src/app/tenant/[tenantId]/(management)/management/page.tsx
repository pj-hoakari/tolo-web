import { TenantEvents } from "@/features/tenant/management/events/TenantEvents";
import { readTenantMemberAccess } from "@/features/tenant/management/headerAccess";
import { eventListPath } from "@/features/tenant/management/routes";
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
  const [{ tenantId }, members] = await Promise.all([
    params,
    readTenantMemberAccess(),
  ]);
  return (
    <TenantEvents
      tenantId={tenantId}
      canReadMembers={members.canRead}
      canAssignSelf={members.canWrite}
    />
  );
}
