import { DEFAULT_NODE_TYPE } from "../nodeTypes";
import type { EdgeDirection, GraphData } from "../type";
import { autoAlignGraph } from "./autoLayout";
import { createEdge, createNode, ensureExternalNode } from "./graphMutations";
import { newId } from "./idGen";

export type GuidePoint = { id: string; label: string };

export type GuideRoute = {
  source: string;
  target: string;
  direction: EdgeDirection;
};

export type GuideRoutes = Record<string, GuideRoute>;

export type GuideLink = "none" | "both" | "outgoing" | "incoming";

const POINT_SPACING = 240;

const routeKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

export function linkBetween(
  routes: GuideRoutes,
  from: string,
  to: string,
): GuideLink {
  const route = routes[routeKey(from, to)];
  if (!route) return "none";
  if (route.direction === "both") return "both";
  return route.source === from ? "outgoing" : "incoming";
}

export function withLink(
  routes: GuideRoutes,
  from: string,
  to: string,
  link: GuideLink,
): GuideRoutes {
  const { [routeKey(from, to)]: _, ...rest } = routes;
  if (link === "none") return rest;
  return {
    ...rest,
    [routeKey(from, to)]:
      link === "incoming"
        ? { source: to, target: from, direction: "oneway" }
        : {
            source: from,
            target: to,
            direction: link === "both" ? "both" : "oneway",
          },
  };
}

export function buildGuideGraph(
  points: GuidePoint[],
  routes: GuideRoutes,
  labelLocale: string,
): GraphData {
  const nodes = ensureExternalNode(
    points.map((point, index) =>
      createNode({
        id: point.id,
        labels: { [labelLocale]: point.label.trim() },
        nodeType: DEFAULT_NODE_TYPE,
        position: { x: index * POINT_SPACING, y: 0 },
      }),
    ),
  );
  const ids = new Set(nodes.map((node) => node.id));
  const edges = Object.values(routes)
    .filter((route) => ids.has(route.source) && ids.has(route.target))
    .map((route) => createEdge({ id: newId("e"), ...route }));
  return autoAlignGraph(nodes, edges);
}
