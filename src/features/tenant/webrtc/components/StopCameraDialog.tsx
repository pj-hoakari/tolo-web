"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { type ErrorMessageKeys, errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";

type Stopping =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "failed"; message: string };

const STOP_ERRORS: ErrorMessageKeys<"stale" | "failed"> = {
  byCode: {
    NOT_FOUND: "stale",
    PRECONDITION_FAILED: "stale",
    FORBIDDEN: "stale",
  },
  fallback: "failed",
};

type Props = {
  eventId: string;
  edgeDeviceId: string;
  name: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onStopped: () => void;
};

export function StopCameraDialog({
  eventId,
  edgeDeviceId,
  name,
  isOpen,
  onOpenChange,
  onStopped,
}: Props) {
  const t = useTranslations("Webrtc.stopCamera");
  const [stopping, setStopping] = useState<Stopping>({ kind: "idle" });
  const submitting = stopping.kind === "submitting";

  async function stop(close: () => void) {
    setStopping({ kind: "submitting" });
    try {
      await orpc.camera.stopDeviceAuthorization({ eventId, edgeDeviceId });
      setStopping({ kind: "idle" });
      close();
      onStopped();
    } catch (err) {
      setStopping({
        kind: "failed",
        message: t(errorMessageKey(err, STOP_ERRORS)),
      });
    }
  }

  return (
    <AlertDialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) setStopping({ kind: "idle" });
        onOpenChange(open);
      }}
      isDismissable={!submitting}
    >
      {({ close }) => (
        <>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("description", { name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {stopping.kind === "failed" && (
            <p role="alert" className="text-sm text-destructive">
              {stopping.message}
            </p>
          )}
          <AlertDialogFooter>
            <Button variant="outline" onPress={close} isDisabled={submitting}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              onPress={() => stop(close)}
              isDisabled={submitting}
            >
              {t("confirm")}
            </Button>
          </AlertDialogFooter>
        </>
      )}
    </AlertDialog>
  );
}
