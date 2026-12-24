import { Label } from "@/components/ui/label";
import {
  Select,
  SelectItem,
  SelectList,
  SelectPopover,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const NONE_KEY = "none";
const ELEMENT_KEY_PREFIX = "element:";

export type ElementOption = { id: string; label: string };

export type ElementSelectProps = {
  label: string;
  options: ElementOption[];
  selectedId: string | undefined;
  onSelect: (id: string | undefined) => void;
  placeholder?: string;
  noneLabel?: string;
};

export function ElementSelect({
  label,
  options,
  selectedId,
  onSelect,
  placeholder,
  noneLabel,
}: ElementSelectProps) {
  const selected = options.find((option) => option.id === selectedId);
  const emptyKey = noneLabel === undefined ? null : NONE_KEY;

  return (
    <Select
      placeholder={placeholder}
      selectedKey={selected ? `${ELEMENT_KEY_PREFIX}${selected.id}` : emptyKey}
      onSelectionChange={(key) =>
        onSelect(
          key === null || key === NONE_KEY
            ? undefined
            : String(key).slice(ELEMENT_KEY_PREFIX.length),
        )
      }
      isDisabled={options.length === 0}
      className="flex w-full flex-col gap-1"
    >
      <Label className="text-[11px] text-muted-foreground">{label}</Label>
      <SelectTrigger size="sm" className="px-2 py-1 text-xs">
        <SelectValue>
          {() => selected?.label ?? noneLabel ?? placeholder}
        </SelectValue>
      </SelectTrigger>
      <SelectPopover>
        <SelectList>
          {noneLabel === undefined ? null : (
            <SelectItem id={NONE_KEY}>{noneLabel}</SelectItem>
          )}
          {options.map((option) => (
            <SelectItem
              key={option.id}
              id={`${ELEMENT_KEY_PREFIX}${option.id}`}
              textValue={`${option.label} (${option.id})`}
            >
              {option.label}
              <span className="ml-auto pl-2 font-mono text-[10px] text-muted-foreground">
                {option.id}
              </span>
            </SelectItem>
          ))}
        </SelectList>
      </SelectPopover>
    </Select>
  );
}
