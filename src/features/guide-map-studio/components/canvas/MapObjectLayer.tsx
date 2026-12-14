"use client";

import { EyeOff, Group, Lock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { useCanvasPointer } from "../../hooks/useCanvasPointer";
import type { useCheck } from "../../hooks/useCheck";
import type { useFloorOps } from "../../hooks/useFloorOps";
import type { RoutePreview } from "../../hooks/useRoutePreview";
import type { StudioState } from "../../hooks/useStudioState";
import { useI18n } from "../../i18n/i18n";
import type { ConnectorObject, PlaceObject, TextObject } from "../../type";
import {
  anchorOf,
  areaPalette,
  hasInfo,
  isConnector,
  MAP_WALL,
  markBoxOf,
  markOf,
  paletteOf,
  shownColorOf,
  toPointsAttr,
} from "../../utils/guideMapDoc";
import { connectorRoomLayout, roomLabel } from "../../utils/roomLabel";
import { BUNDLE, GUIDE, SEL } from "../../utils/shared";
import { Hint } from "../parts/Hint";
import { ConnectorIcon, KIND_ICON } from "../parts/StudioIcons";
import {
  objFill,
  objLine,
  PinDot,
  ResizeHandles,
  splitTitle,
} from "./CanvasParts";

// 地図の物の層：場所（ピン・部屋・階段など）・範囲の外枠・チェックの印・大きさのハンドル・文字・道案内の目印・ガイド線・情報カード
export function MapObjectLayer({
  s,
  goFloor,
  onResizeDown,
  resizable,
  floorName,
  routeMarks,
  focusMark,
}: {
  s: StudioState;
  goFloor: ReturnType<typeof useFloorOps>["goFloor"];
  onResizeDown: ReturnType<typeof useCanvasPointer>["onResizeDown"];
  resizable: ReturnType<typeof useCanvasPointer>["resizable"];
  floorName: RoutePreview["floorName"];
  routeMarks: RoutePreview["routeMarks"];
  focusMark: ReturnType<typeof useCheck>["focusMark"];
}) {
  const {
    doc,
    selectedIds,
    zoom,
    showInfo,
    setShowInfo,
    guides,
    preview,
    worldW,
    worldH,
    objects,
    buildingIds,
    selectedId,
    selected,
  } = s;
  const { t, connectorName } = useI18n();
  // グループ（並んだエレベーターなど）の囲み：この階にある組が 2 つ以上のグループだけ。編集中だけ出す（プレビュー・書き出し・お客さんの画面には出さない）
  const bundles = preview
    ? []
    : [
        ...objects
          .filter(
            (o): o is ConnectorObject => isConnector(o) && Boolean(o.bundle),
          )
          .reduce((m, o) => {
            const list = m.get(o.bundle as string) ?? [];
            list.push(o);
            return m.set(o.bundle as string, list);
          }, new Map<string, ConnectorObject[]>()),
      ]
        .filter(([, list]) => new Set(list.map((o) => o.link)).size >= 2)
        .map(([id, list]) => {
          // ピンは印と下の名前、部屋の形は部屋の大きさで囲む
          const boxes = list.map((o) => {
            if (o.shape !== "pin")
              return {
                x0: o.x - o.w / 2,
                y0: o.y - o.h / 2,
                x1: o.x + o.w / 2,
                y1: o.y + o.h / 2,
              };
            const mb = markBoxOf(o);
            return {
              x0: o.x - mb.w / 2,
              y0: o.y - mb.h / 2,
              x1: o.x + mb.w / 2,
              y1: o.y + mb.h / 2 + 4 + 14 * (o.labelScale ?? 1),
            };
          });
          const pad = 8;
          return {
            id,
            selected: list.some((o) => selectedIds.includes(o.id)),
            left: Math.min(...boxes.map((b) => b.x0)) - pad,
            top: Math.min(...boxes.map((b) => b.y0)) - pad,
            right: Math.max(...boxes.map((b) => b.x1)) + pad,
            bottom: Math.max(...boxes.map((b) => b.y1)) + pad,
          };
        });
  return (
    <>
      {bundles.map((b) => (
        <div
          key={b.id}
          aria-hidden
          className="pointer-events-none absolute z-[19] rounded-lg border-dashed"
          style={{
            left: b.left,
            top: b.top,
            width: b.right - b.left,
            height: b.bottom - b.top,
            borderColor: BUNDLE,
            borderWidth: b.selected ? 2 : 1.5,
            background: `color-mix(in srgb, ${BUNDLE} ${b.selected ? 10 : 6}%, transparent)`,
          }}
        >
          <span
            className="absolute -top-px left-2 flex -translate-y-full items-center gap-0.5 rounded-t px-1 py-px text-[9px] font-medium whitespace-nowrap text-white"
            style={{ background: BUNDLE }}
          >
            <Group className="size-2.5" />
            {t("グループ")}
          </span>
        </div>
      ))}
      {/* 場所（ピン / 四角 / 丸）—「上質な図面」風：面の色＋選んだ色はごく薄く、細い線と左の色帯、等幅の番号 */}
      {objects
        .filter((o): o is PlaceObject => o.kind === "place")
        .map((o) => {
          const pal = paletteOf(shownColorOf(o));
          const sel = !preview && selectedIds.includes(o.id);
          const tapped = preview && showInfo && selectedId === o.id;
          const line = objLine(pal.fill);
          const selStyle = sel
            ? {
                outline: `1.5px solid ${SEL}`,
                outlineOffset: 2,
              }
            : {};
          if (isConnector(o)) {
            const linked = doc.floors.filter((f) =>
              doc.objects.some(
                (x) => isConnector(x) && x.link === o.link && x.floor === f.id,
              ),
            );
            const floorsLabel =
              linked.length < 2
                ? t("未接続")
                : linked.length > 2
                  ? `${linked[0].name}–${linked[linked.length - 1].name}`
                  : linked.map((f) => f.name).join("・");
            const label = o.title || connectorName(o.connector);
            if (o.shape !== "pin") {
              // 四角／丸の階段・エレベーター：部屋と同じ図面風の面に、線画アイコン＋名前＋つながる階。
              // アイコンと名前は、部屋のときと同じく部屋の大きさに合わせた大きさにする（階段・EV にしても小さくならないように）
              const box = connectorRoomLayout(o, label);
              return (
                <div
                  key={o.id}
                  className={cn(
                    "absolute z-20 flex flex-col items-center justify-center gap-1 text-center",
                    o.shape === "circle" ? "rounded-full" : "rounded-md",
                  )}
                  style={{
                    left: o.x - o.w / 2,
                    top: o.y - o.h / 2,
                    width: o.w,
                    height: o.h,
                    background: objFill(pal.fill),
                    border: `1px solid ${line}`,
                    color: "var(--studio-text-primary)",
                    ...selStyle,
                  }}
                >
                  {!preview && o.locked && (
                    <Lock
                      aria-label={t("固定中")}
                      className="absolute top-1.5 right-1.5 size-3 text-muted-foreground"
                    />
                  )}
                  <ConnectorIcon
                    type={o.connector}
                    className="shrink-0"
                    style={{
                      color: line,
                      width: box.icon,
                      height: box.icon,
                    }}
                  />
                  {box.lines.length > 0 && (
                    <span
                      className="max-w-full px-2 leading-[1.2] tracking-[0.04em]"
                      style={{ fontSize: box.size }}
                    >
                      {box.lines.map((ln) => (
                        <span key={ln} className="block truncate">
                          {ln}
                        </span>
                      ))}
                    </span>
                  )}
                  {!preview && (
                    <span
                      className={cn(
                        "max-w-full truncate px-2 font-mono text-[10px] tracking-[0.08em]",
                        linked.length < 2
                          ? "text-primary"
                          : "text-muted-foreground",
                      )}
                    >
                      {floorsLabel}
                    </span>
                  )}
                </div>
              );
            }
            // ピン型の階段・エレベーター：細い線の正方形に線画アイコン、下に等幅の小さな名前。
            // 行き先の階は、名前が長くなって隣の部屋に重ならないよう、選んだときと、つながっていない（未接続）ときだけ出す
            const mb = markBoxOf(o);
            return (
              <div
                key={o.id}
                className="absolute z-[25]"
                style={{
                  left: o.x - mb.w / 2,
                  top: o.y - mb.h / 2,
                  width: mb.w,
                  height: mb.h,
                }}
              >
                <span
                  className="flex size-full items-center justify-center rounded-md"
                  style={{
                    background: "var(--studio-surface)",
                    border: `1px solid ${line}`,
                    color: line,
                    ...selStyle,
                  }}
                >
                  <ConnectorIcon
                    type={o.connector}
                    style={{
                      width: Math.min(mb.w, mb.h) * 0.56,
                      height: Math.min(mb.w, mb.h) * 0.56,
                    }}
                  />
                </span>
                <span
                  className="absolute top-full left-1/2 mt-1 flex -translate-x-1/2 items-center gap-1.5 rounded-sm bg-background/85 px-1 font-mono tracking-[0.08em] whitespace-nowrap"
                  style={{ fontSize: 10 * (o.labelScale ?? 1) }}
                >
                  <span
                    style={{
                      color: "var(--studio-text-primary)",
                    }}
                  >
                    {label}
                  </span>
                  {!preview && (sel || linked.length < 2) && (
                    <span
                      className={
                        linked.length < 2
                          ? "text-primary"
                          : "text-muted-foreground"
                      }
                    >
                      {floorsLabel}
                    </span>
                  )}
                </span>
              </div>
            );
          }
          // 案内から外した場所（編集中だけ薄く見せる）
          const dimmed = Boolean(o.closed) && !preview;
          if (o.shape === "pin") {
            // 単独のピン：小さな点＋細い輪（中心が x,y）。名前は上に小さく
            return (
              <div
                key={o.id}
                className="absolute z-20"
                // 案内から外した目印は薄くする
                style={{
                  left: o.x,
                  top: o.y,
                  ...(dimmed ? { opacity: 0.55 } : {}),
                }}
              >
                {o.title && (
                  <span
                    className="absolute left-1/2 max-w-[160px] -translate-x-1/2 truncate rounded-md border bg-card px-2 py-0.5 tracking-[0.04em]"
                    style={{
                      // 目印の上に少しすき間をあけて出す（目印を大きくしても重ならない）
                      bottom: 9 * (o.markScale ?? 1) + 3,
                      fontSize: 11 * (o.labelScale ?? 1),
                      color: "var(--studio-text-primary)",
                      borderColor: sel ? SEL : "var(--studio-divider)",
                    }}
                  >
                    {o.title}
                  </span>
                )}
                <PinDot
                  color={pal.fill}
                  line={line}
                  sel={sel}
                  tapped={tapped}
                  scale={o.markScale ?? 1}
                />
              </div>
            );
          }
          // 四角／丸（部屋・区画）。トイレなどは tolo-web と同じマークを名前の上に出す
          const parts = splitTitle(o.title);
          const Mark = KIND_ICON[markOf(o)];
          const markScale = o.markScale ?? 1;
          const markSize =
            Math.max(12, Math.min(28, Math.min(o.w, o.h) * 0.3)) * markScale;
          // 名前（無ければ番号）は部屋の大きさに合わせた大きさで、入らなければ 2 行に分ける（roomLabel.ts）。
          // 名前より上の目印（18px）とマークの分は、名前に使える高さから引く（すき間は 6px）
          const label = roomLabel(parts.name || parts.num, o.w, o.h, {
            reserved:
              (o.pin ? 18 * markScale + 6 : 0) + (Mark ? markSize + 6 : 0),
            spacing: parts.name ? 0.04 : 0.12,
            mono: !parts.name,
            // 名前の大きさを変えたら、その大きさで 1 行か 2 行かを決め直す
            scale: o.labelScale ?? 1,
          });
          return (
            <div
              key={o.id}
              className={cn(
                "absolute z-20 flex flex-col items-center justify-center gap-1.5 text-center",
                o.shape === "circle" ? "rounded-full" : "rounded-md",
              )}
              style={{
                left: o.x - o.w / 2,
                top: o.y - o.h / 2,
                width: o.w,
                height: o.h,
                background: objFill(pal.fill),
                border: `1px ${dimmed ? "dashed" : "solid"} ${line}`,
                // 左の辺に 3px の色帯（丸には付けない）
                ...(o.shape === "circle"
                  ? {}
                  : {
                      borderLeft: `3px ${dimmed ? "dashed" : "solid"} ${pal.fill}`,
                    }),
                color: "var(--studio-text-primary)",
                // 案内から外した場所は、編集中だけ薄くして見分けられるようにする
                // （お客さんの画面とプレビューでは、ほかの場所と同じ色で出す）
                ...(dimmed ? { opacity: 0.55 } : {}),
                ...selStyle,
              }}
            >
              {!preview && (o.locked || o.closed) && (
                <span className="absolute top-1.5 right-1.5 flex gap-1 text-muted-foreground">
                  {o.closed && (
                    <EyeOff
                      aria-label={t("案内から外しています")}
                      className="size-3"
                    />
                  )}
                  {o.locked && (
                    <Lock aria-label={t("固定中")} className="size-3" />
                  )}
                </span>
              )}
              {/* 部屋番号：左上に等幅で小さく（名前が番号だけのときは中央に大きめ） */}
              {parts.num && parts.name && (
                <span className="absolute top-1.5 left-2.5 font-mono text-[10px] tracking-[0.1em] text-muted-foreground">
                  {parts.num}
                </span>
              )}
              {o.pin && (
                <PinDot
                  color={pal.fill}
                  line={line}
                  sel={false}
                  tapped={tapped}
                  inline
                  scale={markScale}
                />
              )}
              {Mark && (
                <Mark
                  aria-hidden
                  className="shrink-0"
                  style={{
                    width: markSize,
                    height: markSize,
                    color: line,
                  }}
                />
              )}
              {label.lines.length > 0 && (
                <span
                  className={cn(
                    "max-w-full px-2 leading-[1.2]",
                    parts.name
                      ? "tracking-[0.04em]"
                      : "font-mono tracking-[0.12em]",
                  )}
                  style={{ fontSize: label.size }}
                >
                  <span className="block truncate">{label.lines[0]}</span>
                  {label.lines[1] && (
                    <span className="block truncate">{label.lines[1]}</span>
                  )}
                </span>
              )}
            </div>
          );
        })}

      {/* 範囲の外枠の線：部屋・区画や目印より手前に描き、重なっても隠れないようにする（押すのは下の範囲で受ける） */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[26] overflow-visible"
        width={worldW}
        height={worldH}
      >
        {objects.map((o) => {
          if (o.kind !== "area" || o.points.length < 3) return null;
          const isBuilding = buildingIds.has(o.id);
          const sel = !preview && selectedIds.includes(o.id);
          // 通行止めだけ点線で区別する
          return (
            <polygon
              key={o.id}
              points={toPointsAttr(o.points)}
              fill="none"
              stroke={
                sel ? SEL : isBuilding ? MAP_WALL : areaPalette(o.color).stroke
              }
              strokeWidth={sel ? 1.5 : isBuilding ? 3 : 1.5}
              strokeDasharray={sel ? undefined : o.closed ? "6 3" : undefined}
              strokeLinejoin="round"
            />
          );
        })}
      </svg>
      {/* チェックで移った場所の印：重さの色の太い輪で、動かさずに示す（次の項目を押すと、その場所の印に替わる） */}
      {focusMark?.boxes.map((b, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: 1 つの項目の場所（多くて 2 つ）を並べるだけで、並びは変わらない
          key={i}
          aria-hidden
          className="pointer-events-none absolute z-[27] rounded-lg"
          style={{
            left: b.l - 10 / zoom,
            top: b.t - 10 / zoom,
            width: b.r - b.l + 20 / zoom,
            height: b.b - b.t + 20 / zoom,
            border: `${3 / zoom}px solid ${focusMark.color}`,
            boxShadow: `0 0 0 ${6 / zoom}px color-mix(in srgb, ${focusMark.color} 28%, transparent)`,
          }}
        />
      ))}
      {/* 四角/丸 のリサイズハンドル */}
      {resizable && (
        <ResizeHandles
          id={resizable.id}
          x={resizable.x}
          y={resizable.y}
          w={resizable.w}
          h={resizable.h}
          zoom={zoom}
          onStart={onResizeDown}
        />
      )}

      {/* テキスト */}
      {objects
        .filter((o): o is TextObject => o.kind === "text")
        .map((o) => {
          const pal = paletteOf(shownColorOf(o));
          const sel = !preview && selectedIds.includes(o.id);
          return (
            <div
              key={o.id}
              className="absolute z-20 -translate-x-1/2 -translate-y-1/2 font-normal tracking-[0.06em] whitespace-nowrap"
              style={{
                left: o.x,
                top: o.y,
                fontSize: o.size,
                color: `color-mix(in srgb, ${pal.fill} 35%, var(--studio-text-primary))`,
                outline: sel ? `1.5px solid ${SEL}` : undefined,
                outlineOffset: 4,
                borderRadius: 6,
              }}
            >
              {o.title || t("テキスト")}
            </div>
          );
        })}

      {/* 道案内の目印（出発・目的地・乗り換え。乗り換えは押すと行き先の階へ） */}
      {routeMarks
        .filter((m) => m.floor === doc.activeFloorId)
        .map((m, i) => {
          const o = doc.objects.find((x) => x.id === m.id);
          if (o?.kind !== "place") return null;
          const cls =
            "absolute z-30 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium font-mono text-primary-foreground";
          const style = {
            left: o.x,
            top: o.y + 6,
            background: GUIDE,
          };
          const to = m.to;
          return to ? (
            <Hint
              // biome-ignore lint/suspicious/noArrayIndexKey: 道案内の目印は道の順に並び、並べ替えない
              key={i}
              text={t("{floor}を表示", { floor: floorName(to) })}
            >
              <Button
                // 地図の操作（選ぶ・動かす）に渡さない
                onPointerDown={(e) => e.stopPropagation()}
                onPress={() => goFloor(to)}
                className={cn(cls, "h-auto hover:brightness-110")}
                style={style}
              >
                {m.label} ›
              </Button>
            </Hint>
          ) : (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: 道案内の目印は道の順に並び、並べ替えない
              key={i}
              className={cn(cls, "pointer-events-none")}
              style={style}
            >
              {m.label}
            </span>
          );
        })}

      {/* スマートガイドは四角などより手前に描く */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-40 overflow-visible"
        width={worldW}
        height={worldH}
      >
        {/* スマートガイド：そろった端・中央の線と、等しいすき間の目印 */}
        {guides && (
          <g className="pointer-events-none">
            {guides.lines.map((l, i) => (
              <line
                // biome-ignore lint/suspicious/noArrayIndexKey: スマートガイドはドラッグのたびに作り直す一覧
                key={`gl${i}`}
                x1={l.x1}
                y1={l.y1}
                x2={l.x2}
                y2={l.y2}
                stroke={GUIDE}
                strokeWidth={1 / zoom}
                strokeDasharray={`${4 / zoom} ${3 / zoom}`}
              />
            ))}
            {guides.gaps.map((g, i) => {
              const horiz = g.y1 === g.y2;
              const t = 5 / zoom;
              const mx = (g.x1 + g.x2) / 2;
              const my = (g.y1 + g.y2) / 2;
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: スマートガイドはドラッグのたびに作り直す一覧
                <g key={`gg${i}`}>
                  <line
                    x1={g.x1}
                    y1={g.y1}
                    x2={g.x2}
                    y2={g.y2}
                    stroke={GUIDE}
                    strokeWidth={1.5 / zoom}
                  />
                  {horiz ? (
                    <>
                      <line
                        x1={g.x1}
                        y1={g.y1 - t}
                        x2={g.x1}
                        y2={g.y1 + t}
                        stroke={GUIDE}
                        strokeWidth={1.5 / zoom}
                      />
                      <line
                        x1={g.x2}
                        y1={g.y2 - t}
                        x2={g.x2}
                        y2={g.y2 + t}
                        stroke={GUIDE}
                        strokeWidth={1.5 / zoom}
                      />
                    </>
                  ) : (
                    <>
                      <line
                        x1={g.x1 - t}
                        y1={g.y1}
                        x2={g.x1 + t}
                        y2={g.y1}
                        stroke={GUIDE}
                        strokeWidth={1.5 / zoom}
                      />
                      <line
                        x1={g.x2 - t}
                        y1={g.y2}
                        x2={g.x2 + t}
                        y2={g.y2}
                        stroke={GUIDE}
                        strokeWidth={1.5 / zoom}
                      />
                    </>
                  )}
                  <g transform={`translate(${mx} ${my}) scale(${1 / zoom})`}>
                    <rect
                      x={-16}
                      y={-9}
                      width={32}
                      height={18}
                      rx={4}
                      fill={GUIDE}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={11}
                      fontWeight={600}
                      fill="var(--studio-on-accent)"
                    >
                      {g.size}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        )}
      </svg>

      {/* 情報カード（説明があるものをタップしたとき） */}
      {selected && showInfo && hasInfo(selected) && (
        <div
          className="absolute z-40"
          style={{
            left: anchorOf(selected).x,
            top: anchorOf(selected).y,
            transform: `scale(${1 / zoom})`,
            transformOrigin: "0 0",
          }}
        >
          <div
            className="w-60"
            style={{
              transform: "translate(-50%, calc(-100% - 10px))",
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="studio-fade overflow-hidden rounded-md border bg-card">
              <div className="flex items-start gap-2 px-3 pt-2.5">
                <span
                  className="mt-1.5 size-2 shrink-0 rounded-sm"
                  style={{
                    background: paletteOf(shownColorOf(selected)).fill,
                  }}
                />
                <span className="flex-1 text-sm leading-snug font-medium tracking-[0.02em]">
                  {selected.title || t("（無題）")}
                </span>
                <Button
                  variant="ghost"
                  onPress={() => setShowInfo(false)}
                  aria-label={t("閉じる")}
                  className="-mt-0.5 -mr-1 size-auto p-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
                >
                  <X className="size-4" />
                </Button>
              </div>
              {selected.description?.trim() && (
                <p className="px-3 pt-2 pb-3 text-xs leading-relaxed whitespace-pre-wrap">
                  {selected.description}
                </p>
              )}
            </div>
            {/* 吹き出しの三角 */}
            <div className="mx-auto -mt-1.5 size-3 rotate-45 border-r border-b bg-card" />
          </div>
        </div>
      )}
    </>
  );
}
