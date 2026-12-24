import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { type ElementOption, ElementSelect } from "./ElementSelect";

export type EdgeCreationFieldProps = {
  targets: ElementOption[];
  onAdd: (target: string) => void;
};

export function EdgeCreationField({ targets, onAdd }: EdgeCreationFieldProps) {
  const t = useTranslations("Graph.properties");
  const [target, setTarget] = useState<string>();

  return (
    <div className="space-y-2">
      <ElementSelect
        label={t("edgeTarget")}
        options={targets}
        selectedId={target}
        onSelect={setTarget}
        placeholder={t("edgeTargetPlaceholder")}
      />
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        isDisabled={target === undefined}
        onPress={() => {
          if (target !== undefined) onAdd(target);
        }}
      >
        {t("addEdge")}
      </Button>
    </div>
  );
}
