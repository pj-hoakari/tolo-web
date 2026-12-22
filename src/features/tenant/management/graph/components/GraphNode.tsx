"use client";

import {
  type NodeProps,
  useConnection,
  useUpdateNodeInternals,
} from "@xyflow/react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useContext, useEffect, useMemo } from "react";
import { localeLabels } from "@/i18n/locale";
import type { GraphNodeType } from "../type";
import { makeHandleId, SIDES } from "../utils/handles";
import { coverageColor } from "../utils/observationCoverage";
import {
  GraphNodeEasyConnectContext,
  GraphNodeLabelEditingContext,
} from "./canvasContexts";
import { FlowStatusBadge, flowStatuses } from "./FlowStatusBadge";
import { CROWD_STROKE, DANGER_STROKE } from "./GraphEdge";
import { InlineNodeLabel } from "./InlineNodeLabel";
import { NodeTypeIcon } from "./NodeTypeIcon";
import {
  BorderConnectionHandle,
  EasyConnectHandle,
  HandlePort,
} from "./nodeHandles";
import { PropertyNotice } from "./properties/PropertyNotice";

export function GraphNode({
  id,
  data,
  selected,
  dragging,
  isConnectable,
}: NodeProps<GraphNodeType>) {
  const handles = data.handles;
  const t = useTranslations("Graph.nodeType");
  const tNotice = useTranslations("Graph.notices");
  const tNode = useTranslations("Graph.node");
  const tCoverage = useTranslations("Graph.observationCoverage");
  const flow = data.flow;
  const flowBadges = flowStatuses(flow);
  const coverage = data.observationCoverage;
  const coverageTone = coverage ? coverageColor(coverage.ratio) : undefined;
  const updateNodeInternals = useUpdateNodeInternals();
  const labelEditing = useContext(GraphNodeLabelEditingContext);
  const easyConnectMode = useContext(GraphNodeEasyConnectContext);
  const easyConnectActive = easyConnectMode !== null;
  const canStartEasyConnect =
    easyConnectMode?.kind !== "from-node" ||
    easyConnectMode.sourceNodeId === id;
  const external = data.nodeType === "EXTERNAL";
  const connection = useConnection<GraphNodeType>();
  const isConnecting =
    connection.inProgress &&
    (connection.fromNode?.id === id || connection.toNode?.id === id);

  // ハンドル構成（id・index・total）が変化したら React Flow の内部キャッシュを更新し、
  // エッジ端点の座標を再計算させる。
  const handleSignature = useMemo(() => {
    if (!handles) return "";
    return SIDES.map((side) =>
      handles[side].map((s) => `${s.id}:${s.index}/${s.total}`).join(","),
    ).join("|");
  }, [handles]);

  // 接続可能な領域は BorderConnectionHandle が担うため、ここに空きスロットという
  // UI 上の概念はない。一方で React Flow は edge.sourceHandle / targetHandle が
  // 評価される時点で同じ ID の Handle が登録済みであることを求める。
  //
  // 辺の追加・移動・仮想端点の追加では、派生した端点 ID の反映より先に Edge が
  // 再計算されることがある。ノードの接続数 + 1 件分を各辺に常時登録しておくことで、
  // 次の端点 ID も含めてこの短い同期ずれを吸収する。これらは不可視の内部アンカーで、
  // 新規接続できる場所や表示上のスロットを増やすものではない。
  const endpointHandleCount =
    1 +
    SIDES.reduce(
      (count, side) =>
        count + (handles?.[side].filter((slot) => !slot.virtual).length ?? 0),
      0,
    );

  // ハンドル構成または全体接続領域が変化したら、React Flow の内部キャッシュを更新する。
  // biome-ignore lint/correctness/useExhaustiveDependencies: handleSignature と easyConnectMode は DOM 上のハンドル構成を表すトリガーとして扱う
  useEffect(() => {
    updateNodeInternals(id);
  }, [easyConnectMode, handleSignature, id, updateNodeInternals]);

  return (
    <div className="group relative flex w-fit min-w-40 justify-center">
      <NodeFrame
        selected={selected}
        dragging={dragging}
        isConnecting={isConnecting}
        external={external}
        flowColor={
          flow?.danger
            ? DANGER_STROKE
            : flow?.crowd
              ? CROWD_STROKE[flow.crowd]
              : coverageTone
        }
      />
      {flowBadges.length > 0 ? (
        <div className="graph-node-status pointer-events-none absolute top-full left-1/2 z-10 flex gap-1">
          {flowBadges.map((status) => (
            <FlowStatusBadge key={status} status={status} />
          ))}
        </div>
      ) : null}
      {coverage ? (
        <div className="graph-node-status pointer-events-none absolute top-full left-1/2 z-10 whitespace-nowrap">
          <span
            className="flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-xs font-semibold text-foreground"
            style={{
              borderColor: coverageTone,
              background: `color-mix(in oklch, ${coverageTone} 20%, var(--card))`,
            }}
          >
            {coverage.observedRoutes === coverage.totalRoutes ? (
              <Check aria-hidden className="size-3.5" />
            ) : null}
            {tCoverage("badge", {
              observed: coverage.observedRoutes,
              total: coverage.totalRoutes,
            })}
          </span>
        </div>
      ) : null}
      {external ? null : (
        <NodeTypeBadge type={data.nodeType} label={t(data.nodeType)} />
      )}
      {data.gate && !external ? (
        <div className="graph-node-gate-badge pointer-events-none absolute -top-3 -right-2 z-10 rounded-full border border-primary bg-card px-2 py-1 text-xs font-medium text-primary">
          {tNode("gate")}
        </div>
      ) : null}
      {/* 内容 */}
      <div className="relative min-w-0 px-4 py-5">
        <InlineNodeLabel
          id={id}
          label={data.label ?? ""}
          isFallback={data.labelIsFallback ?? false}
          editValue={
            labelEditing ? (data.labels[labelEditing.locale] ?? "") : undefined
          }
          languageName={
            labelEditing ? localeLabels[labelEditing.locale] : undefined
          }
          onUpdate={external ? undefined : labelEditing?.onUpdate}
        />
        {data.notices?.map((notice) => (
          <PropertyNotice
            className="mt-1"
            key={notice.messageKey}
            level={notice.level}
            message={tNotice(notice.messageKey)}
          />
        ))}
      </div>

      {SIDES.flatMap((side) =>
        Array.from({ length: endpointHandleCount }, (_, index) => (
          <HandlePort
            key={makeHandleId(side, index)}
            side={side}
            index={index}
            layoutSlot={handles?.[side].find((slot) => slot.index === index)}
            fallbackTotal={(handles?.[side].length ?? 0) + 1}
          />
        )),
      )}
      {isConnectable
        ? SIDES.map((side) => <BorderConnectionHandle key={side} side={side} />)
        : null}
      {easyConnectActive && isConnectable ? (
        <EasyConnectHandle canStart={canStartEasyConnect} />
      ) : null}
    </div>
  );
}

