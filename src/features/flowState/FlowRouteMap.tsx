"use client";

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { useEffect } from "react";
import { GraphCanvas } from "@/features/tenant/management/graph/components/GraphCanvas";
import { useGraphViewer } from "@/features/tenant/management/graph/hooks/useGraphViewer";
import {
  type GraphData,
  isPointNode,
} from "@/features/tenant/management/graph/type";
import type { FlowMapMarks } from "./flowConsoleView";
import type { FlowTarget } from "./type";

type FlowRouteMapProps = {
  graph: GraphData;
  marks: FlowMapMarks;
  selected: FlowTarget | null;
  onSelect: (target: FlowTarget | null) => void;
};

export function FlowRouteMap(props: FlowRouteMapProps) {
  return (
    <ReactFlowProvider>
      <FlowRouteMapInner {...props} />
    </ReactFlowProvider>
  );
}

function FlowRouteMapInner({
  graph,
  marks,
  selected,
  onSelect,
}: FlowRouteMapProps) {
  const { canvas } = useGraphViewer(graph);
  const { fitView } = useReactFlow();
  const selectedKind = selected?.kind;
  const selectedId = selected?.id;
  useEffect(() => {
    if (!selectedId) return;
    const edge =
      selectedKind === "route"
        ? graph.edges.find((e) => e.id === selectedId)
        : undefined;
    const ids =
      selectedKind === "point"
        ? [selectedId]
        : edge
          ? [edge.source, edge.target]
          : [];
    if (ids.length === 0) return;
    void fitView({
      nodes: ids.map((id) => ({ id })),
      duration: 300,
      maxZoom: 1,
      padding: 0.6,
    });
  }, [selectedKind, selectedId, graph, fitView]);
  const select = (target: FlowTarget | null) => {
    if (target?.kind !== selected?.kind || target?.id !== selected?.id)
      onSelect(target);
  };
  const nodes = canvas.nodes.map((node) =>
    isPointNode(node)
      ? {
          ...node,
          selected: selected?.kind === "point" && selected.id === node.id,
          data: { ...node.data, flow: marks.points.get(node.id) },
        }
      : { ...node, selected: false },
  );
  const edges = canvas.edges.map((edge) => ({
    ...edge,
    selected: selected?.kind === "route" && selected.id === edge.id,
    data: edge.data && { ...edge.data, flow: marks.routes.get(edge.id) },
  }));

  return (
    <GraphCanvas
      {...canvas}
      nodes={nodes}
      edges={edges}
      onSelectNode={(id) => {
        const node = nodes.find((n) => n.id === id);
        select(
          node && isPointNode(node) && node.data.nodeType !== "EXTERNAL"
            ? { kind: "point", id }
            : null,
        );
      }}
      onSelectEdge={(id) => select({ kind: "route", id })}
      onClearSelection={() => select(null)}
      showMiniMap={false}
    />
  );
}
