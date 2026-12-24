import { useTranslations } from "next-intl";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectItem,
  SelectList,
  SelectPopover,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { GroupNodeType } from "../../type";

const NO_GROUP_KEY = "no-group";
const GROUP_KEY_PREFIX = "group:";

export type ParentGroupFieldProps = {
  groups: GroupNodeType[];
  parentId: string | undefined;
  onChange: (parentId: string | undefined) => void;
};

export function ParentGroupField({
  groups,
  parentId,
  onChange,
}: ParentGroupFieldProps) {
  const t = useTranslations("Graph.properties");

  return (
    <Select
      selectedKey={parentId ? `${GROUP_KEY_PREFIX}${parentId}` : NO_GROUP_KEY}
      onSelectionChange={(key) =>
        onChange(
          key === NO_GROUP_KEY
            ? undefined
            : String(key).slice(GROUP_KEY_PREFIX.length),
        )
      }
      isDisabled={groups.length === 0}
      className="flex flex-col gap-1"
    >
      <Label className="text-[11px] text-muted-foreground">
        {t("related.parent")}
      </Label>
      <SelectTrigger className="h-auto px-2 py-1 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectPopover>
        <SelectList>
          <SelectItem id={NO_GROUP_KEY}>{t("noParentGroup")}</SelectItem>
          {groups.map((group) => {
            const label = group.data.label ?? group.id;
            return (
              <SelectItem
                key={group.id}
                id={`${GROUP_KEY_PREFIX}${group.id}`}
                textValue={`${label} (${group.id})`}
              >
                {label}
                <span className="ml-auto pl-2 font-mono text-[10px] text-muted-foreground">
                  {group.id}
                </span>
              </SelectItem>
            );
          })}
        </SelectList>
      </SelectPopover>
    </Select>
  );
}
