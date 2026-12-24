import type { LinkableElement } from "@/features/graph";
import { type GraphData, isPointNode } from "../graph/type";
import { ensureExternalNode } from "../graph/utils/graphMutations";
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

export function qrElementOptions(
  graph: GraphData,
  locale: string,
): QrElementOption[] {
  const { compare } = new Intl.Collator(locale, { numeric: true });
  const labels = new Map(graph.nodes.map((n) => [n.id, nodeEntry(n).label]));
  const labelOf = (id = "") => labels.get(id) ?? "";
  const points = graph.nodes
    .filter(isPointNode)
    .filter((n) => n.data.nodeType !== "EXTERNAL")
    .toSorted(
      (a, b) =>
        compare(labelOf(a.parentId), labelOf(b.parentId)) ||
        compare(labelOf(a.id), labelOf(b.id)),
    );
  const order = new Map(points.map((n, i) => [n.id, i]));
  const orderOf = (id: string) => order.get(id) ?? 0;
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
      .filter((e) => order.has(e.source) && order.has(e.target))
      .toSorted(
        (a, b) =>
          orderOf(a.source) - orderOf(b.source) ||
          orderOf(a.target) - orderOf(b.target),
      )
      .map((e) => option("edge", e.id, e.data?.observationPointIds)),
  ];
}

export function withUnselectableDimmed(
  { nodes, edges }: GraphData,
  options: QrElementOption[],
): GraphData {
  const selectable = new Set(
    options.filter((o) => !o.observed).map((o) => o.key),
  );
  const classNameOf = (kind: LinkableElement["kind"], id: string) =>
    selectable.has(elementKey({ kind, id })) ? undefined : "opacity-40";
  return {
    nodes: ensureExternalNode(nodes).map((n) =>
      isPointNode(n) ? { ...n, className: classNameOf("node", n.id) } : n,
    ),
    edges: edges.map((e) => ({ ...e, className: classNameOf("edge", e.id) })),
  };
}
