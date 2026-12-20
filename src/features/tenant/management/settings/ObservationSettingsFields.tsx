"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { Text } from "react-aria-components";
import { FormSelect } from "@/components/ui/form-select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TextField } from "@/components/ui/textfield";
import type { ObservationSettingsDraft } from "./observationSettingsDraft";
import { EVENT_TYPES, type EventType } from "./type";

export function ObservationSettingsFields({
  values,
  onChange,
  isDisabled,
}: {
  values: ObservationSettingsDraft;
  onChange: (values: ObservationSettingsDraft) => void;
  isDisabled: boolean;
}) {
  const t = useTranslations("ObservationSettings");
  const restrictionLabelId = useId();
  const restrictionDescriptionId = useId();
  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <FormSelect<{ id: EventType }>
          label={t("eventType.label")}
          placeholder={t("eventType.unset")}
          items={EVENT_TYPES.map((id) => ({ id }))}
          selectedKey={values.eventType}
          onSelectionChange={(key) =>
            onChange({ ...values, eventType: key as EventType })
          }
          isDisabled={isDisabled}
          className="w-80 max-w-full"
        >
          {({ id }) => (
            <SelectItem
              id={id}
              textValue={t(`eventType.${id}.name`)}
              className="flex-col items-start"
            >
              <Text slot="label">{t(`eventType.${id}.name`)}</Text>
              <Text slot="description" className="text-muted-foreground">
                {t(`eventType.${id}.criterion`)}
              </Text>
            </SelectItem>
          )}
        </FormSelect>
        <TextField className="flex w-40 flex-col gap-2" isDisabled={isDisabled}>
          <Label>{t("historyWindowDays")}</Label>
          <Input
            type="number"
            min={1}
            step={1}
            value={values.historyWindowDays}
            onChange={(event) =>
              onChange({
                ...values,
                historyWindowDays: event.currentTarget.value,
              })
            }
          />
        </TextField>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Switch
            isSelected={values.restrictionProposalsEnabled}
            onChange={(restrictionProposalsEnabled) =>
              onChange({ ...values, restrictionProposalsEnabled })
            }
            isDisabled={isDisabled}
            aria-labelledby={restrictionLabelId}
            aria-describedby={restrictionDescriptionId}
          />
          <span id={restrictionLabelId} className="text-sm font-medium">
            {t("restrictionProposals.label")}
          </span>
        </div>
        <p
          id={restrictionDescriptionId}
          className="text-sm text-muted-foreground"
        >
          {t("restrictionProposals.description")}
        </p>
      </div>
    </>
  );
}
