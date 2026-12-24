"use client";

import { useTranslations } from "next-intl";
import { IssuedUrlField } from "@/components/issued-url-field";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { observationDevicePath } from "@/features/tenant/observation/routes";

type Props = {
  eventId: string;
  edgeDeviceId: string;
  title: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export function ObservationPageUrlDialog({
  eventId,
  edgeDeviceId,
  title,
  isOpen,
  onOpenChange,
}: Props) {
  const t = useTranslations("Webrtc.aliveEdges");
  const tRegister = useTranslations("Webrtc.registerEdge");

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange}>
      {() => (
        <>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {t("observationPageUrlDescription")}
            </DialogDescription>
          </DialogHeader>
          <IssuedUrlField
            qrLabel={tRegister("qrLabel")}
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
