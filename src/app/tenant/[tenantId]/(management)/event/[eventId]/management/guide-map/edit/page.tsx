import { getTranslations } from "next-intl/server";
import { StaffStorageProvider } from "@/components/pwa/staff-storage-provider";
import {
  GuideMapStudio,
  GuideMapStudioTitle,
  guideMapEditPath,
} from "@/features/guide-map-studio";
import { ManagementBackLink } from "@/features/tenant/management/components/ManagementBackLink";
import { ManagementNavigation } from "@/features/tenant/management/components/ManagementShell";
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
  const [t, viewer] = await Promise.all([
    getTranslations("Management"),
    getViewer(),
  ]);

  return (
    <StaffStorageProvider scope={createStaffStorageScope(tenantId, viewer)}>
      <div data-management-canvas className="min-h-0">
        <GuideMapStudio
          eventId={eventId}
          leading={
            <>
              <ManagementNavigation aria-label={t("backLink")}>
                <ManagementBackLink eventId={eventId} />
              </ManagementNavigation>
              {/* 見出しは画面には出さない（地図を広く使う）。読み上げでこのページが何かが分かるように残す */}
              <h2 className="sr-only">
                <GuideMapStudioTitle />
              </h2>
            </>
          }
        />
      </div>
    </StaffStorageProvider>
  );
}
