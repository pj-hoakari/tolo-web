"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { useTenantEvents } from "./useTenantEvents";

type Save =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "failed"; message: string };

export function EventDetailsSection({
  tenantId,
  eventId,
}: {
  tenantId: string;
  eventId: string;
}) {
  const t = useTranslations("TenantManagement");
  const list = useTenantEvents(tenantId, true);
  const event = list.events?.find((item) => item.eventId === eventId);
  if (list.status === "ready" && (!event || event.status === "archived"))
    return null;
  return (
    <section
      aria-labelledby="event-details-heading"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <h3 id="event-details-heading" className="text-lg font-semibold">
        {t("edit.heading")}
      </h3>
      {list.status === "loading" && (
        <p className="text-sm text-muted-foreground">{t("list.loading")}</p>
      )}
      {list.status === "error" && (
        <Alert
          variant="destructive"
          className="flex items-center gap-2 *:[svg]:translate-y-0"
        >
          <CircleAlert aria-hidden />
          <AlertTitle className="flex-1">{t("list.error")}</AlertTitle>
          <Button size="sm" onPress={list.refresh}>
            {t("list.retry")}
          </Button>
        </Alert>
      )}
      {event && <EventDetailsForm event={event} />}
    </section>
  );
}

function EventDetailsForm({ event }: { event: TenantEvent }) {
  const t = useTranslations("TenantManagement");
  const [values, setValues] = useState(() => eventDetailsValues(event));
  const [save, setSave] = useState<Save>({ kind: "idle" });
  const saving = save.kind === "saving";

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || !canSubmitEventDetails(values)) return;
    setSave({ kind: "saving" });
    try {
      const updated = await orpc.tenant.updateEvent({
        eventId: event.eventId,
        ...toEventDetailsInput(values),
      });
      setValues(eventDetailsValues(updated));
      setSave({ kind: "saved" });
    } catch (err) {
      setSave({
        kind: "failed",
        message: t(errorMessageKey(err, EVENT_ERROR_MESSAGES.edit)),
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <EventDetailsFields
        values={values}
        onChange={setValues}
        isDisabled={saving}
      />
      <Button
        type="submit"
        isDisabled={saving || !canSubmitEventDetails(values)}
        className="self-start"
      >
        {t("edit.submit")}
      </Button>
      {save.kind === "saved" && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("edit.saved")}
        </p>
      )}
      {save.kind === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          {save.message}
        </p>
      )}
    </form>
  );
}
