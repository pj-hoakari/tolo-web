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
import { ObservationSettingsFields } from "../settings/ObservationSettingsFields";
import {
  parseObservationSettingsDraft,
  toObservationSettingsDraft,
} from "../settings/observationSettingsDraft";
import { UNSET_OBSERVATION_SETTINGS } from "../settings/type";
import { EventDetailsFields } from "./EventDetailsFields";
import { EVENT_ERROR_MESSAGES } from "./errorMessages";
import {
  canSubmitEventDetails,
  EMPTY_EVENT_DETAILS,
  toEventDetailsInput,
} from "./eventDetails";
import type { TenantEvent } from "./type";

const EMPTY_OBSERVATION = toObservationSettingsDraft(
  UNSET_OBSERVATION_SETTINGS,
);

type Props = {
  tenantId: string;
  onCreated: (event: TenantEvent, settingsSaved: boolean) => void;
  triggerClassName?: string;
};

export function CreateEventForm({
  tenantId,
  onCreated,
  triggerClassName,
}: Props) {
  const t = useTranslations("TenantManagement.create");
  const tError = useTranslations("TenantManagement");
  const [step, setStep] = useState<"details" | "observation">("details");
  const [values, setValues] = useState(EMPTY_EVENT_DETAILS);
  const [observation, setObservation] = useState(EMPTY_OBSERVATION);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const settings = parseObservationSettingsDraft(observation);

  function reset() {
    setStep("details");
    setValues(EMPTY_EVENT_DETAILS);
    setObservation(EMPTY_OBSERVATION);
    setError(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || !canSubmitEventDetails(values)) return;
    if (step === "details") {
      setStep("observation");
      return;
    }
    if (settings === null) return;
    setSubmitting(true);
    setError(null);
    let created: TenantEvent;
    try {
      created = await orpc.tenant.createEvent({
        tenantId,
        ...toEventDetailsInput(values),
      });
    } catch (err) {
      setError(tError(errorMessageKey(err, EVENT_ERROR_MESSAGES.create)));
      setSubmitting(false);
      return;
    }
    const settingsSaved = await orpc.observation
      .updateSettings({ eventId: created.eventId, ...settings })
      .then(
        () => true,
        () => false,
      );
    reset();
    setSubmitting(false);
    setOpen(false);
    onCreated(created, settingsSaved);
  }

  return (
    <DialogTrigger
      isOpen={open}
      onOpenChange={(value) => {
        if (submitting) return;
        setOpen(value);
        if (value) reset();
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
          <h3 className="text-sm font-semibold text-muted-foreground">
            {step === "details" ? t("stepDetails") : t("stepObservation")}
          </h3>
          {step === "details" ? (
            <EventDetailsFields
              values={values}
              onChange={setValues}
              isDisabled={submitting}
            />
          ) : (
            <ObservationSettingsFields
              values={observation}
              onChange={setObservation}
              isDisabled={submitting}
            />
          )}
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
            {step === "details" ? (
              <Button type="submit" isDisabled={!canSubmitEventDetails(values)}>
                {t("next")}
              </Button>
            ) : (
              <>
                <Button
                  variant="outline"
                  onPress={() => setStep("details")}
                  isDisabled={submitting}
                >
                  {t("back")}
                </Button>
                <Button
                  type="submit"
                  isDisabled={submitting || settings === null}
                >
                  {t("submit")}
                </Button>
              </>
            )}
          </div>
        </form>
      </Dialog>
    </DialogTrigger>
  );
}
