import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { type ElementOption, ElementSelect } from "./ElementSelect";

export type ParentGroupFieldProps = {
  groups: ElementOption[];
  parentId: string | undefined;
  onChange: (parentId: string | undefined) => void;
  onSelectParent: () => void;
};

export function ParentGroupField({
  groups,
  parentId,
  onChange,
  onSelectParent,
}: ParentGroupFieldProps) {
  const t = useTranslations("Graph.properties");

  return (
    <div className="flex flex-col items-start gap-1">
      <ElementSelect
        label={t("parentGroup")}
        options={groups}
        selectedId={parentId}
        onSelect={onChange}
        noneLabel={t("noParentGroup")}
      />
      {parentId ? (
        <Button
          variant="link"
          className="h-auto p-0 text-left text-xs whitespace-normal underline"
          onPress={onSelectParent}
        >
          {t("selectParentGroup")}
        </Button>
      ) : null}
    </div>
  );
}
