"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import { managementPath } from "../routes";
import { EVENT_ERROR_MESSAGES } from "./errorMessages";
import type { TenantEvent } from "./type";

export function AssignSelfButton({
  event,
  onAssigned,
}: {
  event: TenantEvent;
  onAssigned: () => void;
}) {
  const t = useTranslations("TenantManagement");
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function assign() {
    setSubmitting(true);
    setError(null);
    try {
      await orpc.tenant.assignSelfToEvent({ eventId: event.eventId });
      onAssigned();
      router.push(managementPath(encodeURIComponent(event.eventId)));
    } catch (err) {
      setError(t(errorMessageKey(err, EVENT_ERROR_MESSAGES.assignSelf)));
      setSubmitting(false);
    }
  }

  return (
    <div className="contents">
      {error && (
        <p
          role="alert"
          className="col-span-2 row-start-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <Button
        variant="outline"
        size="sm"
        onPress={assign}
        isDisabled={submitting}
        aria-label={t("assignSelf.label", { name: event.name })}
        className="col-start-1 row-start-1 h-auto min-h-11 w-full px-2 py-1 [word-break:auto-phrase] whitespace-normal lg:min-h-8 lg:text-xs lg:whitespace-nowrap"
      >
        {t("assignSelf.button")}
      </Button>
    </div>
  );
}
