import type { ReactNode } from "react";
import { ManagementHeader } from "@/features/tenant/management/components/ManagementHeader";
import { ManagementOnlineBoundary } from "@/features/tenant/management/components/ManagementPwa";
import { ManagementShell } from "@/features/tenant/management/components/ManagementShell";
import { getViewer } from "@/server/auth";

export default async function ManagementLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ tenantId: string }>;
}) {
  const [{ tenantId }, viewer] = await Promise.all([params, getViewer()]);

  return (
    <ManagementOnlineBoundary>
      <ManagementShell
        header={
          <ManagementHeader
            tenantId={tenantId}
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
