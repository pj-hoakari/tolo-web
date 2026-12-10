import type { GraphData } from "@/features/tenant/management/graph/type";
import { isPointNode } from "@/features/tenant/management/graph/type";
import { resolveLabel } from "@/features/tenant/management/graph/utils/labels";
import type { FlowTarget } from "./type";

export function flowTargetName(
  target: FlowTarget,
  graph: GraphData | null,
  locale: string,
): string {
  if (!graph) return target.id;
  const pointName = (pointId: string) => {
    const node = graph.nodes.find((n) => n.id === pointId);
    return node && isPointNode(node)
      ? resolveLabel(node.data.labels, locale).text || pointId
      : pointId;
  };
  if (target.kind === "point") return pointName(target.id);
  const edge = graph.edges.find((e) => e.id === target.id);
  if (!edge) return target.id;
  return (
    edge.data?.label || `${pointName(edge.source)} → ${pointName(edge.target)}`
  );
}
