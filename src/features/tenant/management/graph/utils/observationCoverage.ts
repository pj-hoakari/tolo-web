import type { GraphEdgeType } from "../type";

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
