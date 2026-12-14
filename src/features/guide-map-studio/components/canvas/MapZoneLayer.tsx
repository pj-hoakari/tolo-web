"use client";

import type { useCanvasPointer } from "../../hooks/useCanvasPointer";
import type { RoutePreview } from "../../hooks/useRoutePreview";
import type { StudioState } from "../../hooks/useStudioState";
import {
  areaPalette,
  isConnector,
  MAP_FLOOR,
  markBoxOf,
  paletteOf,
  toPointsAttr,
} from "../../utils/guideMapDoc";
import { GUIDE } from "../../utils/shared";
import { crowdColor } from "../panels/PropertyPanel";

// 地図のいちばん下の層：下敷き画像・範囲の塗り・混雑の試し・道案内の線・範囲選択と描いている形・頂点
export function MapZoneLayer({
  s,
  onVertexDown,
  previewCrowdMap,
  plainSteps,
  avoided,
  routeSteps,
}: {
  s: StudioState;
  onVertexDown: ReturnType<typeof useCanvasPointer>["onVertexDown"];
  previewCrowdMap: RoutePreview["previewCrowdMap"];
  plainSteps: RoutePreview["plainSteps"];
  avoided: RoutePreview["avoided"];
  routeSteps: RoutePreview["routeSteps"];
}) {
  const {
    doc,
    tool,
    color,
    marquee,
    drawBox,
    zoom,
    preview,
    floor,
    worldW,
    worldH,
    objects,
    buildings,
    buildingIds,
    selected,
  } = s;
  return (
    <>
      {/* 下敷き画像（いまは追加できないが、前に入れた地図ではそのまま表示する） */}
      {floor?.image && (
        // biome-ignore lint/performance/noImgElement: SVG の data URL をそのまま出す（画像の最適化は要らない）
        <img
          src={floor.image.src}
          alt=""
          className="pointer-events-none absolute top-0 left-0 select-none"
          style={{ width: worldW, height: worldH }}
          draggable={false}
        />
      )}

      {/* エリア＝ゾーン（最背面レイヤー。範囲には名前を出さない） */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-visible"
        width={worldW}
        height={worldH}
      >
        {/* 色と描き方はお客さんの案内マップと同じ（guideMapDoc.ts の buildingOf・areaPalette） */}
        {buildings.map((b) => (
          <polygon
            key={`floor-${b.id}`}
            points={toPointsAttr(b.points)}
            fill={MAP_FLOOR}
          />
        ))}
        {objects.map((o) => {
          if (o.kind !== "area" || o.points.length < 3) return null;
          const isBuilding = buildingIds.has(o.id);
          const pal = areaPalette(o.color);
          return (
            <g key={o.id}>
              {/* ここでは塗りだけ。外枠の線は、部屋などに隠れないよう、いちばん上のレイヤーで描く（建物の外枠は床をいちばん下に塗ってある） */}
              <polygon
                points={toPointsAttr(o.points)}
                fill={isBuilding ? "none" : pal.fill}
                fillOpacity={o.closed ? 0.7 : 0.55}
              />
            </g>
          );
        })}
        {/* 混雑を試している所（お客さんの画面と同じ広さ：範囲はその中、通路の線はまわり、場所はまわり） */}
        {objects.map((o) => {
          const st = previewCrowdMap.get(o.id);
          if (!st) return null;
          const c = crowdColor(st);
          const common = {
            fill: c,
            fillOpacity: st.danger ? 0.28 : 0.2,
            stroke: c,
            strokeWidth: 1.5,
            strokeDasharray: st.danger ? "6 4" : undefined,
          };
          if (o.kind === "area")
            return (
              <polygon
                key={`cz-${o.id}`}
                points={toPointsAttr(o.points)}
                {...common}
              />
            );
          if (o.kind === "route")
            return (
              <polyline
                key={`cz-${o.id}`}
                points={toPointsAttr(o.points)}
                fill="none"
                stroke={c}
                strokeOpacity={0.35}
                strokeWidth={o.width + 64}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          if (o.kind !== "place") return null;
          if (o.shape === "pin" && !isConnector(o))
            return (
              <circle key={`cz-${o.id}`} cx={o.x} cy={o.y} r={64} {...common} />
            );
          const b =
            isConnector(o) && o.shape === "pin"
              ? markBoxOf(o)
              : { w: o.w, h: o.h };
          return (
            <rect
              key={`cz-${o.id}`}
              x={o.x - b.w / 2 - 32}
              y={o.y - b.h / 2 - 32}
              width={b.w + 64}
              height={b.h + 64}
              rx={12}
              {...common}
            />
          );
        })}
        {/* 混雑が無いときの道（混雑を避けて道が変わったときだけ、灰色の点線で） */}
        {avoided &&
          plainSteps?.map((s, i) =>
            s.kind === "walk" &&
            s.floor === doc.activeFloorId &&
            s.points.length >= 2 ? (
              <polyline
                // biome-ignore lint/suspicious/noArrayIndexKey: 道の区間は順番そのものが意味で、並べ替えない
                key={`plain-${i}`}
                points={toPointsAttr(s.points)}
                fill="none"
                stroke="var(--studio-text-secondary)"
                strokeOpacity={0.6}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="1 8"
              />
            ) : null,
          )}
        {/* 誘導プレビュー経路（壁を避けた道なり） */}
        {routeSteps?.map((s, i) =>
          s.kind === "walk" &&
          s.floor === doc.activeFloorId &&
          s.points.length >= 2 ? (
            // tolo-web の案内マップと同じ見た目：縁取り＋太い線＋進む向きに流れる白い点
            // biome-ignore lint/suspicious/noArrayIndexKey: 道の区間は順番そのものが意味で、並べ替えない
            <g key={i}>
              <polyline
                points={toPointsAttr(s.points)}
                fill="none"
                stroke="var(--studio-background)"
                strokeWidth={10}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={toPointsAttr(s.points)}
                fill="none"
                stroke={GUIDE}
                strokeWidth={5.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polyline
                points={toPointsAttr(s.points)}
                fill="none"
                stroke="#ffffff"
                strokeOpacity={0.9}
                strokeWidth={2}
                strokeLinecap="round"
                strokeDasharray="0.01 11"
                className="studio-route-anim"
              />
            </g>
          ) : null,
        )}
        {/* 範囲選択（マーキー） */}
        {marquee && (
          <rect
            x={Math.min(marquee.x0, marquee.x1)}
            y={Math.min(marquee.y0, marquee.y1)}
            width={Math.abs(marquee.x1 - marquee.x0)}
            height={Math.abs(marquee.y1 - marquee.y0)}
            className="fill-primary stroke-primary"
            fillOpacity={0.08}
            strokeWidth={1 / zoom}
            strokeDasharray="5 4"
          />
        )}
        {/* 四角/丸/エリア ドラッグ中プレビュー */}
        {drawBox && (
          <rect
            x={drawBox.x}
            y={drawBox.y}
            width={drawBox.w}
            height={drawBox.h}
            rx={
              tool === "circle"
                ? Math.min(drawBox.w, drawBox.h) / 2
                : tool === "area"
                  ? 0
                  : 4
            }
            ry={
              tool === "circle"
                ? Math.min(drawBox.w, drawBox.h) / 2
                : tool === "area"
                  ? 0
                  : 4
            }
            fill={paletteOf(color).fill}
            fillOpacity={0.2}
            stroke={paletteOf(color).stroke}
            strokeWidth={2}
            strokeDasharray="6 5"
          />
        )}
        {/* 選択中 route/area の頂点マーカー */}
        {!preview &&
          selected &&
          !selected.locked &&
          (selected.kind === "route" || selected.kind === "area") &&
          selected.points.map((pt, i) => (
            <circle
              // biome-ignore lint/suspicious/noArrayIndexKey: 頂点は番号そのものが識別子（何番目の頂点か）
              key={i}
              cx={pt.x}
              cy={pt.y}
              r={5 / zoom + 1}
              className="fill-card stroke-primary"
              strokeWidth={2 / zoom + 1}
            />
          ))}
      </svg>

      {/* 頂点ハンドル（当たり） */}
      {!preview &&
        selected &&
        !selected.locked &&
        (selected.kind === "route" || selected.kind === "area") &&
        selected.points.map((pt, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: 頂点は番号そのものが識別子（何番目の頂点か）
            key={i}
            onPointerDown={(ev) => onVertexDown(ev, selected.id, i)}
            className="absolute z-30 cursor-move rounded-full"
            style={{
              left: pt.x - 9 / zoom,
              top: pt.y - 9 / zoom,
              width: 18 / zoom,
              height: 18 / zoom,
            }}
          />
        ))}
    </>
  );
}
