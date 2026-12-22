import type { ReactNode } from "react";
import { ManagementHeader } from "@/features/tenant/management/components/ManagementHeader";
import { ManagementOnlineBoundary } from "@/features/tenant/management/components/ManagementPwa";
import { ManagementShell } from "@/features/tenant/management/components/ManagementShell";
import { getTenantName } from "@/features/tenant/management/tenantName";
import { getViewer } from "@/server/auth";

export default async function ManagementLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ tenantId: string }>;
}) {
  const { tenantId } = await params;
  const [viewer, tenantName] = await Promise.all([
    getViewer(),
    getTenantName(tenantId),
  ]);

  return (
    <ManagementOnlineBoundary>
      <ManagementShell
        header={
          <ManagementHeader
            tenantId={tenantId}
            tenantName={tenantName}
            staff={viewer.type === "staff"}
            logout={viewer.type !== "anonymous"}
          />
        }
      >
        {children}
      </ManagementShell>
    </ManagementOnlineBoundary>
  );
}
