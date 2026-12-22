import type { GraphCanvasNode, GraphEdgeType } from "../type";
import { isPointNode } from "../type";

export type ObservationCoverage = {
  observedRoutes: number;
  totalRoutes: number;
  ratio: number;
};

const MISSING_ROUTE_COVERAGE = 0.5;

export function isObservedRoute(edge: GraphEdgeType): boolean {
  return (edge.data?.observationPointIds?.length ?? 0) > 0;
}

export function deriveObservationCoverage(
  edges: readonly GraphEdgeType[],
): Map<string, ObservationCoverage> {
  const counts = new Map<string, { observed: number; total: number }>();
  for (const edge of edges) {
    const observed = isObservedRoute(edge);
    for (const pointId of [edge.source, edge.target]) {
      const count = counts.get(pointId) ?? { observed: 0, total: 0 };
      count.total += 1;
      if (observed) count.observed += 1;
      counts.set(pointId, count);
    }
  }
  return new Map(
    [...counts].map(([pointId, { observed, total }]) => [
      pointId,
      {
        observedRoutes: observed,
        totalRoutes: total,
        ratio: (observed + MISSING_ROUTE_COVERAGE * (total - observed)) / total,
      },
    ]),
  );
}

export function coverageColor(ratio: number): string {
  const t = Math.min(
    1,
    Math.max(
      0,
      (ratio - MISSING_ROUTE_COVERAGE) / (1 - MISSING_ROUTE_COVERAGE),
    ),
  );
  return `color-mix(in oklch, var(--graph-crowd-low) ${Math.round(t * 100)}%, var(--graph-crowd-mid))`;
}

export function routeCoverage(
  edge: GraphEdgeType,
  coverage: ReadonlyMap<string, ObservationCoverage>,
): number {
  return Math.min(
    coverage.get(edge.source)?.ratio ?? 1,
    coverage.get(edge.target)?.ratio ?? 1,
  );
}

export function withObservationCoverage(
  nodes: GraphCanvasNode[],
  edges: GraphEdgeType[],
): { nodes: GraphCanvasNode[]; edges: GraphEdgeType[] } {
  const coverage = deriveObservationCoverage(edges);
  return {
    nodes: nodes.map((n) => {
      const observationCoverage = coverage.get(n.id);
      return isPointNode(n) && observationCoverage
        ? { ...n, data: { ...n.data, observationCoverage } }
        : n;
    }),
    edges: edges.map((e) =>
      e.data
        ? {
            ...e,
            data: {
              ...e.data,
              observationCoverage: routeCoverage(e, coverage),
              ...(isObservedRoute(e) ? {} : { unobserved: true }),
            },
          }
        : e,
    ),
  };
}
