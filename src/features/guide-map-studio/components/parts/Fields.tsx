"use client";

// 右の設定などで使う入力欄（数字・階の名前・誘導の出発/目的地）。tolo-web の TextField・Select で作る

import * as React from "react";
import { Input } from "@/components/ui/input";
import { TextField } from "@/components/ui/textfield";
import { cn } from "@/lib/utils";
import { useI18n } from "../../i18n/i18n";
import type { Floor } from "../../type";
import { StudioSelect } from "./StudioSelect";

// 位置・大きさを数字で入れる欄。Enter・フォーカスが外れたときに確定する（矢印キーの増減はすぐ反映）
type NumFieldProps = {
  label: string;
  value: number;
  onCommit: (v: number) => void;
  disabled?: boolean;
  min?: number;
};

export function NumField({
  label,
  value,
  onCommit,
  disabled,
  min,
}: NumFieldProps) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const commit = (raw: string) => {
    const v = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(v))
      onCommit(min !== undefined ? Math.max(min, v) : v);
    setDraft(null);
  };
  return (
    <TextField
      type="number"
      aria-label={label}
      isDisabled={disabled}
      value={draft ?? String(Math.round(value))}
      onBlur={(e) =>
        draft !== null && commit((e.target as HTMLInputElement).value)
      }
      className="flex min-w-0 items-center gap-1"
    >
      <span
        aria-hidden
        className="w-4 shrink-0 font-mono text-[11px] text-muted-foreground"
      >
        {label}
      </span>
      <Input
        onChange={(e) => {
          const ne = e.nativeEvent as InputEvent;
          // 矢印キー・スピンボタン（inputType が無い）はすぐ反映、打っている途中は確定まで待つ
          if (!ne.inputType) commit(e.target.value);
          else setDraft(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(e.currentTarget.value);
          else if (e.key === "Escape") setDraft(null);
        }}
        className="h-7 min-w-0 px-1.5 font-mono text-xs tabular-nums"
      />
    </TextField>
  );
}

// 誘導プレビューの出発/目的地。フロアが複数なら階ごとにまとめる
type RoutePinSelectProps = {
  id?: string;
  label: string;
  value: string;
  pins: { id: string; label: string; floor: string }[];
  floors: Floor[];
  onChange: (id: string) => void;
};

export function RoutePinSelect({
  id,
  label,
  value,
  pins,
  floors,
  onChange,
}: RoutePinSelectProps) {
  const { t } = useI18n();
  const many = floors.length > 1;
  const choices = [
    { id: "", label: t("選択") },
    ...(many
      ? floors.flatMap((f) =>
          pins
            .filter((p) => p.floor === f.id)
            .map((p) => ({
              id: p.id,
              label: `${p.label}（${f.name}）`,
              group: f.name,
            })),
        )
      : pins.map((p) => ({ id: p.id, label: p.label }))),
  ];
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className="w-12 text-muted-foreground">
        {label}
      </span>
      <StudioSelect
        id={id}
        label={label}
        value={value}
        onChange={onChange}
        choices={choices}
        className="min-w-0 flex-1"
      />
    </div>
  );
}

// フロア名の入力。Enter／フォーカスが外れたら確定、Esc で取消。前後の空白は除き、空なら元の名前に戻す。
// キーはこの欄の中で止める（タブの中に置いても、矢印キーなどでタブが切り替わらないように）
type FloorNameInputProps = {
  name: string;
  onCommit: (name: string) => void;
  onDone?: () => void;
  autoFocus?: boolean;
  className?: string;
  label?: string;
  maxLength?: number;
};

export function FloorNameInput({
  name,
  onCommit,
  onDone,
  autoFocus,
  className,
  label,
  maxLength = 20,
}: FloorNameInputProps) {
  const { t } = useI18n();
  const [draft, setDraft] = React.useState(name);
  const finish = (commit: boolean) => {
    const v = draft.trim();
    if (commit && v && v !== name) onCommit(v);
    else setDraft(name);
    onDone?.();
  };
  return (
    <TextField
      value={draft}
      // 名前の編集を始めたときに、すぐ入力できるようにする
      autoFocus={autoFocus}
      onFocus={(e) => (e.target as HTMLInputElement).select()}
      onChange={setDraft}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        else if (e.key === "Escape") {
          setDraft(name);
          finish(false);
        }
      }}
      maxLength={maxLength}
      aria-label={label ?? t("フロア名")}
      className="contents"
    >
      <Input className={cn("focus:ring-0 focus:ring-offset-0", className)} />
    </TextField>
  );
}
