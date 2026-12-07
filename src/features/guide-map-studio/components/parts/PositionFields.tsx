"use client";

import { useI18n } from "../../i18n/i18n";
import type { MapObject } from "../../type";
import { bboxOf } from "../../utils/guideMapDoc";
import { NumField } from "./Fields";

// 位置を座標（数字）で決める欄。定規と同じ座標で、X・Y を打ち込んで Enter（またはほかを押す）で動かす。
// 目印・文字は点の位置、部屋・区画・範囲は左上の位置。範囲は幅・高さも出す
export function PositionFields({
  object: o,
  onMove,
}: {
  object: MapObject;
  onMove: (next: { left?: number; top?: number }) => void;
}) {
  const { t } = useI18n();
  const pointLike =
    o.kind === "text" || (o.kind === "place" && o.shape === "pin");
  const bb = o.kind === "area" || o.kind === "route" ? bboxOf(o.points) : null;
  // 範囲・線は形を囲む四角の左上、目印・文字は点、部屋・区画は左上
  const { left, top } = bb
    ? { left: bb.x, top: bb.y }
    : o.kind === "text" || (o.kind === "place" && o.shape === "pin")
      ? { left: o.x, top: o.y }
      : o.kind === "place"
        ? { left: o.x - o.w / 2, top: o.y - o.h / 2 }
        : { left: 0, top: 0 };
  return (
    <div className="text-xs">
      <span className="font-medium">
        {pointLike ? t("位置") : t("位置（左上）")}
      </span>
      <span className="ml-1 text-muted-foreground">
        {t("（定規と同じ座標）")}
      </span>
      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5">
        <NumField
          label="X"
          value={left}
          disabled={o.locked}
          onCommit={(v) => onMove({ left: v })}
        />
        <NumField
          label="Y"
          value={top}
          disabled={o.locked}
          onCommit={(v) => onMove({ top: v })}
        />
        {bb && (
          <span className="col-span-2 font-mono text-[11px] text-muted-foreground">
            W {Math.round(bb.w)} H {Math.round(bb.h)}
          </span>
        )}
      </div>
    </div>
  );
}
