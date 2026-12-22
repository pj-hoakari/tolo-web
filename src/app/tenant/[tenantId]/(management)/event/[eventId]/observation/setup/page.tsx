import { getTranslations } from "next-intl/server";
import { Link } from "@/components/ui/link";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { observationPath } from "@/features/tenant/observation/routes";
import { DeviceSetupWizard } from "@/features/tenant/webrtc/components/DeviceSetupWizard";
import {
  deviceSetupPath,
  readDeviceSetup,
} from "@/features/tenant/webrtc/utils/deviceSetup";
import { getStaffPwaMetadata } from "@/lib/pwa/staff-manifest";
import { requireStaff } from "@/server/auth";
import { authMockingEnabled } from "@/server/auth/mocking";

export function generateMetadata() {
  return getStaffPwaMetadata();
}

export default async function TenantObservationSetup({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; eventId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { eventId } = await params;
  const search = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) =>
      typeof value === "string" ? [[key, value]] : [],
    ),
  );
  await requireStaff(deviceSetupPath(eventId, readDeviceSetup(search)));
  const t = await getTranslations("ObservationSetup");

  return (
    <div className="flex w-full flex-col">
      <ManagementPageHeading
        title={t("title")}
        navigation={
          <Link href={observationPath(eventId)} variant="ghost" size="sm">
            {t("close")}
          </Link>
        }
      />
      <ManagementMain className="flex w-full flex-col items-center px-4 py-3 sm:px-10">
        <DeviceSetupWizard
          eventId={eventId}
          authMocking={authMockingEnabled()}
        />
      </ManagementMain>
    </div>
  );
}
