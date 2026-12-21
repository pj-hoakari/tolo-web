"use client";

import { Eye, PanelRightOpen, Pencil, Plus } from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { useCheck } from "../../hooks/useCheck";
import type { useFloorOps } from "../../hooks/useFloorOps";
import type { RoutePreview } from "../../hooks/useRoutePreview";
import type { StudioState } from "../../hooks/useStudioState";
import type { useViewport } from "../../hooks/useViewport";
import { useI18n } from "../../i18n/i18n";
import type { ConnectorType } from "../../type";
import { CONNECTOR_TYPES } from "../../utils/guideMapDoc";
import { GUIDE } from "../../utils/shared";
import { Hint } from "../parts/Hint";
import { SheetTabList } from "../parts/SheetTabList";
import { ConnectorIcon } from "../parts/StudioIcons";
import { MapSearch } from "./MapSearch";

// 地図の上の帯（2段目）：階のタブ・置く階段などの種類・名前で探す・編集／プレビュー・右の設定を出す。
// 狭い画面でも 2 段に折り返さない（階のタブが多いときは横にスクロールし、名前で探す欄は虫眼鏡だけにたたむ）。
// どの階を表示するかは、外側の <Tabs>（本体）が受け持つ
export function FloorBar({
  s,
  focusObject,
  addFloor,
  renameFloor,
  moveFloor,
  goFloor,
  floorName,
  routeFloors,
  titleOf,
  focusMark,
  switchPreview,
  toggleSide,
}: {
  s: StudioState;
  focusObject: ReturnType<typeof useViewport>["focusObject"];
  addFloor: ReturnType<typeof useFloorOps>["addFloor"];
  renameFloor: ReturnType<typeof useFloorOps>["renameFloor"];
  moveFloor: ReturnType<typeof useFloorOps>["moveFloor"];
  goFloor: ReturnType<typeof useFloorOps>["goFloor"];
  floorName: RoutePreview["floorName"];
  routeFloors: RoutePreview["routeFloors"];
  titleOf: RoutePreview["titleOf"];
  focusMark: ReturnType<typeof useCheck>["focusMark"];
  switchPreview: (on: boolean) => void;
  toggleSide: (open?: boolean) => void;
}) {
  const {
    sideOpen,
    doc,
    searchRef,
    tool,
    setFloorMenu,
    editingFloor,
    setEditingFloor,
    preview,
    connectorType,
    setConnectorType,
  } = s;
  const { t, connectorName } = useI18n();
  return (
    <div className="flex min-h-12 shrink-0 items-center gap-2 border-b px-3 py-2">
      {/* プレビュー中は、ゲストページと同じ地図（階の切り替えもその中）を出すので、階のタブは隠して、何を見ているかだけ出す */}
      {preview && (
        <p className="min-w-0 truncate text-xs text-muted-foreground">
          {t("ゲストページの案内マップと同じ表示です")}
        </p>
      )}
      <div
        className={
          preview ? "hidden" : "flex h-9 min-w-0 shrink items-center gap-1"
        }
      >
        <SheetTabList
          label={t("階のタブ")}
          tabs={doc.floors.map((f) => ({
            id: f.id,
            name: f.name,
            extra: routeFloors.has(f.id) && (
              <span
                title={t("道案内の経路が通る階")}
                className="size-1.5 rounded-sm"
                style={{ background: GUIDE }}
              />
            ),
            // チェックで移った階の項目：その階のタブを光らせる
            className:
              focusMark?.floorId === f.id ? "ring-2 ring-offset-1" : undefined,
            style:
              focusMark?.floorId === f.id
                ? ({
                    "--tw-ring-color": focusMark.color,
                  } as React.CSSProperties)
                : undefined,
          }))}
          editingId={editingFloor}
          editable={!preview}
          hint={t(
            "ドラッグで並べ替え／ダブルクリックで名前を変更／右クリックでメニュー",
          )}
          onEdit={setEditingFloor}
          onRename={renameFloor}
          onMove={moveFloor}
          onMenu={(x, y, id) => {
            goFloor(id);
            setFloorMenu({ x, y, id });
          }}
          className="h-9 min-w-0"
          tabClassName="h-7 rounded-md border font-mono text-xs hover:bg-accent selected:border-primary selected:bg-primary selected:text-primary-foreground selected:hover:bg-primary"
          inputClassName="h-7 w-24 rounded-md border-2 border-primary bg-transparent px-3 text-xs font-medium"
        />
        {/* プレビュー中は地図の形を変えないよう、階を足す「＋」は出さない（階の切り替えはできる） */}
        {!preview && (
          <Hint text={t("フロアを追加")}>
            <Button
              variant="outline"
              size="icon"
              onPress={addFloor}
              aria-label={t("フロアを追加")}
              className="size-7 shrink-0"
            >
              <Plus className="size-3.5" />
            </Button>
          </Hint>
        )}
      </div>
      {!preview && tool === "connector" && (
        <>
          <span className="mx-1 h-5 w-px shrink-0 bg-border" />
          <ToggleGroup
            aria-label={t("置く種類")}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[connectorType]}
            onSelectionChange={(keys) => {
              const k = [...keys][0];
              if (k) setConnectorType(k as ConnectorType);
            }}
            className="shrink-0 gap-0 rounded-md border p-0.5"
          >
            {CONNECTOR_TYPES.map((ct) => (
              <Hint key={ct} text={connectorName(ct)}>
                <ToggleGroupItem
                  id={ct}
                  aria-label={connectorName(ct)}
                  className="selected:bg-accent selected:text-primary h-auto gap-1 rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent/60"
                >
                  <ConnectorIcon type={ct} className="size-3.5" />
                  <span className="hidden min-[1280px]:inline">
                    {connectorName(ct)}
                  </span>
                </ToggleGroupItem>
              </Hint>
            ))}
          </ToggleGroup>
          <span className="hidden min-w-0 truncate text-xs text-muted-foreground min-[1440px]:inline">
            {t("地図をクリックして置く（全部の階の同じ位置に置かれます）")}
          </span>
        </>
      )}
      {/* 名前で探す（⌘F）。プレビュー中は、ゲストページの地図の中で目的地を選ぶので出さない */}
      {preview ? (
        <span className="ml-auto" />
      ) : (
        <MapSearch
          doc={doc}
          inputRef={searchRef}
          floorName={floorName}
          nameOf={titleOf}
          onFocusObject={focusObject}
        />
      )}
      {/* 編集 ⇄ プレビュー 切り替え */}
      <ToggleGroup
        aria-label={t("表示の切り替え")}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[preview ? "preview" : "edit"]}
        onSelectionChange={(keys) => {
          const k = [...keys][0];
          if (k) switchPreview(k === "preview");
        }}
        className="shrink-0 gap-0.5 rounded-md border p-0.5"
      >
        <Hint text={t("編集")}>
          <ToggleGroupItem
            id="edit"
            aria-label={t("編集")}
            className="selected:bg-primary selected:text-primary-foreground selected:hover:bg-primary h-auto gap-1 rounded-md px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-accent"
          >
            <Pencil className="size-3.5" />
            <span className="hidden min-[1400px]:inline">{t("編集")}</span>
          </ToggleGroupItem>
        </Hint>
        <Hint text={t("お客さんから見た表示（プレビュー）")}>
          <ToggleGroupItem
            id="preview"
            aria-label={t("プレビュー")}
            className="selected:bg-primary selected:text-primary-foreground selected:hover:bg-primary h-auto gap-1 rounded-md px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-accent"
          >
            <Eye className="size-3.5" />
            <span className="hidden min-[1400px]:inline">
              {t("プレビュー")}
            </span>
          </ToggleGroupItem>
        </Hint>
      </ToggleGroup>
      {!sideOpen && (
        <Hint text={t("右の設定を出す（\\）")}>
          <Button
            variant="outline"
            size="icon"
            onPress={() => toggleSide(true)}
            aria-label={t("右の設定を出す")}
            className="size-8"
          >
            <PanelRightOpen className="size-4" />
          </Button>
        </Hint>
      )}
    </div>
  );
}
