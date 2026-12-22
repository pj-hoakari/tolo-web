import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FlowConsole } from "@/features/flowState/FlowConsole";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { readStaffEventNavigationAccess } from "@/features/tenant/management/headerAccess";
import { flowConsolePath } from "@/features/tenant/management/routes";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function EventFlowConsole({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(flowConsolePath(eventId));
  const [t, access] = await Promise.all([
    getTranslations("FlowConsole"),
    readStaffEventNavigationAccess(eventId),
  ]);
  if (!access.canViewObservationDevices) notFound();

  return (
    <div className="flex w-full flex-col">
      <ManagementPageHeading title={t("title")} />
      <ManagementMain className="flex w-full flex-col items-center gap-4 px-4 py-3 sm:px-10">
        <FlowConsole
          key={eventId}
          tenantId={tenantId}
          eventId={eventId}
          canOperate={access.canOperate}
        />
      </ManagementMain>
    </div>
  );
}
