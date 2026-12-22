"use client";

import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { type ErrorMessageKeys, errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import { ObservationSettingsFields } from "./ObservationSettingsFields";
import {
  parseObservationSettingsDraft,
  toObservationSettingsDraft,
} from "./observationSettingsDraft";
import type { ObservationSettings } from "./type";

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; settings: ObservationSettings };

type Save =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "failed"; message: string };

const UPDATE_ERRORS: ErrorMessageKeys<"invalid" | "failed"> = {
  byCode: { BAD_REQUEST: "invalid" },
  fallback: "failed",
};

type Props = {
  eventId: string;
};

export function ObservationSettingsSection({ eventId }: Props) {
  const t = useTranslations("ObservationSettings");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [request, setRequest] = useState({ eventId });

  useEffect(() => {
    let active = true;
    orpc.observation.getSettings(request).then(
      (settings) => {
        if (active) setLoad({ status: "ready", settings });
      },
      () => {
        if (active) setLoad({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [request]);

  return (
    <section
      aria-labelledby="observation-settings-heading"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <h3 id="observation-settings-heading" className="text-lg font-semibold">
        {t("heading")}
      </h3>
      {load.status === "loading" && (
        <p className="text-sm text-muted-foreground">{t("loading")}</p>
      )}
      {load.status === "error" && (
        <Alert
          variant="destructive"
          className="flex items-center gap-2 *:[svg]:translate-y-0"
        >
          <CircleAlert aria-hidden />
          <AlertTitle className="flex-1">{t("loadFailed")}</AlertTitle>
          <Button
            size="sm"
            onPress={() => {
              setLoad({ status: "loading" });
              setRequest({ eventId });
            }}
          >
            {t("retry")}
          </Button>
        </Alert>
      )}
      {load.status === "ready" && (
        <ObservationSettingsForm
          eventId={eventId}
          saved={load.settings}
          onSaved={(settings) => setLoad({ status: "ready", settings })}
        />
      )}
    </section>
  );
}

function ObservationSettingsForm({
  eventId,
  saved,
  onSaved,
}: {
  eventId: string;
  saved: ObservationSettings;
  onSaved: (settings: ObservationSettings) => void;
}) {
  const t = useTranslations("ObservationSettings");
  const [values, setValues] = useState(() => toObservationSettingsDraft(saved));
  const [save, setSave] = useState<Save>({ kind: "idle" });
  const saving = save.kind === "saving";
  const input = parseObservationSettingsDraft(values);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (input === null) return;
    setSave({ kind: "saving" });
    try {
      const settings = await orpc.observation.updateSettings({
        eventId,
        ...input,
      });
      setSave({ kind: "saved" });
      onSaved(settings);
    } catch (err) {
      setSave({
        kind: "failed",
        message: t(errorMessageKey(err, UPDATE_ERRORS)),
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      {saved.eventType === null && (
        <Alert variant="destructive" role="status">
          <CircleAlert aria-hidden />
          <AlertTitle>{t("unsetNotice")}</AlertTitle>
        </Alert>
      )}
      <ObservationSettingsFields
        values={values}
        onChange={setValues}
        isDisabled={saving}
      />
      <Button
        type="submit"
        isDisabled={saving || input === null}
        className="self-start"
      >
        {t("save")}
      </Button>
      {save.kind === "saved" && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("saved")}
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
