import { TriangleAlert } from "lucide-react";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Link } from "@/components/ui/link";
import { AuthScreen } from "@/features/auth/AuthScreen";
import { LogoutButton } from "@/features/auth/LogoutButton";
import { eventListPath } from "@/features/tenant/management/routes";
import { observationDevicePath } from "@/features/tenant/observation/routes";
import { getViewer } from "@/server/auth";

export default async function MachineSession() {
  const viewer = await getViewer();
  if (viewer.type !== "machine") redirect(eventListPath);
  const t = await getTranslations("Auth.machineSession");

  return (
    <AuthScreen title={t("title")}>
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold">{t("description")}</p>
        <p>{t("howTo")}</p>
      </div>
      <Alert>
        <TriangleAlert />
        <AlertTitle>{t("logoutTitle")}</AlertTitle>
        <AlertDescription>{t("logoutDescription")}</AlertDescription>
      </Alert>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={observationDevicePath(viewer.eventId, viewer.edgeDeviceId)}
          variant="default"
        >
          {t("toObservation")}
        </Link>
        <LogoutButton />
      </div>
    </AuthScreen>
  );
}
