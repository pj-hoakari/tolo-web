"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
} from "@xyflow/react";
import type { FlowCrowdLevel, GraphEdgeType } from "../type";
import { coverageColor } from "../utils/observationCoverage";
import { FlowStatusBadge, flowStatuses } from "./FlowStatusBadge";

// GraphCanvas.css
const STROKE = "var(--graph-edge-stroke)";
const STROKE_SELECTED = "var(--graph-edge-stroke-selected)";
export const CROWD_STROKE: Record<FlowCrowdLevel, string> = {
  low: "var(--graph-crowd-low)",
  mid: "var(--graph-crowd-mid)",
  high: "var(--graph-crowd-high)",
};
export const CROWD_STROKE_WIDTH: Record<FlowCrowdLevel, number> = {
  low: 3,
  mid: 5,
  high: 7,
};
export const DANGER_STROKE = "var(--graph-danger)";
const DANGER_STROKE_WIDTH = 7;
/** ルート上を通過する円アイコンの半径 */
const DOT_RADIUS = 3.5;
/** 円アイコンが1区間（始点→終点）を通過する時間(秒) */
const DOT_LEG_DURATION = 2;

export function GraphEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<GraphEdgeType>) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const flow = data?.flow;
  const coverage = data?.observationCoverage;
  const both = flow?.direction
    ? flow.direction === "bothWays"
    : (data?.direction ?? "both") === "both";
  const backward = flow?.direction === "toFrom";
  const stroke =
    coverage !== undefined
      ? coverageColor(coverage)
      : selected && !flow
        ? STROKE_SELECTED
        : flow?.danger
          ? DANGER_STROKE
          : flow?.crowd && !flow.closed
            ? CROWD_STROKE[flow.crowd]
            : STROKE;
  const strokeWidth = flow?.danger
    ? DANGER_STROKE_WIDTH
    : flow?.crowd && !flow.closed
      ? CROWD_STROKE_WIDTH[flow.crowd]
      : coverage !== undefined
        ? data?.unobserved
          ? 3
          : 5
        : selected
          ? 3
          : 2;
  const marker =
    flow || coverage !== undefined
      ? "url(#graph-arrow-flow)"
      : selected
        ? "url(#graph-arrow-selected)"
        : "url(#graph-arrow)";
  const badges = flowStatuses(flow).filter(
    (status) =>
      status === "danger" || status === "closed" || status === "proposed",
  );

  return (
    <>
      <path
        d={path}
        fill="none"
        className="graph-edge-halo pointer-events-none"
        strokeWidth={strokeWidth + 10}
        strokeLinecap="round"
      />
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={28}
        markerStart={both || backward ? marker : undefined}
        markerEnd={backward ? undefined : marker}
        style={{
          stroke,
          strokeWidth,
          strokeDasharray: flow?.closed || data?.unobserved ? "6 4" : undefined,
        }}
      />
      {/* ルート上を定期的に通過する円アイコン
          片側通行は通行する向きへ1つ、
          両通行は逆向きの2つを同周期で流して交差、通行止めは流さない */}
      {flow?.closed ? null : (
        <>
          <RouteDot path={path} color={stroke} reverse={backward} />
          {both ? <RouteDot path={path} color={stroke} reverse /> : null}
        </>
      )}
      {badges.length > 0 ? (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute flex flex-col items-center gap-1"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px) scale(var(--graph-badge-scale, 1))`,
              zIndex: 1001,
            }}
          >
            {badges.map((status) => (
              <FlowStatusBadge key={status} status={status} />
            ))}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

/** ルート(path)上を一定周期で通過する円アイコン reverse=終点→始点。 */
function RouteDot({
  path,
  color,
  reverse,
}: {
  path: string;
  color: string;
  reverse?: boolean;
}) {
  return (
    <circle
      r={DOT_RADIUS}
      fill={color}
      stroke="var(--background)"
      strokeWidth={1.5}
      className="pointer-events-none motion-reduce:hidden"
    >
      <animateMotion
        dur={`${DOT_LEG_DURATION}s`}
        repeatCount="indefinite"
        path={path}
        calcMode="linear"
        keyPoints={reverse ? "1;0" : "0;1"}
        keyTimes="0;1"
      />
    </circle>
  );
}

/** エッジ矢印の marker 定義 */
export function GraphEdgeMarkers() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      style={{ position: "absolute", width: 0, height: 0 }}
    >
      <title>graph edge markers</title>
      <defs>
        <marker
          id="graph-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="8"
          markerHeight="8"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill={STROKE} />
        </marker>
        <marker
          id="graph-arrow-selected"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="8"
          markerHeight="8"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill={STROKE_SELECTED} />
        </marker>
        <marker
          id="graph-arrow-flow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="16"
          markerHeight="16"
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--foreground)" />
        </marker>
      </defs>
    </svg>
  );
}
