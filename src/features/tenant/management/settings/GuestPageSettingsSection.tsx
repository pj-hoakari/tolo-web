"use client";

import { ArrowDown, ArrowUp, CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import type { GuestPageComponent } from "@/features/guest/pageComponents";
import { type ErrorMessageKeys, errorMessageKey } from "@/lib/errorMessageKey";
import { orpc } from "@/lib/orpc";
import {
  type EventPageComponentRow,
  moveRow,
  setShown,
  toRows,
  toSaved,
} from "./eventPageComponents";

type Load =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; components: GuestPageComponent[] };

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

export function GuestPageSettingsSection({ eventId }: Props) {
  const t = useTranslations("GuestPageSettings");
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [request, setRequest] = useState({ eventId });

  useEffect(() => {
    let active = true;
    orpc.guest.getEventPageComponents(request).then(
      ({ components }) => {
        if (active) setLoad({ status: "ready", components });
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
      aria-labelledby="guest-page-settings-heading"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <h3 id="guest-page-settings-heading" className="text-lg font-semibold">
        {t("heading")}
      </h3>
      <p className="text-sm text-muted-foreground">{t("description")}</p>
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
        <GuestPageSettingsForm eventId={eventId} saved={load.components} />
      )}
    </section>
  );
}

function GuestPageSettingsForm({
  eventId,
  saved,
}: {
  eventId: string;
  saved: GuestPageComponent[];
}) {
  const t = useTranslations("GuestPageSettings");
  const [rows, setRows] = useState<EventPageComponentRow[]>(() =>
    toRows(saved),
  );
  const [save, setSave] = useState<Save>({ kind: "idle" });
  const saving = save.kind === "saving";
  const components = toSaved(rows);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSave({ kind: "saving" });
    try {
      await orpc.guest.updateEventPageComponents({ eventId, components });
      setSave({ kind: "saved" });
    } catch (err) {
      setSave({
        kind: "failed",
        message: t(errorMessageKey(err, UPDATE_ERRORS)),
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <ol className="flex flex-col divide-y rounded-md border">
        {rows.map((row, index) => {
          const name = t(`components.${row.component}`);
          return (
            <li
              key={row.component}
              className="flex items-center gap-3 px-3 py-2"
            >
              <div className="flex flex-1 flex-col gap-0.5">
                <CheckboxField
                  isSelected={row.shown}
                  onChange={(shown) =>
                    setRows((current) => setShown(current, index, shown))
                  }
                  isDisabled={saving}
                >
                  {name}
                </CheckboxField>
                {row.component === "staffMessages" && (
                  <p className="pl-6 text-sm text-muted-foreground">
                    {t("staffMessagesNote")}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={t("moveUp", { name })}
                isDisabled={saving || index === 0}
                onPress={() =>
                  setRows((current) => moveRow(current, index, -1))
                }
              >
                <ArrowUp aria-hidden />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={t("moveDown", { name })}
                isDisabled={saving || index === rows.length - 1}
                onPress={() => setRows((current) => moveRow(current, index, 1))}
              >
                <ArrowDown aria-hidden />
              </Button>
            </li>
          );
        })}
      </ol>
      {components.length === 0 && (
        <p role="status" className="text-sm text-destructive">
          {t("noneShown")}
        </p>
      )}
      <Button
        type="submit"
        isDisabled={saving || components.length === 0}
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
