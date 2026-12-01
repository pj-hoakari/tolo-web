import { TenantEvents } from "@/features/tenant/management/events/TenantEvents";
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
  const { tenantId } = await params;
  return <TenantEvents tenantId={tenantId} />;
}
