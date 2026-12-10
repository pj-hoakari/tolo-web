import type { GraphData } from "@/features/tenant/management/graph/type";
import { isPointNode } from "@/features/tenant/management/graph/type";
import { resolveLabel } from "@/features/tenant/management/graph/utils/labels";
import type { FlowCycle, FlowTriggerEvidence } from "./type";

const QUEUEABLE_SOURCES = new Set([
  "surge",
  "highStagnation",
  "puncture",
  "danger",
]);

const SAME_CYCLE_TOLERANCE_MS = 1_000;

export function isQueuedEvidence(
  evidence: FlowTriggerEvidence,
  cycle: FlowCycle,
): boolean {
  if (
    !QUEUEABLE_SOURCES.has(evidence.source) ||
    evidence.metricValue !== null
  ) {
    return false;
  }
  if (cycle.verdict !== "optimized") return true;
  if (!evidence.occurredAt || !cycle.judgedAt) return false;
  return (
    Date.parse(cycle.judgedAt) - Date.parse(evidence.occurredAt) >=
    SAME_CYCLE_TOLERANCE_MS
  );
}

export function flowTargetName(
  key: string,
  graph: GraphData | null,
  locale: string,
): string {
  const id = key.replace(/^(edge|node):/, "");
  if (!graph) return id;
  const pointName = (pointId: string) => {
    const node = graph.nodes.find((n) => n.id === pointId);
    return node && isPointNode(node)
      ? resolveLabel(node.data.labels, locale).text || pointId
      : pointId;
  };
  const edge = graph.edges.find((e) => e.id === id);
  if (edge) {
    return (
      edge.data?.label ||
      `${pointName(edge.source)} → ${pointName(edge.target)}`
    );
  }
  return pointName(id);
}
