"use client";

import {
  Select,
  SelectHeader,
  SelectItem,
  SelectListBox,
  SelectPopover,
  SelectSection,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// 小さな選択欄（tolo-web の Select）。
//  - choices の id に "" を使える（「結び付けない」「選択」など、何も選ばない項目）
//  - group を付けた項目は、見出しごとにまとめる（階ごとなど）
//  - 開いた一覧は画面の端（ポップオーバー）に出るので、地図の選択を外す処理から外しておく

export type Choice = { id: string; label: string; group?: string };

// React Aria の項目の id に "" は使えないので、中だけ別の文字に置き換える
const NONE = "__studio-select-none__";
const enc = (id: string) => (id === "" ? NONE : id);
const dec = (key: string) => (key === NONE ? "" : key);

const Item = ({ c }: { c: Choice }) => (
  <SelectItem id={enc(c.id)} textValue={c.label} className="text-xs">
    {c.label}
  </SelectItem>
);

export function StudioSelect({
  id,
  label,
  choices,
  value,
  onChange,
  isDisabled,
  className,
  triggerClassName,
}: {
  /** 選択欄のボタンの id（ほかの所からフォーカスを移すとき） */
  id?: string;
  /** 読み上げ用の名前（画面に題が無いので必ず付ける） */
  label: string;
  choices: Choice[];
  value: string;
  onChange: (id: string) => void;
  isDisabled?: boolean;
  className?: string;
  triggerClassName?: string;
}) {
  // 見出しの無い項目を先に、そのあと見出しの順に並べる
  const groups: { name?: string; items: Choice[] }[] = [];
  for (const c of choices) {
    const g = groups.find((x) => x.name === c.group);
    if (g) g.items.push(c);
    else groups.push({ name: c.group, items: [c] });
  }
  return (
    <Select
      aria-label={label}
      selectedKey={choices.some((c) => c.id === value) ? enc(value) : null}
      onSelectionChange={(key) => key !== null && onChange(dec(String(key)))}
      isDisabled={isDisabled}
      // 中の見えない <select> が、スクロールする箱の外へはみ出さないようにする（StudioCheckbox と同じ理由）
      className={cn("relative", className)}
    >
      <SelectTrigger
        id={id}
        className={cn(
          "h-8 gap-1 bg-transparent px-2 text-xs",
          triggerClassName,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectPopover data-keep-selection data-studio-popup className="z-[80]">
        <SelectListBox>
          {groups.map((g) =>
            g.name === undefined ? (
              g.items.map((c) => <Item key={c.id} c={c} />)
            ) : (
              <SelectSection key={g.name} id={`group:${g.name}`}>
                <SelectHeader className="pl-2 text-xs">{g.name}</SelectHeader>
                {g.items.map((c) => (
                  <Item key={c.id} c={c} />
                ))}
              </SelectSection>
            ),
          )}
        </SelectListBox>
      </SelectPopover>
    </Select>
  );
}
