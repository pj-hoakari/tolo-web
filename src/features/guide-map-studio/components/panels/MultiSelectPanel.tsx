"use client";

import { Copy, Lock, LockOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { useEditOps } from "../../hooks/useEditOps";
import type { StudioState } from "../../hooks/useStudioState";
import { useI18n } from "../../i18n/i18n";
import { PALETTE_KEYS } from "../../utils/guideMapDoc";
import { ColorSwatch } from "../parts/ColorSwatch";

// 右の設定：2 つ以上選んでいるときのまとめての操作（複製・削除・固定・色・大きさをそろえる・通行止め）
export function MultiSelectPanel({
  s,
  deleteSelected,
  colorSelected,
  lockSelected,
  closedSelected,
  sizeSelected,
  duplicateSelected,
}: {
  s: StudioState;
  deleteSelected: ReturnType<typeof useEditOps>["deleteSelected"];
  colorSelected: ReturnType<typeof useEditOps>["colorSelected"];
  lockSelected: ReturnType<typeof useEditOps>["lockSelected"];
  closedSelected: ReturnType<typeof useEditOps>["closedSelected"];
  sizeSelected: ReturnType<typeof useEditOps>["sizeSelected"];
  duplicateSelected: ReturnType<typeof useEditOps>["duplicateSelected"];
}) {
  const { selectedIds, objects, lockedIds, selectedColor } = s;
  const { t } = useI18n();
  return (
    <div className="space-y-2.5 text-xs">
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
          {PALETTE_KEYS.map((k) => (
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
