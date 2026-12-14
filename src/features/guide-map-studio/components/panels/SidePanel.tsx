"use client";

import { Eye, PanelRightClose, Pencil, Route, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { useEditOps } from "../../hooks/useEditOps";
import type { useFloorOps } from "../../hooks/useFloorOps";
import type { useGraphLink } from "../../hooks/useGraphLink";
import type { RoutePreview } from "../../hooks/useRoutePreview";
import type { StudioState } from "../../hooks/useStudioState";
import { useI18n } from "../../i18n/i18n";
import { GUIDE } from "../../utils/shared";
import { CopyToFloorFold } from "../parts/CopyToFloorFold";
import { Hint } from "../parts/Hint";
import { FloorPanel } from "./FloorPanel";
import { GuidePanel } from "./GuidePanel";
import { MultiSelectPanel } from "./MultiSelectPanel";
import { ObjectPanel } from "./ObjectPanel";

// 右の設定：「設定」「誘導」のタブで分け、中だけスクロールする。\ キーでしまえる
export function SidePanel({
  s,
  updateObject,
  deleteObject,
  deleteSelected,
  colorSelected,
  setGeometry,
  lockSelected,
  closedSelected,
  patchSelected,
  sizeSelected,
  duplicateSelected,
  setConnectorGroup,
  changeConnectorType,
  makeConnector,
  unmakeConnector,
  copyToFloor,
  toggleConnectorFloor,
  bundleConnectors,
  unbundleConnectors,
  goFloor,
  renameFloor,
  duplicateFloor,
  addFloorWithOutline,
  outlinesOf,
  deleteFloor,
  setFloorGroup,
  previewCrowd,
  shownName,
  route,
  toggleSide,
  setRouteStart,
}: {
  s: StudioState;
  updateObject: ReturnType<typeof useEditOps>["updateObject"];
  deleteObject: ReturnType<typeof useEditOps>["deleteObject"];
  deleteSelected: ReturnType<typeof useEditOps>["deleteSelected"];
  colorSelected: ReturnType<typeof useEditOps>["colorSelected"];
  setGeometry: ReturnType<typeof useEditOps>["setGeometry"];
  lockSelected: ReturnType<typeof useEditOps>["lockSelected"];
  closedSelected: ReturnType<typeof useEditOps>["closedSelected"];
  patchSelected: ReturnType<typeof useEditOps>["patchSelected"];
  sizeSelected: ReturnType<typeof useEditOps>["sizeSelected"];
  duplicateSelected: ReturnType<typeof useEditOps>["duplicateSelected"];
  setConnectorGroup: ReturnType<typeof useEditOps>["setConnectorGroup"];
  changeConnectorType: ReturnType<typeof useEditOps>["changeConnectorType"];
  makeConnector: ReturnType<typeof useEditOps>["makeConnector"];
  unmakeConnector: ReturnType<typeof useEditOps>["unmakeConnector"];
  copyToFloor: ReturnType<typeof useEditOps>["copyToFloor"];
  toggleConnectorFloor: ReturnType<typeof useEditOps>["toggleConnectorFloor"];
  bundleConnectors: ReturnType<typeof useEditOps>["bundleConnectors"];
  unbundleConnectors: ReturnType<typeof useEditOps>["unbundleConnectors"];
  goFloor: ReturnType<typeof useFloorOps>["goFloor"];
  renameFloor: ReturnType<typeof useFloorOps>["renameFloor"];
  duplicateFloor: ReturnType<typeof useFloorOps>["duplicateFloor"];
  addFloorWithOutline: ReturnType<typeof useFloorOps>["addFloorWithOutline"];
  outlinesOf: ReturnType<typeof useFloorOps>["outlinesOf"];
  deleteFloor: ReturnType<typeof useFloorOps>["deleteFloor"];
  setFloorGroup: ReturnType<typeof useGraphLink>["setFloorGroup"];
  previewCrowd: RoutePreview["previewCrowd"];
  shownName: RoutePreview["shownName"];
  route: RoutePreview;
  toggleSide: (open?: boolean) => void;
  setRouteStart: (id: string) => void;
}) {
  const {
    doc,
    sideTab,
    setSideTab,
    selectedIds,
    setSelectedIds,
    setMenu,
    setShowInfo,
    setHelpOpen,
    preview,
    floor,
    selected,
  } = s;
  const { t } = useI18n();
  return (
    <aside
      data-keep-selection
      // 狭い画面（lg 未満）では地図の幅を削らないよう、地図の上に重ねて出す（右上の「右の設定をしまう」で閉じられる）。下端は地図の下の帯（拡大縮小）の上で止める
      className="flex w-[320px] shrink-0 flex-col overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_-18px_rgba(0,0,0,0.25)] max-lg:absolute max-lg:top-3 max-lg:right-3 max-lg:bottom-14 max-lg:z-40 max-lg:max-w-[calc(100%-1.5rem)] max-lg:shadow-xl"
    >
      <Tabs
        selectedKey={sideTab}
        onSelectionChange={(key) => setSideTab(key as "settings" | "guide")}
        className="min-h-0 flex-1 gap-0"
      >
        <div className="flex h-12 shrink-0 items-center gap-1 border-b px-2">
          <TabsList
            aria-label={t("右の設定")}
            className="h-auto gap-0.5 bg-transparent p-0.5 text-inherit"
          >
            {(
              [
                { key: "settings", label: t("設定"), Icon: Pencil },
                { key: "guide", label: t("誘導"), Icon: Route },
              ] as const
            ).map(({ key, label, Icon }) => (
              <TabsTrigger
                key={key}
                id={key}
                className="selected:bg-accent selected:text-primary selected:shadow-none gap-1.5 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent/60"
              >
                <Icon className="size-3.5" />
                {label}
                {/* 誘導で混雑を試しているときは印を付ける */}
                {key === "guide" && Object.keys(previewCrowd).length > 0 && (
                  <span
                    className="size-1.5 rounded-full"
                    style={{ background: GUIDE }}
                  />
                )}
              </TabsTrigger>
            ))}
          </TabsList>
          <span className="flex-1" />
          <Hint text={t("右の設定をしまう（\\）")}>
            <Button
              variant="ghost"
              size="icon"
              onPress={() => toggleSide(false)}
              aria-label={t("右の設定をしまう")}
              className="size-8 text-muted-foreground hover:text-foreground"
            >
              <PanelRightClose className="size-4" />
            </Button>
          </Hint>
        </div>
        <div className="studio-thin-scroll relative min-h-0 flex-1 overflow-y-auto px-4">
          <TabsContent
            id="settings"
            className="mt-0 focus-visible:ring-0 focus-visible:ring-offset-0 [&>div:first-child]:border-t-0"
          >
            {preview && (
              <div className="border-t py-6">
                <h2 className="mb-4 flex items-center gap-2 font-mono text-[11px] font-normal tracking-[0.16em] text-muted-foreground">
                  <Eye className="size-4" />
                  {t("プレビュー中")}
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t(
                    "お客さんから見たときの表示です。説明を書いた項目は、タップすると説明が出ます。戻るときは地図の上の「編集」を押します。",
                  )}
                </p>
              </div>
            )}
            {!preview && (
              <div className="border-t py-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="font-mono text-[11px] font-normal tracking-[0.16em] text-muted-foreground">
                    {selectedIds.length > 1
                      ? t("選択中（{n}件）", { n: selectedIds.length })
                      : selected
                        ? t("選択中の項目")
                        : t("設定")}
                  </h2>
                  {selectedIds.length > 0 && (
                    <Hint text={t("選択を外す（Esc）")}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onPress={() => {
                          setSelectedIds([]);
                          setShowInfo(false);
                          setMenu(null);
                        }}
                        className="-my-1 h-auto gap-1 px-1.5 py-1 text-xs font-normal text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-3.5" />
                        {t("選択を外す")}
                      </Button>
                    </Hint>
                  )}
                </div>
                {selectedIds.length > 1 && doc.floors.length > 1 && (
                  <CopyToFloorFold
                    className="mb-3"
                    floors={doc.floors.filter(
                      (f) => f.id !== doc.activeFloorId,
                    )}
                    onCopy={(floorId) => copyToFloor(selectedIds, floorId)}
                  />
                )}
                {selectedIds.length > 1 ? (
                  <MultiSelectPanel
                    s={s}
                    deleteSelected={deleteSelected}
                    colorSelected={colorSelected}
                    lockSelected={lockSelected}
                    closedSelected={closedSelected}
                    patchSelected={patchSelected}
                    setGeometry={setGeometry}
                    sizeSelected={sizeSelected}
                    duplicateSelected={duplicateSelected}
                    bundleConnectors={bundleConnectors}
                    unbundleConnectors={unbundleConnectors}
                  />
                ) : selected ? (
                  <ObjectPanel
                    s={s}
                    selected={selected}
                    updateObject={updateObject}
                    deleteObject={deleteObject}
                    setGeometry={setGeometry}
                    lockSelected={lockSelected}
                    duplicateSelected={duplicateSelected}
                    setConnectorGroup={setConnectorGroup}
                    changeConnectorType={changeConnectorType}
                    makeConnector={makeConnector}
                    unmakeConnector={unmakeConnector}
                    copyToFloor={copyToFloor}
                    toggleConnectorFloor={toggleConnectorFloor}
                    patchSelected={patchSelected}
                    unbundleConnectors={unbundleConnectors}
                    shownName={shownName}
                  />
                ) : (
                  <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                    <p>
                      {t(
                        "地図の項目をクリックすると、ここで名前・説明・色などを変えられます。",
                      )}
                    </p>
                    <Button
                      variant="link"
                      onPress={() => setHelpOpen(true)}
                      className="h-auto p-0 text-xs font-normal"
                    >
                      {t("わからないときは「使い方（Q&A）」を見る")} →
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* 階の設定（名前・複製・削除）。部屋や階段などを選んでいる間は、その物の設定だけを出す（階はフロアタブの右クリックでも変えられる） */}
            {floor && !preview && selectedIds.length === 0 && (
              <FloorPanel
                s={s}
                floor={floor}
                renameFloor={renameFloor}
                duplicateFloor={duplicateFloor}
                addFloorWithOutline={addFloorWithOutline}
                outlinesOf={outlinesOf}
                deleteFloor={deleteFloor}
                setFloorGroup={setFloorGroup}
              />
            )}
          </TabsContent>
          <TabsContent
            id="guide"
            className="mt-0 focus-visible:ring-0 focus-visible:ring-offset-0 [&>div:first-child]:border-t-0"
          >
            <GuidePanel
              route={route}
              doc={doc}
              goFloor={goFloor}
              onStart={setRouteStart}
            />
          </TabsContent>
        </div>
      </Tabs>
    </aside>
  );
}
