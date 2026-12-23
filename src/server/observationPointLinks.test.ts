import { create } from "@bufbuild/protobuf";
import {
  EdgeDirection,
  GraphDocumentSchema,
  NodeType,
  ObservationPointMappingSchema,
} from "@pj-hoakari/tolo-graph-authoring-client-es/tolo/graph/v1/graph_pb";
import { describe, expect, it } from "vitest";
import {
  isLinkable,
  planObservationPointLinks,
  unlinkableElements,
} from "./observationPointLinks";

const onPoint = (observationPointId: string, id: string) =>
  create(ObservationPointMappingSchema, {
    observationPointId,
    anchor: { target: { case: "pointId", value: id } },
  });
const onRoute = (
  observationPointId: string,
  id: string,
  routePosition?: number,
) =>
  create(ObservationPointMappingSchema, {
    observationPointId,
    anchor: { target: { case: "routeId", value: id }, routePosition },
  });

const document = create(GraphDocumentSchema, {
  nodes: [
    { nodeId: "p1", nodeType: NodeType.GOAL },
    { nodeId: "p2", nodeType: NodeType.GOAL },
    { nodeId: "out", nodeType: NodeType.EXTERNAL },
  ],
  edges: [
    {
      edgeId: "e1",
      sourceNodeId: "p1",
      targetNodeId: "p2",
      direction: EdgeDirection.BOTH_WAYS,
    },
    {
      edgeId: "e-out",
      sourceNodeId: "p1",
      targetNodeId: "out",
      direction: EdgeDirection.BOTH_WAYS,
    },
  ],
});

describe("planObservationPointLinks", () => {
  it("新しい観測点と別の要素へ移した観測点だけを紐づけ、外した観測点だけを解除する", () => {
    expect(
      planObservationPointLinks(
        [
          onPoint("kept", "p1"),
          onRoute("kept-on-route", "e1", 0.25),
          onPoint("moved", "p1"),
          onPoint("removed", "p1"),
          onPoint("untouched", "p2"),
        ],
        [
          { observationPointId: "kept", element: { kind: "node", id: "p1" } },
          {
            observationPointId: "kept-on-route",
            element: { kind: "edge", id: "e1" },
          },
          { observationPointId: "moved", element: { kind: "node", id: "p2" } },
          { observationPointId: "removed", element: null },
          { observationPointId: "new", element: { kind: "edge", id: "e1" } },
        ],
      ),
    ).toEqual({
      map: [
        { observationPointId: "moved", element: { kind: "node", id: "p2" } },
        { observationPointId: "new", element: { kind: "edge", id: "e1" } },
      ],
      unmap: ["removed"],
    });
  });

  it("ポイントと同じ ID のルートへ移すと別の要素として紐づけ直す", () => {
    expect(
      planObservationPointLinks(
        [onPoint("moved", "same")],
        [
          {
            observationPointId: "moved",
            element: { kind: "edge", id: "same" },
          },
        ],
      ).map,
    ).toHaveLength(1);
  });

  it("すでに解除されている観測点の解除は何もしない", () => {
    expect(
      planObservationPointLinks(
        [],
        [{ observationPointId: "gone", element: null }],
      ),
    ).toEqual({ map: [], unmap: [] });
  });
});

describe("isLinkable", () => {
  it.each([
    ["ポイント", { kind: "node", id: "p1" }, true],
    ["ポイント同士のルート", { kind: "edge", id: "e1" }, true],
    ["外部ポイント", { kind: "node", id: "out" }, false],
    ["外部ポイントとつながるルート", { kind: "edge", id: "e-out" }, false],
    ["ないポイント", { kind: "node", id: "gone" }, false],
  ] as const)("%s", (_, element, expected) => {
    expect(isLinkable(document, element)).toBe(expected);
  });
});

describe("unlinkableElements", () => {
  it("紐づけ先がなくなった要素を重複なく返す", () => {
    expect(
      unlinkableElements(document, [
        onPoint("a", "gone"),
        onPoint("b", "gone"),
        onPoint("c", "p1"),
        onRoute("d", "gone-route"),
      ]),
    ).toEqual([
      { kind: "node", id: "gone" },
      { kind: "edge", id: "gone-route" },
    ]);
  });
});
