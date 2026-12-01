import { getTranslations } from "next-intl/server";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { observationPath } from "@/features/tenant/observation/routes";
import { ConnectedEdges } from "@/features/tenant/webrtc/components/ConnectedEdges";
import { cameraConnectionNotice } from "@/features/tenant/webrtc/utils/cameraConnection";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function TenantObservationDevices({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
  searchParams: Promise<{ cameraConnection?: string | string[] }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(observationPath(eventId));
  const connectionNotice = cameraConnectionNotice(
    (await searchParams).cameraConnection,
  );
  const t = await getTranslations("ObservationDevices");

  return (
    <div className="flex w-full flex-col">
      <ManagementPageHeading title={t("title", { tenantId })} />
      <ManagementMain className="flex w-full flex-col items-center gap-4 px-4 py-3 sm:px-10">
        <ConnectedEdges
          tenantId={tenantId}
          eventId={eventId}
          connectionNotice={connectionNotice}
        />
      </ManagementMain>
    </div>
  );
}
