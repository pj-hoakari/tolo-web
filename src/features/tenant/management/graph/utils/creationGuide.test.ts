import { describe, expect, it } from "vitest";
import { graphDataSchema } from "@/features/graph/graphDataSchema";
import { isExternalNode } from "../type";
import {
  buildGuideGraph,
  type GuideRoutes,
  linkBetween,
  withLink,
} from "./creationGuide";
import { EXTERNAL_NODE_ID } from "./graphMutations";

const points = [
  { id: "a", label: " 入口 " },
  { id: "b", label: "ホール" },
  { id: "c", label: "展示室" },
];

describe("linkBetween / withLink", () => {
  it("reads the same route from either endpoint", () => {
    const routes = withLink({}, "a", "b", "outgoing");
    expect(linkBetween(routes, "a", "b")).toBe("outgoing");
    expect(linkBetween(routes, "b", "a")).toBe("incoming");
  });

  it("replaces the route when set from the other endpoint", () => {
    const routes = withLink(
      withLink({}, "a", "b", "both"),
      "b",
      "a",
      "outgoing",
    );
    expect(Object.values(routes)).toEqual([
      { source: "b", target: "a", direction: "oneway" },
    ]);
    expect(linkBetween(withLink(routes, "a", "b", "none"), "a", "b")).toBe(
      "none",
    );
  });
});

describe("buildGuideGraph", () => {
  let routes: GuideRoutes = {};
  routes = withLink(routes, EXTERNAL_NODE_ID, "a", "both");
  routes = withLink(routes, "a", "b", "both");
  routes = withLink(routes, "b", "c", "outgoing");
  routes = withLink(routes, "c", "removed", "both");

  const graph = buildGuideGraph(points, routes, "ja");

  it("is a graph the save API accepts", () => {
    expect(graphDataSchema.safeParse(graph).success).toBe(true);
  });

  it("creates the listed points and one external point", () => {
    expect(graph.nodes.filter(isExternalNode).map((n) => n.id)).toEqual([
      EXTERNAL_NODE_ID,
    ]);
    expect(
      graph.nodes
        .filter((n) => !isExternalNode(n))
        .map((n) => [n.id, n.data.labels]),
    ).toEqual([
      ["a", { ja: "入口" }],
      ["b", { ja: "ホール" }],
      ["c", { ja: "展示室" }],
    ]);
  });

  it("drops routes to points that are no longer listed", () => {
    expect(
      graph.edges.map((e) => [e.source, e.target, e.data?.direction]),
    ).toEqual([
      [EXTERNAL_NODE_ID, "a", "both"],
      ["a", "b", "both"],
      ["b", "c", "oneway"],
    ]);
  });

  it("lays out every point at a distinct position", () => {
    const positions = new Set(
      graph.nodes.map((n) => `${n.position.x},${n.position.y}`),
    );
    expect(positions.size).toBe(graph.nodes.length);
  });
});
