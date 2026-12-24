"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import type { Key } from "react-aria-components";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { FormTextField } from "@/components/ui/textfield";
import {
  addQrLocation,
  type GraphKey,
  GraphPlacementError,
  type QrLocation,
  updateQrLocation,
} from "@/features/graph";
import { errorMessageKey } from "@/lib/errorMessageKey";
import type { GraphData } from "../graph/type";
import { QR_LOCATION_ERROR_MESSAGES } from "./errorMessages";
import { QrLocationMapPicker } from "./QrLocationMapPicker";
import { elementKey, type QrElementOption } from "./qrLocationElements";

type Values = { name: string; kind: string; selected: Key | null };

const valuesOf = (location?: QrLocation): Values => ({
  name: location?.name ?? "",
  kind: location?.kind ?? "",
  selected: location ? elementKey(location.element) : null,
});

export function QrLocationFormDialog({
  graphKey,
  graph,
  location,
  options,
  onChanged,
}: {
  graphKey: GraphKey;
  graph: GraphData;
  location?: QrLocation;
  options: QrElementOption[];
  onChanged: () => void;
}) {
  const t = useTranslations("QrLocations");
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(() => valuesOf(location));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const option = options.find((o) => o.key === values.selected);
  const input = option && {
    name: values.name.trim(),
    kind: values.kind.trim(),
    element: option.element,
  };
  const canSubmit = Boolean(!submitting && input?.name && input.kind);

  function changeOpen(value: boolean) {
    if (submitting) return;
    setOpen(value);
    if (value) {
      setValues(valuesOf(location));
      setError(null);
    } else if (error) {
      onChanged();
    }
  }

  function messageOf(err: unknown, label: string) {
    if (err instanceof GraphPlacementError) {
      return t(
        err.reason === "observationPoint"
          ? "errors.observationPoint"
          : "errors.notLinkable",
        { element: label },
      );
    }
    return t(
      errorMessageKey(
        err,
        QR_LOCATION_ERROR_MESSAGES[location ? "edit" : "add"],
      ),
    );
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit || !input) return;
    setSubmitting(true);
    setError(null);
    try {
      await (location
        ? updateQrLocation(graphKey, {
            ...input,
            qrLocationId: location.qrLocationId,
          })
        : addQrLocation(graphKey, input));
      setOpen(false);
      onChanged();
    } catch (err) {
      setError(messageOf(err, option.label));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogTrigger isOpen={open} onOpenChange={changeOpen}>
      {location ? (
        <Button variant="outline" size="sm">
          {t("edit")}
        </Button>
      ) : (
        <Button className="self-start">
          <Plus aria-hidden />
          {t("add")}
        </Button>
      )}
      <Dialog
        isDismissable={!submitting}
        isKeyboardDismissDisabled={submitting}
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>{t(location ? "editTitle" : "add")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-4">
          <FormTextField
            label={t("name")}
            value={values.name}
            onChange={(name) => setValues({ ...values, name })}
            isDisabled={submitting}
          />
          <FormTextField
            label={t("kind")}
            description={t("kindDescription")}
            value={values.kind}
            onChange={(kind) => setValues({ ...values, kind })}
            isDisabled={submitting}
          />
          <Combobox
            className="flex flex-col gap-3"
            defaultItems={options}
            selectedKey={values.selected}
            onSelectionChange={(selected) => setValues({ ...values, selected })}
            isDisabled={submitting}
            allowsEmptyCollection
          >
            <Label>{t("element")}</Label>
            <ComboboxInput
              placeholder={t("elementPlaceholder")}
              disabled={submitting}
            />
            <ComboboxContent>
              <ComboboxList<QrElementOption>
                renderEmptyState={() => (
                  <p className="px-2 py-1.5 text-sm text-muted-foreground">
                    {t("noElementMatch")}
                  </p>
                )}
              >
                {({ key, label, observed }) => (
                  <ComboboxItem
                    id={key}
                    textValue={label}
                    isDisabled={observed}
                  >
                    <span className="flex min-w-0 flex-col wrap-anywhere">
                      {label}
                      {observed && <span>{t("observed")}</span>}
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <QrLocationMapPicker
            graph={graph}
            options={options}
            selected={values.selected}
            onSelect={(selected) => setValues({ ...values, selected })}
            isDisabled={submitting}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onPress={() => changeOpen(false)}
              isDisabled={submitting}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" isDisabled={!canSubmit}>
              {t("save")}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </DialogTrigger>
  );
}
