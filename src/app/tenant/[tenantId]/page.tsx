import { getTenantName } from "@/features/tenant/management/tenantName";

export default async function TenantTop({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  const { tenantId } = await params;
  const tenantName = await getTenantName(tenantId);

  return (
    <div className="p-4">
      <h1>Tenant Top</h1>
      <p>{tenantName}</p>
    </div>
  );
}
