"use client";

import { Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Disclosure,
  DisclosureHeader,
  DisclosurePanel,
} from "@/components/ui/disclosure";
import { cn } from "@/lib/utils";
import type { useEditOps } from "../../hooks/useEditOps";
import type { RoutePreview } from "../../hooks/useRoutePreview";
import type { StudioState } from "../../hooks/useStudioState";
import { useI18n } from "../../i18n/i18n";
import type { ConnectorObject, MapObject, PlaceObject } from "../../type";
import { guessConnector } from "../../utils/editing";
import {
  bboxOf,
  CONNECTOR_TYPES,
  isConnector,
  markBoxOf,
} from "../../utils/guideMapDoc";
import { CopyToFloorFold } from "../parts/CopyToFloorFold";
import { NumField } from "../parts/Fields";
import { FoldSection } from "../parts/FoldSection";
import { ConnectorIcon } from "../parts/StudioIcons";
import { TOOLS } from "../toolbar/tools";
import { ConnectorPanel, PropertyPanel } from "./PropertyPanel";

// 右の設定：1 つ選んでいる物の設定（見出し・階段など・名前や色など・階段・EVとして使う・別の階へコピー・くわしい設定）
export function ObjectPanel({
  s,
  selected,
  updateObject,
  deleteObject,
  setGeometry,
  lockSelected,
  duplicateSelected,
  setConnectorGroup,
  changeConnectorType,
  makeConnector,
  unmakeConnector,
  copyToFloor,
  toggleConnectorFloor,
  shownName,
}: {
  s: StudioState;
  /** 選んでいる物（1 つ） */
  selected: MapObject;
  updateObject: ReturnType<typeof useEditOps>["updateObject"];
  deleteObject: ReturnType<typeof useEditOps>["deleteObject"];
  setGeometry: ReturnType<typeof useEditOps>["setGeometry"];
  lockSelected: ReturnType<typeof useEditOps>["lockSelected"];
  duplicateSelected: ReturnType<typeof useEditOps>["duplicateSelected"];
  setConnectorGroup: ReturnType<typeof useEditOps>["setConnectorGroup"];
  changeConnectorType: ReturnType<typeof useEditOps>["changeConnectorType"];
  makeConnector: ReturnType<typeof useEditOps>["makeConnector"];
  unmakeConnector: ReturnType<typeof useEditOps>["unmakeConnector"];
  copyToFloor: ReturnType<typeof useEditOps>["copyToFloor"];
  toggleConnectorFloor: ReturnType<typeof useEditOps>["toggleConnectorFloor"];
  shownName: RoutePreview["shownName"];
}) {
  const {
    advancedOpen,
    setAdvancedOpen,
    saveViewPrefs,
    doc,
    selectedIds,
    setShowInfo,
  } = s;
  const { t, connectorName } = useI18n();
  return (
    <>
      {/* 見出し：種類のアイコンと名前 */}
      {(() => {
        const toolOf = isConnector(selected)
          ? TOOLS.find((x) => x.key === "connector")
          : selected.kind === "place"
            ? TOOLS.find(
                (x) =>
                  x.key ===
                  (selected.shape === "pin"
                    ? "pin"
                    : selected.shape === "circle"
                      ? "circle"
                      : "rect"),
              )
            : selected.kind === "area"
              ? TOOLS.find((x) => x.key === "area")
              : TOOLS.find((x) => x.key === "text");
        const Icon = toolOf?.Icon ?? Square;
        return (
          <div className="mb-4 flex items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
              {isConnector(selected) ? (
                <ConnectorIcon type={selected.connector} className="size-4" />
              ) : (
                <Icon className="size-4" />
              )}
            </span>
            {selected.kind === "area" ? (
              // 範囲は名前を持たないので、種類（範囲）だけを出す
              <span className="min-w-0 truncate text-sm font-medium">
                {t(toolOf?.label ?? "")}
              </span>
            ) : (
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {shownName(selected) || t("（名前なし）")}
                </span>
                <span className="block text-[11px] text-muted-foreground">
                  {isConnector(selected)
                    ? connectorName(selected.connector)
                    : t(toolOf?.label ?? "")}
                </span>
              </span>
            )}
          </div>
        );
      })()}
      {/* 基本：まず決めること */}
      {isConnector(selected) && (
        <div className="mb-3">
          <ConnectorPanel
            connector={selected}
            floors={doc.floors}
            linkedFloorIds={doc.objects
              .filter((o) => isConnector(o) && o.link === selected.link)
              .map((o) => o.floor)}
            onType={(t) => changeConnectorType(selected.link, t)}
            onDirection={(dir) =>
              setConnectorGroup(selected.link, () => ({
                direction: dir,
              }))
            }
            onMarkSize={(size) =>
              setConnectorGroup(
                selected.link,
                (o) =>
                  ({
                    ...markBoxOf(o),
                    ...size,
                  }) as Partial<ConnectorObject>,
              )
            }
            onToggleFloor={(floorId, on) =>
              toggleConnectorFloor(selected, floorId, on)
            }
          />
        </div>
      )}
      <PropertyPanel
        part="basic"
        key={`b-${selected.id}`}
        object={selected}
        onLock={(on) => lockSelected([selected.id], on)}
        onChange={(patch) => updateObject(selected.id, patch)}
        onResize={(size) => setGeometry(selected, size)}
        onDelete={() => deleteObject(selected.id)}
        onDuplicate={() => duplicateSelected([selected.id])}
        onPreview={() => setShowInfo(true)}
      />

      {/* 階段・EVとして使う／別の階へコピー：いつも使う操作ではないので、たたんでおく */}
      <div className="mt-3 space-y-2">
        {selected.kind === "place" && selected.shape !== "pin" && (
          <FoldSection
            title={
              <>
                <ConnectorIcon
                  type={
                    isConnector(selected)
                      ? selected.connector
                      : (guessConnector(selected.title) ?? "stairs")
                  }
                  className="size-3.5"
                />
                {t("階段・EVとして使う")}
              </>
            }
          >
            {isConnector(selected) ? (
              <Button
                variant="outline"
                size="sm"
                onPress={() => unmakeConnector(selected)}
                className="h-auto w-full px-2 py-1.5 text-xs font-normal whitespace-normal"
              >
                {t("階段・EVとして使うのをやめて、普通の{shape}に戻す", {
                  shape:
                    selected.shape === "circle"
                      ? t("丸い区画")
                      : t("部屋・区画"),
                })}
              </Button>
            ) : (
              <>
                <p className="mb-1.5 leading-relaxed text-muted-foreground">
                  {t("選ぶと、全部の階の同じ位置に置かれます。")}
                </p>
                <div className="flex flex-wrap gap-1">
                  {CONNECTOR_TYPES.map((ct) => (
                    <Button
                      key={ct}
                      variant="outline"
                      size="sm"
                      onPress={() => makeConnector(selected.id, ct)}
                      className={cn(
                        "h-7 gap-1 px-2 text-xs font-normal",
                        guessConnector(selected.title) === ct &&
                          "border-primary text-primary",
                      )}
                    >
                      <ConnectorIcon type={ct} className="size-3.5" />
                      {t("{type}にする", {
                        type: connectorName(ct),
                      })}
                    </Button>
                  ))}
                </div>
              </>
            )}
          </FoldSection>
        )}
        {doc.floors.length > 1 && (
          <CopyToFloorFold
            floors={doc.floors.filter((f) => f.id !== doc.activeFloorId)}
            onCopy={(floorId) => copyToFloor(selectedIds, floorId)}
          />
        )}
      </div>

      {/* くわしい設定（開け閉めできる。開いたかどうかは覚えておく） */}
      <Disclosure
        isExpanded={advancedOpen}
        onExpandedChange={(open) => {
          setAdvancedOpen(open);
          saveViewPrefs({ advanced: open });
        }}
        className="mt-4 min-w-0 rounded-md border text-xs"
      >
        <DisclosureHeader className="gap-1.5 rounded-md px-2.5 py-2 text-left text-xs font-normal hover:bg-accent hover:no-underline">
          <span className="font-medium">{t("くわしい設定")}</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {t("位置、形、固定 など")}
          </span>
        </DisclosureHeader>
        {/* 中で設定されているものは、閉じていても印で分かるように */}
        {!advancedOpen && selected.locked && (
          <div className="flex flex-wrap gap-1 px-2.5 pb-2">
            <span className="rounded bg-accent px-1.5 py-0.5">
              {t("固定中")}
            </span>
          </div>
        )}
        <DisclosurePanel className="text-xs">
          <div className="space-y-3 border-t px-2.5 pt-3">
            {/* 位置・大きさ（定規と同じ座標） */}
            {(() => {
              const o = selected;
              const pointLike =
                o.kind === "text" || (o.kind === "place" && o.shape === "pin");
              const bb =
                o.kind === "area" || o.kind === "route"
                  ? bboxOf(o.points)
                  : null;
              const left = pointLike
                ? (o as PlaceObject).x
                : bb
                  ? bb.x
                  : (o as PlaceObject).x - (o as PlaceObject).w / 2;
              const top = pointLike
                ? (o as PlaceObject).y
                : bb
                  ? bb.y
                  : (o as PlaceObject).y - (o as PlaceObject).h / 2;
              return (
                <div>
                  <span className="text-muted-foreground">
                    {pointLike ? t("位置") : t("位置（左上）")}
                  </span>
                  <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5">
                    <NumField
                      label="X"
                      value={left}
                      disabled={o.locked}
                      onCommit={(v) => setGeometry(o, { left: v })}
                    />
                    <NumField
                      label="Y"
                      value={top}
                      disabled={o.locked}
                      onCommit={(v) => setGeometry(o, { top: v })}
                    />
                    {bb && (
                      <span className="col-span-2 font-mono text-[11px] text-muted-foreground">
                        W {Math.round(bb.w)} H {Math.round(bb.h)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}
            <PropertyPanel
              part="advanced"
              key={`a-${selected.id}`}
              object={selected}
              onLock={(on) => lockSelected([selected.id], on)}
              onChange={(patch) => updateObject(selected.id, patch)}
              onDelete={() => deleteObject(selected.id)}
              onDuplicate={() => duplicateSelected([selected.id])}
              onPreview={() => setShowInfo(true)}
            />
          </div>
        </DisclosurePanel>
      </Disclosure>
    </>
  );
}
