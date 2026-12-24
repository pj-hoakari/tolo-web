import type { MessageInitShape } from "@bufbuild/protobuf";
import {
  type GraphDocument,
  NodeType,
  type ObservationPointMapping,
  type ObservationPointMappingSchema,
  type QrLocation as QrLocationMessage,
} from "@pj-hoakari/tolo-graph-authoring-client-es/tolo/graph/v1/graph_pb";
import type { GraphAnchorSchema } from "@pj-hoakari/tolo-graph-authoring-client-es/tolo/kernel/v1/kernel_pb";
import type {
  LinkableElement,
  ObservationPointLink,
  QrLocation,
} from "@/features/graph/graphDataSchema";

export type PlacedLink = {
  observationPointId: string;
  element: LinkableElement;
};

type Anchored = Pick<ObservationPointMapping, "anchor">;

export function anchoredElement({ anchor }: Anchored): LinkableElement | null {
  switch (anchor?.target.case) {
    case "pointId":
      return { kind: "node", id: anchor.target.value };
    case "routeId":
      return { kind: "edge", id: anchor.target.value };
    default:
      return null;
  }
}

const isSameElement = (a: LinkableElement | null, b: LinkableElement | null) =>
  a?.kind === b?.kind && a?.id === b?.id;

export function placementsOf(
  mappings: readonly ObservationPointMapping[],
): Map<string, LinkableElement> {
  return new Map(
    mappings.flatMap((m) => {
      const element = anchoredElement(m);
      return element ? [[m.observationPointId, element] as const] : [];
    }),
  );
}

export function planObservationPointLinks(
  stored: readonly ObservationPointMapping[],
  links: readonly ObservationPointLink[],
): { map: PlacedLink[]; unmap: string[] } {
  const placements = placementsOf(stored);
  const map: PlacedLink[] = [];
  const unmap: string[] = [];
  for (const { observationPointId, element } of links) {
    const current = placements.get(observationPointId) ?? null;
    if (isSameElement(current, element)) continue;
    if (element) map.push({ observationPointId, element });
    else unmap.push(observationPointId);
  }
  return { map, unmap };
}

const toGraphAnchor = ({
  kind,
  id,
}: LinkableElement): MessageInitShape<typeof GraphAnchorSchema> => ({
  target: { case: kind === "node" ? "pointId" : "routeId", value: id },
});

export const anchorOn = (element: LinkableElement, stored?: Anchored) =>
  stored && isSameElement(anchoredElement(stored), element)
    ? stored.anchor
    : toGraphAnchor(element);

export function toObservationPointMapping({
  observationPointId,
  element,
}: PlacedLink): MessageInitShape<typeof ObservationPointMappingSchema> {
  return { observationPointId, anchor: toGraphAnchor(element) };
}

export function fromQrLocationMessages(
  messages: readonly QrLocationMessage[],
): QrLocation[] {
  return messages.flatMap((message) => {
    const { qrLocationId, name, kind } = message;
    const element = anchoredElement(message);
    return element ? [{ qrLocationId, name, kind, element }] : [];
  });
}

export function isLinkable(
  document: GraphDocument | undefined,
  { kind, id }: LinkableElement,
): boolean {
  const isPoint = (nodeId: string) =>
    document?.nodes.some(
      (n) => n.nodeId === nodeId && n.nodeType !== NodeType.EXTERNAL,
    ) ?? false;
  if (kind === "node") return isPoint(id);
  const edge = document?.edges.find((e) => e.edgeId === id);
  return (
    edge !== undefined &&
    isPoint(edge.sourceNodeId) &&
    isPoint(edge.targetNodeId)
  );
}

export function hasAnchorOn(
  anchored: readonly Anchored[],
  element: LinkableElement,
): boolean {
  return anchored.some((a) => isSameElement(anchoredElement(a), element));
}

export function unlinkableElements(
  document: GraphDocument,
  anchored: readonly Anchored[],
): LinkableElement[] {
  const elements = new Map<string, LinkableElement>();
  for (const a of anchored) {
    const element = anchoredElement(a);
    if (element && !isLinkable(document, element)) {
      elements.set(`${element.kind}:${element.id}`, element);
    }
  }
  return [...elements.values()];
}
