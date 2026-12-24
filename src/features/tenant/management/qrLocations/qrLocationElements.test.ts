import { expect, it } from "vitest";
import { PLACEHOLDER_GRAPH } from "@/features/graph";
import { isExternalNode } from "../graph/type";
import { withObservationPointPlacements } from "../graph/utils/observationPoints";
import {
  qrElementOptions,
  withGroupedLabels,
  withUnselectableDimmed,
} from "./qrLocationElements";

const options = qrElementOptions(
  withGroupedLabels(
    withObservationPointPlacements(
      PLACEHOLDER_GRAPH,
      new Map([["cam-1", { kind: "edge", id: "ph_e2" }]]),
    ),
    "ja",
    "外部",
    (element, group) => `${element}（${group}）`,
  ),
  "ja",
);

it("ポイント、ルートの順に、グループと名前の順で並べる", () => {
  const kinds = options.map((o) => o.element.kind);
  expect(kinds).toEqual(kinds.toSorted((a, b) => (a < b ? 1 : -1)));
  const floors = options
    .filter((o) => o.element.kind === "node")
    .map((o) => o.label.match(/（(.+)）$/)?.[1]);
  expect(new Set(floors)).toEqual(new Set(["1F", "2F"]));
  expect(floors).toEqual(floors.toSorted());
  expect(options.find((o) => o.element.id === "ph_e8")?.label).toBe(
    "1F 階段（1F） ⇌ 2F 階段（2F）",
  );
});

it("名前の数字は、全角と半角を区別せず大きさの順に並べる", () => {
  const nodes = ["10", "５０４", "502", "9"].map((label) => ({
    id: label,
    type: "graph" as const,
    position: { x: 0, y: 0 },
    data: { label, labels: { ja: label }, nodeType: "GOAL" as const },
  }));
  expect(
    qrElementOptions({ nodes, edges: [] }, "ja").map((o) => o.label),
  ).toEqual(["9", "10", "502", "５０４"]);
});

it("グループ、外部ポイント、外部ポイントとつながるルートを除く", () => {
  const ids = options.map((o) => o.element.id);
  for (const id of ["ph_floor1", "external", "ph_e_external_in"]) {
    expect(ids).not.toContain(id);
  }
});

it("観測点がある要素だけに印を付ける", () => {
  expect(options.filter((o) => o.observed).map((o) => o.element.id)).toEqual([
    "ph_e2",
  ]);
});

it("観測点がある要素と、外部ポイントとつながる要素だけを薄くする", () => {
  const { nodes, edges } = withUnselectableDimmed(PLACEHOLDER_GRAPH, options);
  const dimmed = [...nodes, ...edges]
    .filter((e) => e.className)
    .map((e) => e.id);
  expect(dimmed).toContain("ph_e2");
  expect(dimmed).toContain("ph_e_external_in");
  expect(dimmed).not.toContain("ph_floor1");
  expect(dimmed).not.toContain("ph_booth");
  expect(dimmed).not.toContain("ph_e8");
});

it("グラフに外部ポイントがなくても、図に足される外部ポイントを薄くする", () => {
  const { nodes } = withUnselectableDimmed(
    {
      nodes: PLACEHOLDER_GRAPH.nodes.filter((n) => !isExternalNode(n)),
      edges: [],
    },
    options,
  );
  expect(nodes.find((n) => n.id === "external")?.className).toBeTruthy();
});
