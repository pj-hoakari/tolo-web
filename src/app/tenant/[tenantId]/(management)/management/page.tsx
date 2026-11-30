import { TenantEvents } from "@/features/tenant/management/events/TenantEvents";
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
  await requireStaff("/management");
  const { tenantId } = await params;
  return <TenantEvents tenantId={tenantId} />;
}
