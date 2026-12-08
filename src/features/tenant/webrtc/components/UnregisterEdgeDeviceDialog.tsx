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

type Unregistration =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "failed"; message: string };

const UNREGISTER_ERRORS: ErrorMessageKeys<"stale" | "failed"> = {
  byCode: { NOT_FOUND: "stale", PRECONDITION_FAILED: "stale" },
  fallback: "failed",
};

type Props = {
  eventId: string;
  edgeDeviceId: string;
  name: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onUnregistered: () => void;
};

export function UnregisterEdgeDeviceDialog({
  eventId,
  edgeDeviceId,
  name,
  isOpen,
  onOpenChange,
  onUnregistered,
}: Props) {
  const t = useTranslations("Webrtc.unregisterEdge");
  const [unregistration, setUnregistration] = useState<Unregistration>({
    kind: "idle",
  });
  const submitting = unregistration.kind === "submitting";

  async function unregister(close: () => void) {
    setUnregistration({ kind: "submitting" });
    try {
      await orpc.observation.unregisterEdgeDevice({ eventId, edgeDeviceId });
      setUnregistration({ kind: "idle" });
      close();
      onUnregistered();
    } catch (err) {
      setUnregistration({
        kind: "failed",
        message: t(errorMessageKey(err, UNREGISTER_ERRORS)),
      });
    }
  }

  return (
    <AlertDialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) setUnregistration({ kind: "idle" });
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
          {unregistration.kind === "failed" && (
            <p role="alert" className="text-sm text-destructive">
              {unregistration.message}
            </p>
          )}
          <AlertDialogFooter>
            <Button variant="outline" onPress={close} isDisabled={submitting}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              onPress={() => unregister(close)}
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
