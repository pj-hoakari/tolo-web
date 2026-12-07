"use client";

import { Archive, Ellipsis } from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import { EVENT_ERROR_MESSAGES } from "./errorMessages";
import type { TenantEvent } from "./type";

type Props = {
  event: TenantEvent;
  onArchived: () => void;
  actionsLabel: string;
};

export function ArchiveEventDialog({ event, onArchived, actionsLabel }: Props) {
  const t = useTranslations("TenantManagement.archive");
  const tError = useTranslations("TenantManagement");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  async function archive(close: () => void) {
    setSubmitting(true);
    setError(null);
    try {
      await orpc.tenant.archiveEvent({ eventId: event.eventId });
      close();
      onArchived();
    } catch (err) {
      setError(tError(errorMessageKey(err, EVENT_ERROR_MESSAGES.archive)));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <DropdownMenuTrigger>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 lg:size-10"
          aria-label={actionsLabel}
        >
          <Ellipsis aria-hidden className="size-4" />
        </Button>
        <DropdownMenu placement="bottom end" aria-label={actionsLabel}>
          <DropdownMenuItem
            textValue={t("button")}
            onAction={() => {
              setError(null);
              setIsOpen(true);
            }}
          >
            <Archive aria-hidden className="size-4" />
            {t("button")}
          </DropdownMenuItem>
        </DropdownMenu>
      </DropdownMenuTrigger>
      <AlertDialog
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        isDismissable={!submitting}
        isKeyboardDismissDisabled={submitting}
      >
        {({ close }) => (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("title")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("description", { name: event.name })}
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
                onPress={() => archive(close)}
                isDisabled={submitting}
              >
                {t("confirm")}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialog>
    </>
  );
}
