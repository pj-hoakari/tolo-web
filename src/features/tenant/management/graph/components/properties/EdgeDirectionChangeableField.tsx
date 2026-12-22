import { useTranslations } from "next-intl";
import { CheckboxField } from "@/components/ui/checkbox-field";
import type { GraphEdgeData } from "../../type";

export type EdgeDirectionChangeableFieldProps = {
  directionChangeable: boolean;
  onChange: (patch: Pick<GraphEdgeData, "directionChangeable">) => void;
};

/** 運用中に一方通行にしてよいか。両通行の内部ルートにだけ出す */
export function EdgeDirectionChangeableField({
  directionChangeable,
  onChange,
}: EdgeDirectionChangeableFieldProps) {
  const t = useTranslations("Graph.properties.directionChangeable");

  return (
    <div className="space-y-2">
      <CheckboxField
        isSelected={directionChangeable}
        onChange={(selected) => onChange({ directionChangeable: selected })}
        labelClassName="text-xs"
      >
        {t("label")}
      </CheckboxField>
      <p className="text-[11px] text-muted-foreground">{t("description")}</p>
    </div>
  );
}
