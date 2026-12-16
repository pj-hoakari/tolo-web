import { useTranslations } from "next-intl";
import { useState } from "react";
import { FieldError, Text } from "react-aria-components";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextField } from "@/components/ui/textfield";
import type { GraphEdgeData } from "../../type";
import { PropertyNotice } from "./PropertyNotice";

export type EdgeDirectionChangeableFieldProps = {
  directionChangeable: boolean;
  capacityHint: number | undefined;
  onChange: (
    patch: Pick<GraphEdgeData, "directionChangeable" | "capacityHint">,
  ) => void;
};

function parseCapacityHint(text: string): number | undefined | null {
  if (text.trim() === "") return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function EdgeDirectionChangeableField({
  directionChangeable,
  capacityHint,
  onChange,
}: EdgeDirectionChangeableFieldProps) {
  const t = useTranslations("Graph.properties.directionChangeable");
  const [text, setText] = useState(capacityHint?.toString() ?? "");
  const invalid = parseCapacityHint(text) === null;

  return (
    <div className="space-y-2">
      <CheckboxField
        isSelected={directionChangeable}
        onChange={(selected) => {
          setText("");
          onChange({ directionChangeable: selected, capacityHint: undefined });
        }}
        labelClassName="text-xs"
      >
        {t("label")}
      </CheckboxField>
      <p className="text-[11px] text-muted-foreground">{t("description")}</p>
      {directionChangeable ? (
        <TextField
          className="flex flex-col gap-1"
          isInvalid={invalid}
          value={text}
          onChange={(next) => {
            setText(next);
            const parsed = parseCapacityHint(next);
            if (parsed !== null) onChange({ capacityHint: parsed });
          }}
        >
          <Label className="text-[11px] font-medium text-muted-foreground">
            {t("capacityLabel")}
          </Label>
          <Input type="number" min={0} step="any" className="h-8" />
          <Text
            slot="description"
            className="text-[11px] text-muted-foreground"
          >
            {t("capacityDescription")}
          </Text>
          <FieldError className="text-[11px] text-destructive">
            {t("capacityInvalid")}
          </FieldError>
        </TextField>
      ) : null}
      <PropertyNotice level="info" message={t("publishHint")} />
    </div>
  );
}
