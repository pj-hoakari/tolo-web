import { describe, expect, it } from "vitest";
import type { FlowElementState } from "@/features/flowState/type";
import type { LinkableElement } from "@/features/graph/graphDataSchema";
import type { GraphEdgeType, GraphNodeType } from "../type";
import {
  changedObservationPointLinks,
  flowStatesByObservationPoint,
  linkableElementLabel,
  observationPointPlacements,
  withObservationPointPlacements,
} from "./observationPoints";

function node(id: string, observationPointIds?: string[]): GraphNodeType {
  return {
    id,
    type: "graph",
    position: { x: 0, y: 0 },
    data: { labels: { ja: id }, nodeType: "GOAL", observationPointIds },
  };
}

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

describe("observationPointPlacements", () => {
  it("ポイントとルートの紐づけを観測点ごとの紐づけ先にする", () => {
    const nodes = [node("n1", ["cam-1", "cam-2"]), node("n2")];
    const edges = [edge("e1", "n1", "n2", ["cam-e1"]), edge("e2", "n2", "n1")];

    expect(observationPointPlacements({ nodes, edges })).toEqual(
      new Map([
        ["cam-1", { kind: "node", id: "n1" }],
        ["cam-2", { kind: "node", id: "n1" }],
        ["cam-e1", { kind: "edge", id: "e1" }],
      ]),
    );
  });

  it("紐づけが無ければ空", () => {
    expect(
      observationPointPlacements({ nodes: [node("n1")], edges: [] }),
    ).toEqual(new Map());
  });
});

describe("withObservationPointPlacements", () => {
  it("紐づけ先の要素に観測点を載せ、紐づけ先でない要素からは外す", () => {
    const graph = {
      nodes: [node("n1", ["old"]), node("n2")],
      edges: [edge("e1", "n1", "n2")],
    };

    expect(
      withObservationPointPlacements(
        graph,
        new Map([
          ["cam-1", { kind: "node", id: "n2" }],
          ["cam-2", { kind: "node", id: "n2" }],
          ["cam-3", { kind: "edge", id: "e1" }],
        ]),
      ),
    ).toEqual({
      nodes: [node("n1"), node("n2", ["cam-1", "cam-2"])],
      edges: [edge("e1", "n1", "n2", ["cam-3"])],
    });
  });
});

describe("changedObservationPointLinks", () => {
  const saved = new Map<string, LinkableElement>([
    ["kept", { kind: "node", id: "n1" }],
    ["moved", { kind: "node", id: "n1" }],
    ["removed", { kind: "edge", id: "e1" }],
  ]);

  it("足した・移した・外した観測点だけを返す", () => {
    expect(
      changedObservationPointLinks(
        saved,
        new Map([
          ["kept", { kind: "node", id: "n1" }],
          ["moved", { kind: "edge", id: "n1" }],
          ["added", { kind: "node", id: "n2" }],
        ]),
      ),
    ).toEqual([
      { observationPointId: "moved", element: { kind: "edge", id: "n1" } },
      { observationPointId: "removed", element: null },
      { observationPointId: "added", element: { kind: "node", id: "n2" } },
    ]);
  });

  it("保存に失敗した観測点は、元に戻していても送り直す", () => {
    expect(
      changedObservationPointLinks(saved, saved, ["added", "moved"]),
    ).toEqual([
      { observationPointId: "added", element: null },
      { observationPointId: "moved", element: { kind: "node", id: "n1" } },
    ]);
  });
});

describe("linkableElementLabel", () => {
  const graph = {
    nodes: [
      { ...node("n1"), data: { ...node("n1").data, label: "入口" } },
      { ...node("n2"), data: { ...node("n2").data, label: "" } },
    ],
    edges: [edge("e1", "n1", "n2")],
  };

  it.each([
    ["ポイントはラベル", { kind: "node", id: "n1" }, "入口"],
    ["ラベルのないポイントは ID", { kind: "node", id: "n2" }, "n2"],
    ["グラフにない要素は ID", { kind: "edge", id: "gone" }, "gone"],
  ] as const)("%s", (_, element, expected) => {
    expect(linkableElementLabel(graph, element)).toBe(expected);
  });

  it("ルートは両端のラベル", () => {
    expect(linkableElementLabel(graph, { kind: "edge", id: "e1" })).toContain(
      "入口",
    );
  });
});

describe("flowStatesByObservationPoint", () => {
  function state(kind: "point" | "route", id: string): FlowElementState {
    return {
      target: { kind, id },
      observation: "ok",
      history: "none",
      linePoints: 5,
      skipped: [],
    };
  }

  it("観測点が紐づいたポイントとルートの状態を観測点 ID で引けるようにする", () => {
    const nodes = [node("n1", ["cam-1"]), node("n2", ["cam-2"])];
    const edges = [edge("n1", "n1", "n2", ["cam-e1"])];
    const states = [
      state("point", "n1"),
      state("route", "n1"),
      state("point", "gone"),
    ];

    expect(flowStatesByObservationPoint(nodes, edges, states)).toEqual(
      new Map([
        ["cam-1", states[0]],
        ["cam-e1", states[1]],
      ]),
    );
  });
});
