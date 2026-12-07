export default async function TenantTop({
  params,
}: {
  params: Promise<{ tenantId: string }>;
}) {
  const { tenantId } = await params;

  return (
    <div className="p-4">
      <h1>Tenant Top</h1>
      <p>Tenant ID: {tenantId}</p>
    </div>
  );
}
