"use client";

import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { observationDevicePath } from "@/features/tenant/observation/routes";
import { ObservationPageUrlField } from "./ObservationPageUrlField";

type Props = {
  eventId: string;
  edgeDeviceId: string;
  name: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export function ObservationPageUrlDialog({
  eventId,
  edgeDeviceId,
  name,
  isOpen,
  onOpenChange,
}: Props) {
  const t = useTranslations("Webrtc.aliveEdges");

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange}>
      {() => (
        <>
          <DialogHeader>
            <DialogTitle>{t("observationPageUrl")}</DialogTitle>
            <DialogDescription>
              {t("observationPageUrlDescription", { name })}
            </DialogDescription>
          </DialogHeader>
          <ObservationPageUrlField
            url={
              new URL(
                observationDevicePath(eventId, edgeDeviceId),
                window.location.origin,
              ).href
            }
          />
        </>
      )}
    </Dialog>
  );
}
