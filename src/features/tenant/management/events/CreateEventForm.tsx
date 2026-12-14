"use client";

import { Plus } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { EventDetailsFields } from "./EventDetailsFields";
import { EVENT_ERROR_MESSAGES } from "./errorMessages";
import {
  canSubmitEventDetails,
  EMPTY_EVENT_DETAILS,
  toEventDetailsInput,
} from "./eventDetails";
import type { TenantEvent } from "./type";

type Props = {
  tenantId: string;
  onCreated: (event: TenantEvent) => void;
  triggerClassName?: string;
};

export function CreateEventForm({
  tenantId,
  onCreated,
  triggerClassName,
}: Props) {
  const t = useTranslations("TenantManagement.create");
  const tError = useTranslations("TenantManagement");
  const [values, setValues] = useState(EMPTY_EVENT_DETAILS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || !canSubmitEventDetails(values)) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await orpc.tenant.createEvent({
        tenantId,
        ...toEventDetailsInput(values),
      });
      setValues(EMPTY_EVENT_DETAILS);
      setOpen(false);
      onCreated(created);
    } catch (err) {
      setError(tError(errorMessageKey(err, EVENT_ERROR_MESSAGES.create)));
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
          setValues(EMPTY_EVENT_DETAILS);
          setError(null);
        }
      }}
    >
      <Button className={cn("min-h-11 gap-2 lg:min-h-10", triggerClassName)}>
        <Plus aria-hidden className="size-4" />
        {t("open")}
      </Button>
      <Dialog
        isDismissable={!submitting}
        isKeyboardDismissDisabled={submitting}
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>{t("open")}</DialogTitle>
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
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              isDisabled={submitting || !canSubmitEventDetails(values)}
            >
              {t("submit")}
            </Button>
          </div>
        </form>
      </Dialog>
    </DialogTrigger>
  );
}
