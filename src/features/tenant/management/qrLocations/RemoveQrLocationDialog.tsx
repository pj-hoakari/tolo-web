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
import { DialogTrigger } from "@/components/ui/dialog";
import {
  type GraphKey,
  type QrLocation,
  removeQrLocation,
} from "@/features/graph";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { QR_LOCATION_ERROR_MESSAGES } from "./errorMessages";

export function RemoveQrLocationDialog({
  graphKey,
  location,
  onRemoved,
}: {
  graphKey: GraphKey;
  location: QrLocation;
  onRemoved: () => void;
}) {
  const t = useTranslations("QrLocations");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(close: () => void) {
    setSubmitting(true);
    setError(null);
    try {
      await removeQrLocation(graphKey, location.qrLocationId);
      close();
      onRemoved();
    } catch (err) {
      setError(t(errorMessageKey(err, QR_LOCATION_ERROR_MESSAGES.remove)));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogTrigger onOpenChange={(open) => open && setError(null)}>
      <Button variant="outline" size="sm">
        {t("remove.button")}
      </Button>
      <AlertDialog
        isDismissable={!submitting}
        isKeyboardDismissDisabled={submitting}
      >
        {({ close }) => (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("remove.title")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("remove.description", { name: location.name })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <AlertDialogFooter>
              <Button variant="outline" onPress={close} isDisabled={submitting}>
                {t("cancel")}
              </Button>
              <Button
                variant="destructive"
                onPress={() => remove(close)}
                isDisabled={submitting}
              >
                {t("remove.confirm")}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialog>
    </DialogTrigger>
  );
}
