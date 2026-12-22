import { useTranslations } from "next-intl";
import { useState } from "react";
import { FieldError, Text } from "react-aria-components";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextField } from "@/components/ui/textfield";
import type { GraphEdgeData } from "../../type";

export type EdgeCapacityHintFieldProps = {
  capacityHint: number | undefined;
  onChange: (patch: Pick<GraphEdgeData, "capacityHint">) => void;
};

function parseCapacityHint(text: string): number | undefined | null {
  if (text.trim() === "") return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * 容量の目安（人/分）。外部ポイントにつながらないルートなら、
 * 方向変更可かどうかに関係なく入れられる（ADR-0178）。
 */
export function EdgeCapacityHintField({
  capacityHint,
  onChange,
}: EdgeCapacityHintFieldProps) {
  const t = useTranslations("Graph.properties.capacityHint");
  const [text, setText] = useState(capacityHint?.toString() ?? "");
  const invalid = parseCapacityHint(text) === null;

  return (
    <TextField
      className="flex flex-col gap-1"
      isInvalid={invalid}
      value={text}
      onChange={(next) => {
        setText(next);
        const parsed = parseCapacityHint(next);
        onChange({ capacityHint: parsed ?? undefined });
      }}
    >
      <Label className="text-[11px] font-medium text-muted-foreground">
        {t("label")}
      </Label>
      <Input type="number" min={0} step="any" className="h-8" />
      <Text slot="description" className="text-[11px] text-muted-foreground">
        {t("description")}
      </Text>
      <FieldError className="text-[11px] text-destructive">
        {t("invalid")}
      </FieldError>
    </TextField>
  );
}
