import { getTranslations } from "next-intl/server";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { GraphEditor } from "@/features/tenant/management/graph";
import { readStaffEventNavigationAccess } from "@/features/tenant/management/headerAccess";
import { graphEditPath } from "@/features/tenant/management/routes";
import { getTenantName } from "@/features/tenant/management/tenantName";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function TenantGraphEdit({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(graphEditPath(eventId));
  const [t, access, tenantName] = await Promise.all([
    getTranslations("Management"),
    readStaffEventNavigationAccess(eventId),
    getTenantName(tenantId),
  ]);

  return (
    <div data-management-canvas className="flex min-h-0 flex-col">
      <ManagementPageHeading
        title={t("graphEditTitle", { tenantName })}
        className="py-1"
      />
      <ManagementMain className="flex min-h-0 w-full flex-1 flex-col items-start gap-1 px-2 pb-2">
        <div className="w-full grow overflow-hidden rounded-lg border border-border bg-background">
          <GraphEditor
            key={eventId}
            tenantId={tenantId}
            eventId={eventId}
            canPublish={access.canEditGuideMap}
          />
        </div>
      </ManagementMain>
    </div>
  );
}
