import { create } from "@bufbuild/protobuf";
import {
  EdgeDirection,
  GraphDocumentSchema,
  NodeType,
} from "@pj-hoakari/tolo-graph-authoring-client-es/tolo/graph/v1/graph_pb";
import { describe, expect, it } from "vitest";
import { PLACEHOLDER_GRAPH } from "@/features/graph/placeholderGraph";
import type { GraphData } from "@/features/tenant/management/graph/type";
import { fromGraphDocument, toGraphDocument } from "./graphDocument";

describe("graphDocument", () => {
  it("PLACEHOLDER_GRAPH を往復させても変わらない", () => {
    expect(fromGraphDocument(toGraphDocument(PLACEHOLDER_GRAPH))).toEqual(
      PLACEHOLDER_GRAPH,
    );
  });

  it("子が先に並んだ深い入れ子でも親グループを先に返し、ポイントはその後に並ぶ", () => {
    const document = create(GraphDocumentSchema, {
      nodes: [
        { nodeId: "p", nodeType: NodeType.GOAL, groupId: "c", layout: {} },
      ],
      groups: [
        { groupId: "c", parentGroupId: "b", layout: { width: 1, height: 1 } },
        { groupId: "b", parentGroupId: "a", layout: { width: 1, height: 1 } },
        { groupId: "a", layout: { width: 1, height: 1 } },
      ],
    });
    const { nodes } = fromGraphDocument(document);
    expect(nodes.map((n) => [n.id, n.parentId])).toEqual([
      ["a", undefined],
      ["b", "a"],
      ["c", "b"],
      ["p", "c"],
    ]);
  });

  it("列挙値と省略可能なフィールドを双方向に対応づける", () => {
    const graph: GraphData = {
      nodes: [
        {
          id: "g",
          type: "graphGroup",
          position: { x: 1, y: 2 },
          width: 300,
          height: 200,
          data: { labels: { ja: "階" }, minWidth: 250, minHeight: 150 },
        },
        {
          id: "p1",
          type: "graph",
          position: { x: 10, y: 20 },
          parentId: "g",
          data: {
            labels: { en: "Gate" },
            nodeType: "EXTERNAL",
            observationPointIds: ["0123456789abcdef"],
          },
        },
        {
          id: "p2",
          type: "graph",
          position: { x: 30, y: 40 },
          data: { labels: {}, nodeType: "GOAL_TRANSIT_MIXED" },
        },
      ],
      edges: [
        {
          id: "e1",
          source: "p1",
          target: "p2",
          type: "graph",
          data: { direction: "oneway", label: "通路" },
        },
        {
          id: "e2",
          source: "p2",
          target: "p1",
          type: "graph",
          data: { direction: "both" },
        },
      ],
    };

    const document = toGraphDocument(graph);
    expect(document.groups[0]).toMatchObject({
      groupId: "g",
      parentGroupId: "",
      layout: { x: 1, y: 2, width: 300, height: 200 },
      minWidth: 250,
      minHeight: 150,
    });
    expect(document.nodes.map((n) => [n.nodeType, n.groupId])).toEqual([
      [NodeType.EXTERNAL, "g"],
      [NodeType.GOAL_TRANSIT_MIXED, ""],
    ]);
    expect(document.edges.map((e) => [e.direction, e.label])).toEqual([
      [EdgeDirection.ONE_WAY, "通路"],
      [EdgeDirection.BOTH_WAYS, undefined],
    ]);

    const roundTripped = fromGraphDocument(document);
    expect(roundTripped).toEqual({
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === "p1"
          ? { ...n, data: { labels: { en: "Gate" }, nodeType: "EXTERNAL" } }
          : n,
      ),
    });
    expect(roundTripped.edges[1].data).not.toHaveProperty("label");
    expect(roundTripped.nodes[2]).not.toHaveProperty("parentId");
  });

  it("文書を往復させてもゲート指定を保ち、指定のないポイントには gate を付けない", () => {
    const document = create(GraphDocumentSchema, {
      nodes: [
        { nodeId: "g1", nodeType: NodeType.GOAL, layout: {} },
        { nodeId: "p1", nodeType: NodeType.TRANSIT_ONLY, layout: {} },
        { nodeId: "g2", nodeType: NodeType.GOAL_TRANSIT_MIXED, layout: {} },
      ],
      gates: [{ nodeId: "g2" }, { nodeId: "g1" }],
    });

    const graph = fromGraphDocument(document);
    expect(graph.nodes.map((n) => [n.id, "gate" in n.data])).toEqual([
      ["g1", true],
      ["p1", false],
      ["g2", true],
    ]);
    expect(
      toGraphDocument(graph)
        .gates.map((g) => g.nodeId)
        .sort(),
    ).toEqual(["g1", "g2"]);
  });

  it("ルートの方向変更可と容量の目安を往復させても保ち、持たないルートには付けない", () => {
    const document = create(GraphDocumentSchema, {
      nodes: [
        { nodeId: "p1", nodeType: NodeType.GOAL, layout: {} },
        { nodeId: "p2", nodeType: NodeType.GOAL, layout: {} },
      ],
      edges: [
        {
          edgeId: "estimated",
          sourceNodeId: "p1",
          targetNodeId: "p2",
          direction: EdgeDirection.BOTH_WAYS,
          directionChangeable: true,
        },
        {
          edgeId: "entered",
          sourceNodeId: "p2",
          targetNodeId: "p1",
          direction: EdgeDirection.BOTH_WAYS,
          directionChangeable: true,
          capacityHint: 40,
        },
        {
          edgeId: "fixed",
          sourceNodeId: "p1",
          targetNodeId: "p2",
          direction: EdgeDirection.BOTH_WAYS,
        },
      ],
    });

    const graph = fromGraphDocument(document);
    expect(graph.edges.map((e) => e.data)).toEqual([
      { direction: "both", directionChangeable: true },
      { direction: "both", directionChangeable: true, capacityHint: 40 },
      { direction: "both" },
    ]);
    expect(toGraphDocument(graph)).toEqual(document);
  });

  it("削除したポイントを指すゲート指定は文書に残らない", () => {
    const graph = fromGraphDocument(
      create(GraphDocumentSchema, {
        nodes: [
          { nodeId: "g1", nodeType: NodeType.GOAL, layout: {} },
          { nodeId: "g2", nodeType: NodeType.GOAL, layout: {} },
        ],
        gates: [{ nodeId: "g1" }, { nodeId: "g2" }],
      }),
    );

    const document = toGraphDocument({
      ...graph,
      nodes: graph.nodes.filter((n) => n.id !== "g1"),
    });
    expect(document.gates.map((g) => g.nodeId)).toEqual(["g2"]);
  });
});
