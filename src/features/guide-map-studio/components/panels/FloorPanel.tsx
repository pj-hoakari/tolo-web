"use client";

import { Copy, LayoutTemplate, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { useFloorOps } from "../../hooks/useFloorOps";
import type { useGraphLink } from "../../hooks/useGraphLink";
import type { StudioState } from "../../hooks/useStudioState";
import { useI18n } from "../../i18n/i18n";
import type { Floor } from "../../type";
import { labelOf } from "../../utils/guideMapIO";
import { FloorNameInput } from "../parts/Fields";
import { StudioSelect } from "../parts/StudioSelect";

// 右の設定：表示中の階の設定（名前・複製・削除・グラフの階との結び付け）。何も選んでいないときだけ出す
export function FloorPanel({
  s,
  floor,
  renameFloor,
  duplicateFloor,
  addFloorWithOutline,
  outlinesOf,
  deleteFloor,
  setFloorGroup,
}: {
  s: StudioState;
  /** 表示中の階 */
  floor: Floor;
  renameFloor: ReturnType<typeof useFloorOps>["renameFloor"];
  duplicateFloor: ReturnType<typeof useFloorOps>["duplicateFloor"];
  addFloorWithOutline: ReturnType<typeof useFloorOps>["addFloorWithOutline"];
  outlinesOf: ReturnType<typeof useFloorOps>["outlinesOf"];
  deleteFloor: ReturnType<typeof useFloorOps>["deleteFloor"];
  setFloorGroup: ReturnType<typeof useGraphLink>["setFloorGroup"];
}) {
  const { doc } = s;
  const { t, lang } = useI18n();
  return (
    <div className="border-t py-6">
      <h2 className="mb-4 font-mono text-[11px] font-normal tracking-[0.16em] text-muted-foreground">
        {t("フロア")}
      </h2>
      <div className="flex items-center gap-2">
        <FloorNameInput
          key={`${floor.id}:${floor.name}`}
          name={floor.name}
          onCommit={(name) => renameFloor(floor.id, name)}
          className="h-8 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 text-sm"
        />
        <Button
          variant="outline"
          size="sm"
          onPress={() => duplicateFloor(floor.id)}
          className="h-auto shrink-0 gap-1 px-2 py-1 text-xs font-normal"
        >
          <Copy className="size-3.5" />
          {t("複製")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onPress={() => deleteFloor(floor.id)}
          isDisabled={doc.floors.length <= 1}
          className="h-auto gap-1 px-2 py-1 text-xs font-normal text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          <Trash2 className="size-3.5" />
          {t("削除")}
        </Button>
      </div>
      {/* 外枠を引き継いで階を足す（いつもの「＋」は空の階を足す。元の階は変えない） */}
      <div className="mt-3">
        <Button
          variant="outline"
          size="sm"
          onPress={() => addFloorWithOutline(floor.id)}
          isDisabled={outlinesOf(floor.id).length === 0}
          className="h-auto w-full justify-start gap-1.5 px-2 py-1.5 text-xs font-normal disabled:opacity-40"
        >
          <LayoutTemplate className="size-3.5" />
          {t("この階の外枠を引き継いで、階を追加")}
        </Button>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {outlinesOf(floor.id).length === 0
            ? t(
                "この階には建物の外枠がありません。範囲を描いて、用途を「建物（外枠）」にすると使えます。",
              )
            : t(
                "建物の外枠だけを写した階を足します。部屋などは写しません（階段・エレベーターは「＋」と同じく置かれます）。",
              )}
        </p>
      </div>
      {/* tolo-web のグラフのグループ（階）との結び付け。tolo-web はこの ID で階を見分ける */}
      {doc.graph && (
        <div className="mt-3 block text-xs">
          <span aria-hidden className="text-muted-foreground">
            {t("グラフの階（グループ）")}
          </span>
          <StudioSelect
            label={t("グラフの階（グループ）")}
            value={floor.groupId ?? ""}
            onChange={(id) => setFloorGroup(floor.id, id)}
            choices={[
              { id: "", label: t("（結び付けない）") },
              ...doc.graph.groups.map((g) => ({
                id: g.id,
                label: labelOf(g.labels, lang) || g.id,
              })),
            ]}
            className="mt-0.5"
            triggerClassName="text-sm"
          />
          {!floor.groupId && (
            <span className="mt-1 block text-primary">
              {t("決めないと、お客さんの画面でこの階が正しく出ません")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
