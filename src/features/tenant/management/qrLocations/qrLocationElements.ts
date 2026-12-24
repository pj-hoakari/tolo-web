import type { LinkableElement } from "@/features/graph";
import { type GraphData, isPointNode } from "../graph/type";
import { deriveNodeLabels } from "../graph/utils/labels";
import { linkableElementLabel } from "../graph/utils/observationPoints";
import { nodeEntry } from "../graph/utils/relatedElements";

export type QrElementOption = {
  key: string;
  element: LinkableElement;
  label: string;
  observed: boolean;
};

export const elementKey = ({ kind, id }: LinkableElement) => `${kind}:${id}`;

export function withGroupedLabels(
  { nodes, edges }: GraphData,
  locale: string,
  externalLabel: string,
  inGroup: (element: string, group: string) => string,
): GraphData {
  const labelled = deriveNodeLabels(nodes, locale, externalLabel);
  const labels = new Map(labelled.map((n) => [n.id, nodeEntry(n).label]));
  return {
    edges,
    nodes: labelled.map((n) => {
      if (!isPointNode(n)) return n;
      const label = n.data.label || n.id;
      const group = n.parentId && labels.get(n.parentId);
      return {
        ...n,
        data: { ...n.data, label: group ? inGroup(label, group) : label },
      };
    }),
  };
}

export function qrElementOptions(graph: GraphData): QrElementOption[] {
  const points = graph.nodes
    .filter(isPointNode)
    .filter((n) => n.data.nodeType !== "EXTERNAL");
  const pointIds = new Set(points.map((n) => n.id));
  const option = (
    kind: LinkableElement["kind"],
    id: string,
    observationPointIds: string[] = [],
  ): QrElementOption => {
    const element = { kind, id };
    return {
      key: elementKey(element),
      element,
      label: linkableElementLabel(graph, element),
      observed: observationPointIds.length > 0,
    };
  };
  return [
    ...points.map((n) => option("node", n.id, n.data.observationPointIds)),
    ...graph.edges
      .filter((e) => pointIds.has(e.source) && pointIds.has(e.target))
      .map((e) => option("edge", e.id, e.data?.observationPointIds)),
  ];
}
