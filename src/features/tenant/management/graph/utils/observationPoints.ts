import type { FlowElementState } from "@/features/flowState/type";
import type {
  LinkableElement,
  ObservationPointLink,
} from "@/features/graph/graphDataSchema";
import type { GraphCanvasNode, GraphData, GraphEdgeType } from "../type";
import { isPointNode } from "../type";
import { edgeEntry, nodeEntry } from "./relatedElements";

export function observationPointPlacements({
  nodes,
  edges,
}: GraphData): Map<string, LinkableElement> {
  const placements = new Map<string, LinkableElement>();
  for (const n of nodes) {
    if (!isPointNode(n)) continue;
    for (const id of n.data.observationPointIds ?? [])
      placements.set(id, { kind: "node", id: n.id });
  }
  for (const e of edges) {
    for (const id of e.data?.observationPointIds ?? [])
      placements.set(id, { kind: "edge", id: e.id });
  }
  return placements;
}

export function withObservationPointPlacements(
  graph: GraphData,
  placements: ReadonlyMap<string, LinkableElement>,
): GraphData {
  const linked = (kind: LinkableElement["kind"], id: string) => {
    const ids = [...placements]
      .filter(([, e]) => e.kind === kind && e.id === id)
      .map(([observationPointId]) => observationPointId);
    return ids.length > 0 ? ids : undefined;
  };
  return {
    nodes: graph.nodes.map((n) =>
      isPointNode(n)
        ? {
            ...n,
            data: { ...n.data, observationPointIds: linked("node", n.id) },
          }
        : n,
    ),
    edges: graph.edges.map((e) =>
      e.data
        ? {
            ...e,
            data: { ...e.data, observationPointIds: linked("edge", e.id) },
          }
        : e,
    ),
  };
}

export function linkableElementLabel(
  { nodes, edges }: GraphData,
  { kind, id }: LinkableElement,
): string {
  if (kind === "node") {
    const node = nodes.find((n) => n.id === id);
    return (node && nodeEntry(node).label) || id;
  }
  const edge = edges.find((e) => e.id === id);
  return edge ? edgeEntry(edge, nodes).label : id;
}

export function changedObservationPointLinks(
  saved: ReadonlyMap<string, LinkableElement>,
  current: ReadonlyMap<string, LinkableElement>,
  unsettledIds: Iterable<string> = [],
): ObservationPointLink[] {
  const changedIds = [...saved.keys(), ...current.keys()].filter((id) => {
    const before = saved.get(id);
    const after = current.get(id);
    return before?.kind !== after?.kind || before?.id !== after?.id;
  });
  return [...new Set([...changedIds, ...unsettledIds])].map(
    (observationPointId) => ({
      observationPointId,
      element: current.get(observationPointId) ?? null,
    }),
  );
}

export function flowStatesByObservationPoint(
  nodes: GraphCanvasNode[],
  edges: GraphEdgeType[],
  states: readonly FlowElementState[],
): Map<string, FlowElementState> {
  const byTarget = new Map(
    states.map((s) => [`${s.target.kind}:${s.target.id}`, s]),
  );
  const anchors = [
    ...nodes
      .filter(isPointNode)
      .map((n) => [`point:${n.id}`, n.data.observationPointIds] as const),
    ...edges.map(
      (e) => [`route:${e.id}`, e.data?.observationPointIds] as const,
    ),
  ];
  const result = new Map<string, FlowElementState>();
  for (const [targetKey, ids] of anchors) {
    const state = byTarget.get(targetKey);
    if (!state) continue;
    for (const id of ids ?? []) result.set(id, state);
  }
  return result;
}
