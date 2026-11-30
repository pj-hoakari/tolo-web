import { getTranslations } from "next-intl/server";
import { ObservationConnectionNotice } from "@/components/pwa/staff-online-boundary";
import { StaffStorageProvider } from "@/components/pwa/staff-storage-provider";
import { Link } from "@/components/ui/link";
import { ManagementPageHeading } from "@/features/tenant/management/components/ManagementPageHeading";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { readStaffEventNavigationAccess } from "@/features/tenant/management/headerAccess";
import { CrowdDetection } from "@/features/tenant/observation/components/CrowdDetection";
import { ObservationSoftLock } from "@/features/tenant/observation/components/ObservationSoftLock";
import { ScreenWakeControl } from "@/features/tenant/observation/components/ScreenWakeControl";
import { ScreenWakeProvider } from "@/features/tenant/observation/components/ScreenWakeProvider";
import {
  observationDevicePath,
  observationPath,
} from "@/features/tenant/observation/routes";
import { machineSessionPath } from "@/features/tenant/webrtc/utils/cameraConnection";
import { getPwaMetadata } from "@/lib/pwa/manifest";
import { createStaffStorageScope } from "@/lib/pwa/staff-storage";
import { getViewer } from "@/server/auth";
import { authMockingEnabled } from "@/server/auth/mocking";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ tenantId: string; eventId: string; edgeDeviceId: string }>;
}) {
  const { eventId, edgeDeviceId } = await params;
  return getPwaMetadata(
    observationDevicePath(
      encodeURIComponent(eventId),
      encodeURIComponent(edgeDeviceId),
    ),
  );
}

export default async function TenantObservation({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; eventId: string; edgeDeviceId: string }>;
  searchParams: Promise<{
    camera?: string | string[];
    machineSession?: string | string[];
  }>;
}) {
  const { tenantId, eventId, edgeDeviceId } = await params;
  const query = await searchParams;
  const requestedCamera = query.camera;
  const machineFailed =
    query.machineSession === "failed" ||
    query.machineSession === "login_required";
  const requestedCameraId =
    typeof requestedCamera === "string" &&
    /^[0-9a-f]{16}$/.test(requestedCamera)
      ? requestedCamera
      : undefined;
  const t = await getTranslations("Observation");
  const viewer = await getViewer();
  const access =
    viewer.type === "staff"
      ? await readStaffEventNavigationAccess(eventId)
      : null;
  const authMocking = authMockingEnabled();
  const canReport =
    authMocking ||
    (viewer.type === "machine" &&
      viewer.eventId === eventId &&
      viewer.edgeDeviceId === edgeDeviceId) ||
    process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

  return (
    <StaffStorageProvider scope={createStaffStorageScope(tenantId, viewer)}>
      <ScreenWakeProvider>
        <ObservationSoftLock
          tenantId={tenantId}
          eventId={eventId}
          notice={<ObservationConnectionNotice />}
        >
          <div className="flex w-full flex-col">
            <ManagementPageHeading
              title={t("title", { tenantId })}
              navigation={
                access?.canViewObservationDevices ? (
                  <Link
                    href={observationPath(eventId)}
                    variant="ghost"
                    size="sm"
                  >
                    {t("observationDevicesBackLink")}
                  </Link>
                ) : undefined
              }
            />
            <ManagementMain className="flex w-full flex-col items-center gap-4">
              {machineFailed && (
                <div role="alert" className="flex flex-col items-center gap-2">
                  <p>{t("machineSessionFailed")}</p>
                  <Link
                    variant="outline"
                    href={machineSessionPath({
                      eventId,
                      pageEdgeDeviceId: edgeDeviceId,
                      returnPath: observationDevicePath(eventId, edgeDeviceId),
                    })}
                  >
                    {t("machineSessionRetry")}
                  </Link>
                </div>
              )}
              <ScreenWakeControl />
              {viewer.type === "staff" && !machineFailed && !authMocking && (
                <Link
                  variant="default"
                  href={machineSessionPath({
                    eventId,
                    pageEdgeDeviceId: edgeDeviceId,
                    returnPath: observationDevicePath(eventId, edgeDeviceId),
                  })}
                >
                  {t("controls.observeOnThisDevice")}
                </Link>
              )}
              <CrowdDetection
                canReport={canReport}
                tenantId={tenantId}
                eventId={eventId}
                edgeDeviceId={edgeDeviceId}
                requestedCameraId={requestedCameraId}
              />
            </ManagementMain>
          </div>
        </ObservationSoftLock>
      </ScreenWakeProvider>
    </StaffStorageProvider>
  );
}