/** 外形は全ノード共通。操作中だけ輪郭を表示する。 */
function NodeFrame({
  selected,
  dragging,
  isConnecting,
  external,
  flowColor,
}: {
  selected: boolean;
  dragging: boolean;
  isConnecting: boolean;
  external: boolean;
  flowColor?: string;
}) {
  const active = selected || dragging || isConnecting;
  const borderClass = active
    ? "border-(--graph-selection) ring-4 ring-(--graph-selection)/40"
    : "border-border group-hover:border-(--graph-selection) group-focus-within:border-(--graph-selection)";

  return (
    <div
      className={`graph-node-frame pointer-events-none absolute inset-0 rounded-lg bg-card shadow-sm transition-colors ${flowColor ? "border-4" : "border-2"} ${external ? "border-dashed" : ""} ${borderClass}`}
      style={
        flowColor
          ? {
              borderColor: flowColor,
              backgroundColor: `color-mix(in oklab, ${flowColor} 12%, var(--card))`,
            }
          : undefined
      }
    />
  );
}

/** タイプを示すアイコンと名前を、ノード左上のピル型バッジとして表示する。 */
function NodeTypeBadge({
  type,
  label,
}: {
  type: GraphNodeType["data"]["nodeType"];
  label: string;
}) {
  return (
    <div className="graph-node-type-badge pointer-events-none absolute -top-3 -left-2 z-10 flex items-center gap-1 rounded-full border border-border bg-card px-2 py-1">
      <NodeTypeIcon type={type} className="size-4" />
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
    </div>
  );
}
