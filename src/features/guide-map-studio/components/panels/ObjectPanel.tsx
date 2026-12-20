"use client";

import { Lock, LockOpen, Square } from "lucide-react";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";
import type { useEditOps } from "../../hooks/useEditOps";
import type { RoutePreview } from "../../hooks/useRoutePreview";
import type { StudioState } from "../../hooks/useStudioState";
import { useI18n } from "../../i18n/i18n";
import type { ConnectorObject, MapObject } from "../../type";
import { guessConnector } from "../../utils/editing";
import {
  bundleLinksOf,
  bundleMembersOf,
  CONNECTOR_TYPES,
  isConnector,
  markBoxOf,
} from "../../utils/guideMapDoc";
import { BundleCard } from "../parts/BundleCard";
import { CopyToFloorFold } from "../parts/CopyToFloorFold";
import { FoldSection } from "../parts/FoldSection";
import { Hint } from "../parts/Hint";
import { PositionFields } from "../parts/PositionFields";
import { ConnectorIcon } from "../parts/StudioIcons";
import { TOOLS } from "../toolbar/tools";
import {
  ConnectorMarkSize,
  ConnectorPanel,
  PropertyPanel,
} from "./PropertyPanel";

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
  patchSelected,
  unbundleConnectors,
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
  patchSelected: ReturnType<typeof useEditOps>["patchSelected"];
  unbundleConnectors: ReturnType<typeof useEditOps>["unbundleConnectors"];
  shownName: RoutePreview["shownName"];
}) {
  const {
    advancedOpen,
    setAdvancedOpen,
    saveViewPrefs,
    doc,
    selectedIds,
    setShowInfo,
    setSelectedIds,
  } = s;
  const { t, connectorName } = useI18n();
  // グループ（並んだエレベーターなど）：入っていれば、設定はグループの全部にまとめて反映する（位置・複製・削除は 1 つずつ）
  const links = isConnector(selected)
    ? bundleLinksOf(doc.objects, selected)
    : [];
  const grouped = links.length >= 2;
  // グループのうち、いまの階にあるもの（名前・色などは階ごとに持つので、この階の分をまとめて変える）
  const members = bundleMembersOf(doc.objects, selected);
  const memberIds = members.map((o) => o.id);
  const types = new Set(
    members.flatMap((o) => (isConnector(o) ? [o.connector] : [])),
  );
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
            {/* 固定（動かない・消せないようにする）。名前の右の鍵のボタンで切り替える（地図の鍵の印と同じ形） */}
            <Hint
              text={
                selected.locked
                  ? t("固定中（押すと外す）")
                  : t("固定する（動かないようにする）")
              }
            >
              <Toggle
                variant="outline"
                size="sm"
                isSelected={Boolean(selected.locked)}
                onChange={(on) => lockSelected(memberIds, on)}
                aria-label={
                  selected.locked
                    ? t("固定中（押すと外す）")
                    : t("固定する（動かないようにする）")
                }
                className="selected:border-primary selected:bg-accent selected:text-primary ml-auto size-8 shrink-0 rounded-md p-0"
              >
                {selected.locked ? (
                  <Lock className="size-4" />
                ) : (
                  <LockOpen className="size-4" />
                )}
              </Toggle>
            </Hint>
          </div>
        );
      })()}
      {/* グループに入っていれば、その印（地図の囲みと同じ色）と、まとめて選ぶ・解く */}
      {grouped && isConnector(selected) && selected.bundle && (
        <BundleCard
          count={links.length}
          typeName={
            types.size === 1 ? connectorName(selected.connector) : undefined
          }
          allSelected={false}
          onSelectAll={() => setSelectedIds(memberIds)}
          onUngroup={() => {
            if (selected.bundle) unbundleConnectors(selected.bundle);
          }}
        />
      )}
      {/* 基本：まず決めること。並びは部屋などと同じ（名前 → 位置 → 階段・EV の設定 → 名前の大きさ → 大きさ → 色 …） */}
      <PropertyPanel
        part="basic"
        key={`b-${selected.id}`}
        object={selected}
        onChange={(patch) =>
          grouped
            ? patchSelected(memberIds, patch)
            : updateObject(selected.id, patch)
        }
        onResize={(size) => {
          for (const m of members) setGeometry(m, size);
        }}
        connector={
          isConnector(selected) && (
            <ConnectorPanel
              connector={selected}
              floors={doc.floors}
              linkedFloorIds={doc.objects
                .filter((o) => isConnector(o) && o.link === selected.link)
                .map((o) => o.floor)}
              onType={(t) => changeConnectorType(links, t)}
              onDirection={(dir) =>
                setConnectorGroup(links, () => ({
                  direction: dir,
                }))
              }
              onToggleFloor={(floorId, on) =>
                toggleConnectorFloor(members.filter(isConnector), floorId, on)
              }
            />
          )
        }
        markSize={
          isConnector(selected) &&
          selected.shape === "pin" && (
            <ConnectorMarkSize
              connector={selected}
              onMarkSize={(size) =>
                setConnectorGroup(
                  links,
                  (o) =>
                    ({
                      ...markBoxOf(o),
                      ...size,
                    }) as Partial<ConnectorObject>,
                )
              }
            />
          )
        }
        onDelete={() => deleteObject(selected.id)}
        onDuplicate={() => duplicateSelected([selected.id])}
        onPreview={() => setShowInfo(true)}
        // 位置を座標で決める（くわしい設定を開かなくても、すぐ打ち込めるように）
        position={
          <PositionFields
            object={selected}
            onMove={(next) => setGeometry(selected, next)}
          />
        }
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

      {/* くわしい設定（開け閉めできる。開いたかどうかは覚えておく）。中は形の設定だけなので、形を持つ物のときだけ出す */}
      {selected.kind === "place" && !isConnector(selected) && (
        <AccordionItem
          isExpanded={advancedOpen}
          onExpandedChange={(open) => {
            setAdvancedOpen(open);
            saveViewPrefs({ advanced: open });
          }}
          className="mt-4 min-w-0 rounded-md border text-xs"
        >
          <AccordionTrigger className="gap-1.5 rounded-md px-2.5 py-2 text-left text-xs font-normal hover:bg-accent hover:no-underline">
            <span className="font-medium">{t("くわしい設定")}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              {t("形・目印（ピン）")}
            </span>
          </AccordionTrigger>
          <AccordionContent className="text-xs">
            <div className="space-y-3 border-t px-2.5 pt-3">
              <PropertyPanel
                part="advanced"
                key={`a-${selected.id}`}
                object={selected}
                onChange={(patch) =>
                  grouped
                    ? patchSelected(memberIds, patch)
                    : updateObject(selected.id, patch)
                }
                onDelete={() => deleteObject(selected.id)}
                onDuplicate={() => duplicateSelected([selected.id])}
                onPreview={() => setShowInfo(true)}
              />
            </div>
          </AccordionContent>
        </AccordionItem>
      )}
    </>
  );
}
