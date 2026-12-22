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
  const label = (node: GraphData["nodes"][number]) =>
    resolveLabel(node.data.labels, locale).text;
  const pointName = (pointId: string) => {
    const node = graph.nodes.find((n) => n.id === pointId);
    if (!node || !isPointNode(node)) return pointId;
    const text = label(node) || pointId;
    const group = graph.nodes.find((n) => n.id === node.parentId);
    const shared = graph.nodes.some(
      (n) => n.id !== node.id && isPointNode(n) && label(n) === text,
    );
    return shared && group && label(group) ? `${label(group)} ${text}` : text;
  };
  if (target.kind === "point") return pointName(target.id);
  const edge = graph.edges.find((e) => e.id === target.id);
  if (!edge) return target.id;
  return (
    edge.data?.label || `${pointName(edge.source)} → ${pointName(edge.target)}`
  );
}
