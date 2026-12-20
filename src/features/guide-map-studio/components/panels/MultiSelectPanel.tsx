"use client";

import { Copy, Group, Lock, LockOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextField } from "@/components/ui/textfield";
import type { useEditOps } from "../../hooks/useEditOps";
import type { StudioState } from "../../hooks/useStudioState";
import { useI18n } from "../../i18n/i18n";
import type { ConnectorObject, PlaceObject } from "../../type";
import { GRID_SNAP } from "../../utils/editing";
import {
  AREA_PALETTE_KEYS,
  bundleLinksOf,
  isConnector,
  PALETTE_KEYS,
} from "../../utils/guideMapDoc";
import { BUNDLE } from "../../utils/shared";
import { BundleCard } from "../parts/BundleCard";
import { ColorSwatch } from "../parts/ColorSwatch";
import { ExcludeToggle } from "../parts/ExcludeToggle";
import { InfoTip } from "../parts/InfoTip";
import { ScaleSlider } from "../parts/ScaleSlider";
import { SizeSlider } from "../parts/SizeSlider";

// 右の設定：2 つ以上選んでいるときのまとめての操作（複製・削除・固定・色・大きさをそろえる・通行止め）。
// 選んだ物で同じ値のものは、ここでまとめて変えられる（名前・幅と高さ・名前の大きさ）。案内から外すもまとめて切り替える
export function MultiSelectPanel({
  s,
  deleteSelected,
  colorSelected,
  lockSelected,
  closedSelected,
  sizeSelected,
  duplicateSelected,
  patchSelected,
  setGeometry,
  bundleConnectors,
  unbundleConnectors,
}: {
  s: StudioState;
  deleteSelected: ReturnType<typeof useEditOps>["deleteSelected"];
  colorSelected: ReturnType<typeof useEditOps>["colorSelected"];
  lockSelected: ReturnType<typeof useEditOps>["lockSelected"];
  closedSelected: ReturnType<typeof useEditOps>["closedSelected"];
  sizeSelected: ReturnType<typeof useEditOps>["sizeSelected"];
  duplicateSelected: ReturnType<typeof useEditOps>["duplicateSelected"];
  patchSelected: ReturnType<typeof useEditOps>["patchSelected"];
  setGeometry: ReturnType<typeof useEditOps>["setGeometry"];
  bundleConnectors: ReturnType<typeof useEditOps>["bundleConnectors"];
  unbundleConnectors: ReturnType<typeof useEditOps>["unbundleConnectors"];
}) {
  const { selectedIds, objects, lockedIds, selectedColor, doc } = s;
  const { t, connectorName } = useI18n();
  const sel = objects.filter((o) => selectedIds.includes(o.id));
  // グループ（並んだエレベーターなど）：選んだのが全部階段・エレベーターで、2 つ以上の組のときにまとめられる
  const conns = sel.filter((o): o is ConnectorObject => isConnector(o));
  const connLinks = new Set(conns.map((o) => o.link));
  const allConnectors = conns.length === sel.length && connLinks.size >= 2;
  // 選んでいるのが、ちょうど 1 つのグループの全部か
  const groupLinks =
    allConnectors && conns[0].bundle
      ? bundleLinksOf(doc.objects, conns[0])
      : [];
  const wholeGroup =
    groupLinks.length >= 2 &&
    conns.every((o) => o.bundle === conns[0].bundle) &&
    groupLinks.every((l) => connLinks.has(l));
  const connTypes = new Set(conns.map((o) => o.connector));
  // 全部が同じ値のときだけ、その値を返す（違えば undefined）
  const same = <T,>(values: T[]): { value: T } | undefined =>
    values.length > 0 && values.every((v) => v === values[0])
      ? { value: values[0] }
      : undefined;
  // 名前：範囲は名前を持たないので、範囲を含むときは変えない
  const named = sel.every((o) => o.kind !== "area");
  const title = named ? same(sel.map((o) => o.title ?? "")) : undefined;
  // 名前の大きさ（文字は文字サイズで別なので、文字を含むときは変えない）
  const scalable = named && sel.every((o) => o.kind !== "text");
  const labelScale = scalable
    ? same(sel.map((o) => o.labelScale ?? 1))
    : undefined;
  // 大きさ：部屋・区画（四角・丸）だけで、幅・高さが同じとき
  const rooms = sel.filter(
    (o): o is PlaceObject => o.kind === "place" && o.shape !== "pin",
  );
  const size =
    rooms.length === sel.length
      ? same(rooms.map((o) => `${Math.round(o.w)}x${Math.round(o.h)}`))
      : undefined;
  const unlocked = rooms.filter((o) => !o.locked);
  // 案内から外せる場所（部屋・区画・目印。階段・エレベーターは目的地ではないので除く）
  const places = sel.filter((o) => o.kind === "place" && !isConnector(o));
  // まとめて変えられないもの（選んだ物で違う）
  const differs = [
    named && !title && t("名前"),
    rooms.length === sel.length && !size && t("大きさ"),
    scalable && !labelScale && t("名前の大きさ"),
  ].filter(Boolean);
  return (
    <div className="space-y-2.5 text-xs">
      {wholeGroup && conns[0].bundle ? (
        <BundleCard
          count={groupLinks.length}
          typeName={
            connTypes.size === 1 ? connectorName(conns[0].connector) : undefined
          }
          allSelected
          onSelectAll={() => {}}
          onUngroup={() => {
            if (conns[0].bundle) unbundleConnectors(conns[0].bundle);
          }}
        />
      ) : (
        allConnectors && (
          // 並んだエレベーターなどを 1 つのグループにして、設定をまとめる（スタジオの中だけ）
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onPress={() => bundleConnectors(selectedIds)}
              className="h-auto min-w-0 flex-1 justify-start gap-1.5 px-2 py-1.5 text-xs font-normal"
            >
              <Group className="size-3.5" style={{ color: BUNDLE }} />
              {t("グループにする（設定をまとめる）")}
            </Button>
            <InfoTip label={t("グループにする")}>
              <p>
                {t(
                  "並んだエレベーターなどをまとめて、名前・種類・大きさなどを一緒に変えられるようにします。保存してもお客さんの画面には出ません。",
                )}
              </p>
            </InfoTip>
          </div>
        )
      )}
      {title && (
        // 名前が同じなら、まとめて打ち直せる（例：同じ「会議室」をまとめて「会議室A」に）
        <TextField
          value={title.value}
          onChange={(v) => patchSelected(selectedIds, { title: v })}
          className="block"
        >
          <Label className="text-xs">
            {t("名前（{n}件まとめて）", { n: sel.length })}
          </Label>
          <Input className="mt-1 h-9 bg-transparent px-2.5" />
        </TextField>
      )}
      {places.length > 0 && (
        <ExcludeToggle
          excluded={places.every((o) => o.closed)}
          count={places.length}
          onChange={(closed) =>
            patchSelected(
              places.map((o) => o.id),
              { closed: closed || undefined } as Partial<PlaceObject>,
            )
          }
        />
      )}
      {labelScale && (
        <ScaleSlider
          label={t("名前の大きさ")}
          value={labelScale.value === 1 ? undefined : labelScale.value}
          max={200}
          snaps={[100, 150]}
          defaultLabel={t("自動（100%）")}
          onChange={(v) => patchSelected(selectedIds, { labelScale: v })}
        />
      )}
      {size && rooms[0] && (
        <div className="space-y-2.5">
          <span className="font-medium">{t("大きさ")}</span>
          {(["w", "h"] as const).map((k) => (
            <SizeSlider
              key={k}
              label={k === "w" ? t("幅") : t("高さ")}
              value={Math.round(rooms[0][k])}
              min={GRID_SNAP}
              max={Math.max(1500, Math.round(rooms[0][k]))}
              typedMax={5000}
              disabled={unlocked.length === 0}
              // 固定した物は変えない。1 つずつ左上を動かさずに伸び縮みさせる
              onChange={(v) => {
                for (const o of unlocked) setGeometry(o, { [k]: v });
              }}
            />
          ))}
        </div>
      )}
      {differs.length > 0 && (
        <p className="leading-relaxed text-muted-foreground">
          {t(
            "{items}は、選んだ物で同じときだけまとめて変えられます（いまは違います）。",
            { items: differs.join("・") },
          )}
        </p>
      )}
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="sm"
          onPress={() => duplicateSelected(selectedIds)}
          className="h-auto gap-1 px-2 py-1 text-xs font-normal"
        >
          <Copy className="size-3.5" />
          {t("複製")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onPress={() => deleteSelected(selectedIds)}
          className="h-auto gap-1 px-2 py-1 text-xs font-normal text-muted-foreground hover:text-foreground"
        >
          <Trash2 className="size-3.5" />
          {t("削除")}
        </Button>
        {selectedIds.every((id) => lockedIds.has(id)) ? (
          <Button
            variant="outline"
            size="sm"
            onPress={() => lockSelected(selectedIds, false)}
            className="h-auto gap-1 px-2 py-1 text-xs font-normal"
          >
            <LockOpen className="size-3.5" />
            {t("固定を外す")}
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onPress={() => lockSelected(selectedIds, true)}
            className="h-auto gap-1 px-2 py-1 text-xs font-normal"
          >
            <Lock className="size-3.5" />
            {t("固定する")}
          </Button>
        )}
      </div>
      <div>
        <span className="text-muted-foreground">{t("色をまとめて変更")}</span>
        <div className="mt-1 flex flex-wrap gap-1">
          {/* 範囲（区域）だけを選んでいるときは、範囲だけの色を出す */}
          {(sel.every((o) => o.kind === "area" && o.color !== "building")
            ? AREA_PALETTE_KEYS
            : PALETTE_KEYS
          ).map((k) => (
            <ColorSwatch
              key={k}
              k={k}
              selected={selectedColor === k}
              onPick={() => colorSelected(selectedIds, k)}
              className="size-5"
            />
          ))}
        </div>
      </div>
      <div>
        <span className="text-muted-foreground">{t("大きさをそろえる")}</span>
        <div className="mt-1 flex flex-wrap gap-1">
          <Button
            variant="outline"
            size="sm"
            onPress={() => sizeSelected(selectedIds, "w")}
            className="h-auto px-2 py-1 text-xs font-normal"
          >
            {t("幅を統一")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onPress={() => sizeSelected(selectedIds, "h")}
            className="h-auto px-2 py-1 text-xs font-normal"
          >
            {t("高さを統一")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onPress={() => sizeSelected(selectedIds, "both")}
            className="h-auto px-2 py-1 text-xs font-normal"
          >
            {t("大きさを統一")}
          </Button>
        </div>
      </div>
      {objects.some((o) => selectedIds.includes(o.id) && o.kind === "area") && (
        <div>
          <span className="text-muted-foreground">{t("通行止め")}</span>
          <div className="mt-1 flex gap-1">
            <Button
              variant="outline"
              size="sm"
              onPress={() => closedSelected(selectedIds, true)}
              className="h-auto px-2 py-1 text-xs font-normal"
            >
              {t("通行止めにする")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onPress={() => closedSelected(selectedIds, false)}
              className="h-auto px-2 py-1 text-xs font-normal"
            >
              {t("解除")}
            </Button>
          </div>
        </div>
      )}
      <p className="text-muted-foreground">
        {t("まとめて移動はドラッグ、または矢印キー（Shiftで大きく）。")}
      </p>
    </div>
  );
}
