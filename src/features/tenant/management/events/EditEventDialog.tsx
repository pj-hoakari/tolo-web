"use client";

import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import { EventDetailsFields } from "./EventDetailsFields";
import { EVENT_ERROR_MESSAGES } from "./errorMessages";
import {
  canSubmitEventDetails,
  eventDetailsValues,
  toEventDetailsInput,
} from "./eventDetails";
import type { TenantEvent } from "./type";

export function EditEventDialog({
  event,
  onUpdated,
}: {
  event: TenantEvent;
  onUpdated: (event: TenantEvent) => void;
}) {
  const t = useTranslations("TenantManagement");
  const [values, setValues] = useState(() => eventDetailsValues(event));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || !canSubmitEventDetails(values)) return;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await orpc.tenant.updateEvent({
        eventId: event.eventId,
        ...toEventDetailsInput(values),
      });
      setOpen(false);
      onUpdated(updated);
    } catch (err) {
      setError(t(errorMessageKey(err, EVENT_ERROR_MESSAGES.edit)));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogTrigger
      isOpen={open}
      onOpenChange={(value) => {
        if (submitting) return;
        setOpen(value);
        if (value) {
          setValues(eventDetailsValues(event));
          setError(null);
        }
      }}
    >
      <Button
        variant="outline"
        size="sm"
        className="min-h-11 gap-2 lg:min-h-8"
        aria-label={t("edit.button", { name: event.name })}
      >
        <Pencil aria-hidden className="size-4" />
        {t("edit.open")}
      </Button>
      <Dialog
        isDismissable={!submitting}
        isKeyboardDismissDisabled={submitting}
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>{t("edit.title")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <EventDetailsFields
            values={values}
            onChange={setValues}
            isDisabled={submitting}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              onPress={() => setOpen(false)}
              isDisabled={submitting}
            >
              {t("edit.cancel")}
            </Button>
            <Button
              type="submit"
              isDisabled={submitting || !canSubmitEventDetails(values)}
            >
              {t("edit.submit")}
            </Button>
          </div>
        </form>
      </Dialog>
    </DialogTrigger>
  );
}
