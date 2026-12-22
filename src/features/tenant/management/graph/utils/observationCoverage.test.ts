import { describe, expect, it } from "vitest";
import type { GraphEdgeType, GraphNodeType } from "../type";
import { isPointNode } from "../type";
import {
  coverageColor,
  deriveObservationCoverage,
  routeCoverage,
  withObservationCoverage,
} from "./observationCoverage";

function edge(
  id: string,
  source: string,
  target: string,
  observationPointIds?: string[],
): GraphEdgeType {
  return {
    id,
    source,
    target,
    type: "graph",
    data: { direction: "both", observationPointIds },
  };
}

describe("deriveObservationCoverage", () => {
  it("接続ルートのうち観測のあるものを 1、ないものを 0.5 として平均する", () => {
    const coverage = deriveObservationCoverage([
      edge("e1", "hub", "a", ["cam-1"]),
      edge("e2", "hub", "b", []),
      edge("e3", "hub", "c"),
      edge("e4", "a", "b", ["cam-2", "cam-3"]),
    ]);

    expect(coverage.get("hub")).toEqual({
      observedRoutes: 1,
      totalRoutes: 3,
      ratio: 2 / 3,
    });
    expect(coverage.get("a")).toEqual({
      observedRoutes: 2,
      totalRoutes: 2,
      ratio: 1,
    });
    expect(coverage.get("c")).toEqual({
      observedRoutes: 0,
      totalRoutes: 1,
      ratio: 0.5,
    });
  });

  it("ルートのないポイントは含めない", () => {
    expect(deriveObservationCoverage([]).size).toBe(0);
  });
});

describe("routeCoverage", () => {
  it("両端のポイントのうち低い方の値を返す", () => {
    const edges = [
      edge("e1", "hub", "a", ["cam-1"]),
      edge("e2", "hub", "b"),
      edge("e3", "a", "b", ["cam-2"]),
    ];
    const coverage = deriveObservationCoverage(edges);

    expect(routeCoverage(edges[0], coverage)).toBe(0.75);
    expect(routeCoverage(edges[2], coverage)).toBe(0.75);
  });
});

describe("coverageColor", () => {
  it("50% から 100% を、低い側の色から高い側の色への混合の割合に写す", () => {
    expect(coverageColor(0.5)).toContain("var(--graph-crowd-low) 0%");
    expect(coverageColor(0.75)).toContain("var(--graph-crowd-low) 50%");
    expect(coverageColor(1)).toContain("var(--graph-crowd-low) 100%");
  });
});

describe("withObservationCoverage", () => {
  const point = (id: string): GraphNodeType => ({
    id,
    type: "graph",
    position: { x: 0, y: 0 },
    data: { labels: { ja: id }, nodeType: "GOAL" },
  });

  it("ポイントとルートに値を、観測点のないルートに未観測の印を付ける", () => {
    const { nodes, edges } = withObservationCoverage(
      [point("a"), point("b"), point("c")],
      [edge("e1", "a", "b", ["cam-1"]), edge("e2", "b", "c")],
    );

    expect(
      nodes.map((n) =>
        isPointNode(n) ? n.data.observationCoverage?.ratio : undefined,
      ),
    ).toEqual([1, 0.75, 0.5]);
    expect(edges.map((e) => e.data?.observationCoverage)).toEqual([0.75, 0.5]);
    expect(edges.map((e) => e.data?.unobserved)).toEqual([undefined, true]);
  });
});
