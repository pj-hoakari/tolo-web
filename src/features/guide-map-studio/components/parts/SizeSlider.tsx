"use client";

import * as React from "react";
import {
  Slider,
  SliderFill,
  SliderThumb,
  SliderTrack,
} from "react-aria-components";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextField } from "@/components/ui/textfield";
import { useI18n } from "../../i18n/i18n";
import { niceSnapPoints, snapRadius, snapToPoints } from "./sliderSnap";

// 大きさを変えるスライダー（名前の大きさ・文字サイズ・マークの大きさ・幅／高さ）。
// 見出しと、いまの値を上に並べ、その下につまみを出す。キーボードの矢印でも 1 刻みずつ動かせる。
// 値（「158px」など）を押すと数字を打ち込める。Enter か、ほかを押すと決まり、Esc でやめる。
// つまみをドラッグしているときは、切りのいい数字（目盛り）の近くで少し止まる（目盛りは線の上に小さな点で出す）
export function SizeSlider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "px",
  format = (v) => `${v}${unit}`,
  typedMax = max,
  snaps,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** 数字の後ろに付ける単位（打ち込む欄の横にも出す） */
  unit?: string;
  format?: (value: number) => string;
  /** 打ち込むときの上限（スライダーの上限より大きい値も打ち込めるようにするとき） */
  typedMax?: number;
  /** ドラッグ中に止まる、切りのいい数字（省略すると範囲から決める。空の配列なら止まらない） */
  snaps?: readonly number[];
  /** 固定している物など、変えられないとき */
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const points = snaps ?? niceSnapPoints(min, max);
  // つまみ・線をドラッグしている間だけ吸い付ける（矢印キーでは 1 刻みで動かしたいので吸い付けない）
  const dragging = React.useRef(false);
  React.useEffect(() => {
    const stop = () => {
      dragging.current = false;
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, []);
  const startEdit = () => {
    setDraft(String(value));
    setEditing(true);
  };
  // 打ち込んだ数字を決める。数字でなければ何もしない。範囲の外なら範囲の中に収める
  const commit = () => {
    setEditing(false);
    const v = Number(draft.trim());
    if (draft.trim() === "" || !Number.isFinite(v)) return;
    const next = Math.round(Math.min(typedMax, Math.max(min, v)));
    if (next !== value) onChange(next);
  };
  return (
    <Slider
      value={Math.min(max, Math.max(min, value))}
      minValue={min}
      maxValue={max}
      step={step}
      isDisabled={disabled}
      onChange={(v) => {
        const raw = Array.isArray(v) ? v[0] : v;
        const next = dragging.current
          ? snapToPoints(raw, points, snapRadius(min, max, step))
          : raw;
        if (next !== value) onChange(next);
      }}
      className="grid gap-1.5"
    >
      <div className="flex min-h-6 items-center justify-between gap-2">
        <Label className="text-xs font-normal text-muted-foreground">
          {label}
        </Label>
        {editing ? (
          <TextField
            aria-label={label}
            value={draft}
            onChange={setDraft}
            autoFocus
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") setEditing(false);
            }}
            className="flex items-center gap-1"
          >
            <Input
              inputMode="numeric"
              className="h-6 w-16 px-1.5 text-right font-mono text-xs"
            />
            <span className="font-mono text-xs text-muted-foreground">
              {unit}
            </span>
          </TextField>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            isDisabled={disabled}
            onPress={startEdit}
            aria-label={t("{label}を数字で入力（いまは {value}）", {
              label,
              value: format(value),
            })}
            className="h-6 px-1.5 font-mono text-xs font-normal tabular-nums underline decoration-dotted underline-offset-2"
          >
            {format(value)}
          </Button>
        )}
      </div>
      <SliderTrack
        className="relative h-1.5 w-full grow rounded-full bg-muted select-none"
        // つまみを押したときも線を押したときも気づけるよう、子より先に受ける
        onPointerDownCapture={() => {
          dragging.current = true;
        }}
      >
        <SliderFill className="absolute h-full rounded-full bg-primary select-none" />
        {/* 切りのいい数字の目盛り */}
        {points.map((p) => (
          <span
            key={p}
            aria-hidden
            className="pointer-events-none absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted-foreground/50"
            style={{ left: `${((p - min) / (max - min)) * 100}%` }}
          />
        ))}
        <SliderThumb className="top-1/2 block size-4 shrink-0 rounded-full border border-primary bg-white shadow-sm ring-ring/50 transition-[color,box-shadow] select-none hover:ring-4 focus-visible:ring-4 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50" />
      </SliderTrack>
    </Slider>
  );
}
