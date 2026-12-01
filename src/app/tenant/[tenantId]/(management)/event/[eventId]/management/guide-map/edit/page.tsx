import { StaffStorageProvider } from "@/components/pwa/staff-storage-provider";
import {
  GuideMapStudio,
  GuideMapStudioTitle,
  guideMapEditPath,
} from "@/features/guide-map-studio";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { createStaffStorageScope } from "@/lib/pwa/staff-storage";
import { getViewer, requireStaff } from "@/server/auth";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function TenantGuideMapEdit({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
}) {
  const { tenantId, eventId } = await params;
  await requireStaff(guideMapEditPath(eventId));
  const viewer = await getViewer();

  return (
    <StaffStorageProvider scope={createStaffStorageScope(tenantId, viewer)}>
      <div data-management-canvas className="min-h-0">
        <GuideMapStudio
          eventId={eventId}
          leading={
            <h2 className="min-w-0 truncate text-sm font-semibold">
              <GuideMapStudioTitle />
            </h2>
          }
        />
      </div>
    </StaffStorageProvider>
  );
}
