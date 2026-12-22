import { describe, expect, it } from "vitest";
import type { GraphData } from "@/features/tenant/management/graph/type";
import { flowTargetName } from "./flowCycle";

const group = (id: string, label: string): GraphData["nodes"][number] => ({
  id,
  type: "graphGroup",
  position: { x: 0, y: 0 },
  data: { labels: { ja: label } },
});
const point = (
  id: string,
  label: string,
  parentId?: string,
): GraphData["nodes"][number] => ({
  id,
  type: "graph",
  position: { x: 0, y: 0 },
  parentId,
  data: { labels: { ja: label }, nodeType: "TRANSIT_ONLY" },
});
const graph: GraphData = {
  nodes: [
    group("f1", "1F"),
    group("f2", "2F"),
    point("s1", "階段", "f1"),
    point("s2", "階段", "f2"),
    point("hall", "ホール", "f1"),
    point("gate", "入口"),
  ],
  edges: [
    { id: "stairs", source: "s1", target: "s2", type: "graph" },
    { id: "lobby", source: "gate", target: "hall", type: "graph" },
  ],
};

describe("flowTargetName", () => {
  it("同じ名前のポイントにはグループの名前を添える", () => {
    expect(flowTargetName({ kind: "route", id: "stairs" }, graph, "ja")).toBe(
      "1F 階段 → 2F 階段",
    );
  });

  it("名前が重ならないポイントはそのまま", () => {
    expect(flowTargetName({ kind: "route", id: "lobby" }, graph, "ja")).toBe(
      "入口 → ホール",
    );
  });
});
