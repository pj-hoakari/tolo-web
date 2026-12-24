import { describe, expect, it } from "vitest";
import {
  type GraphCanvasNode,
  type GraphNodeType,
  type GroupNodeType,
  isGroupNode,
  isPointNode,
  type NodeType,
} from "../type";
import {
  absolutePositionOf,
  fitGroupsToChildren,
  GROUP_DEFAULT_HEIGHT,
  GROUP_DEFAULT_WIDTH,
  GROUP_FIT_PADDING_BOTTOM,
  GROUP_FIT_PADDING_TOP,
  GROUP_FIT_PADDING_X,
  GROUP_MIN_HEIGHT,
  GROUP_MIN_WIDTH,
  sizeOf,
} from "./groups";
import { moveToGroup, selectableParentGroups } from "./moveToGroup";

const POINT_WIDTH = 160;
const POINT_HEIGHT = 56;
const SNUG_WIDTH = POINT_WIDTH + GROUP_FIT_PADDING_X * 2;
const SNUG_HEIGHT =
  POINT_HEIGHT + GROUP_FIT_PADDING_TOP + GROUP_FIT_PADDING_BOTTOM;

function point(
  id: string,
  left: number,
  top: number,
  parentId?: string,
  nodeType: NodeType = "GOAL_TRANSIT_MIXED",
): GraphNodeType {
  return {
    id,
    type: "graph",
    position: { x: left + POINT_WIDTH / 2, y: top + POINT_HEIGHT / 2 },
    measured: { width: POINT_WIDTH, height: POINT_HEIGHT },
    ...(parentId ? { parentId } : {}),
    data: { labels: { ja: id }, nodeType },
  };
}

function firstMember(id: string, parentId: string): GraphNodeType {
  return point(id, GROUP_FIT_PADDING_X, GROUP_FIT_PADDING_TOP, parentId);
}

function group(
  id: string,
  left: number,
  top: number,
  width: number,
  height: number,
  parentId?: string,
  data: Partial<GroupNodeType["data"]> = {},
): GroupNodeType {
  return {
    id,
    type: "graphGroup",
    position: { x: left, y: top },
    width,
    height,
    ...(parentId ? { parentId } : {}),
    data: { labels: { ja: id }, ...data },
  };
}

function find(nodes: GraphCanvasNode[], id: string): GraphCanvasNode {
  const node = nodes.find((n) => n.id === id);
  if (!node) throw new Error(`${id} is missing`);
  return node;
}

function box(nodes: GraphCanvasNode[], id: string) {
  const node = find(nodes, id);
  const { x, y } = absolutePositionOf(
    node,
    new Map(nodes.map((n) => [n.id, n])),
  );
  const { width, height } = sizeOf(node);
  const left = isPointNode(node) ? x - width / 2 : x;
  const top = isPointNode(node) ? y - height / 2 : y;
  return { left, top, right: left + width, bottom: top + height };
}

type Box = ReturnType<typeof box>;

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const contains = (outer: Box, inner: Box) =>
  outer.left <= inner.left &&
  outer.top <= inner.top &&
  inner.right <= outer.right &&
  inner.bottom <= outer.bottom;

function layoutProblems(nodes: GraphCanvasNode[]): string[] {
  const boxes = new Map(nodes.map((n) => [n.id, box(nodes, n.id)]));
  const boxOf = (id: string) => boxes.get(id) ?? box(nodes, id);
  return nodes.flatMap((a, i) => [
    ...(a.parentId && !contains(boxOf(a.parentId), boxOf(a.id))
      ? [`${a.id} sticks out of ${a.parentId}`]
      : []),
    ...nodes
      .slice(i + 1)
      .filter(
        (b) => a.parentId === b.parentId && overlaps(boxOf(a.id), boxOf(b.id)),
      )
      .map((b) => `${a.id} overlaps ${b.id}`),
  ]);
}

describe("moveToGroup: グループへ入れる", () => {
  it("グループ内に空きがあれば、そこへ入れてグループの大きさを変えない", () => {
    const nodes = [
      group("g", 0, 0, 600, 400, undefined, { minWidth: 600, minHeight: 400 }),
      firstMember("a", "g"),
      point("p", 1000, 0),
    ];

    const moved = moveToGroup(nodes, "p", "g");

    expect(find(moved, "p").parentId).toBe("g");
    expect(box(moved, "g")).toEqual(box(nodes, "g"));
    expect(box(moved, "a")).toEqual(box(nodes, "a"));
    expect(layoutProblems(moved)).toEqual([]);
  });

  it("空きのないグループが広がっても右隣のポイントを覆わず、隣同士の並びを保つ", () => {
    const nodes = [
      group("g", 0, 0, SNUG_WIDTH, SNUG_HEIGHT),
      firstMember("a", "g"),
      point("near", SNUG_WIDTH + 20, 0),
      point("far", SNUG_WIDTH + 220, 70),
      point("p", 0, 1000),
    ];

    const moved = moveToGroup(nodes, "p", "g");

    expect(find(moved, "p").parentId).toBe("g");
    expect(box(moved, "g").right).toBeGreaterThan(box(nodes, "near").left);
    expect(layoutProblems(moved)).toEqual([]);
    expect(box(moved, "far").left - box(moved, "near").left).toBe(
      box(nodes, "far").left - box(nodes, "near").left,
    );
    expect(box(moved, "far").top).toBe(box(nodes, "far").top);
    expect(box(moved, "near").top).toBe(box(nodes, "near").top);
  });

  it("広がったグループの邪魔にならない要素は動かさない", () => {
    const nodes = [
      group("g", 0, 0, SNUG_WIDTH, SNUG_HEIGHT),
      firstMember("a", "g"),
      point("left", -400, 0),
      point("right", 2000, 0),
      point("below", 0, 600),
      point("p", 0, 1000),
    ];

    const moved = moveToGroup(nodes, "p", "g");

    expect(box(moved, "g").right).toBeGreaterThan(box(nodes, "g").right);
    for (const id of ["a", "left", "right", "below"])
      expect(box(moved, id), id).toEqual(box(nodes, id));
  });

  it("内側のグループへ入れて外側のグループも広がるとき、外側の隣の要素を覆わない", () => {
    const outerWidth = SNUG_WIDTH + GROUP_FIT_PADDING_X * 2;
    const nodes = [
      group(
        "outer",
        0,
        0,
        outerWidth,
        SNUG_HEIGHT + GROUP_FIT_PADDING_TOP + GROUP_FIT_PADDING_BOTTOM,
      ),
      group(
        "inner",
        GROUP_FIT_PADDING_X,
        GROUP_FIT_PADDING_TOP,
        SNUG_WIDTH,
        SNUG_HEIGHT,
        "outer",
      ),
      firstMember("a", "inner"),
      point("neighbour", outerWidth + 20, 100),
      point("p", 0, 1000),
    ];

    const moved = moveToGroup(nodes, "p", "inner");

    expect(find(moved, "p").parentId).toBe("inner");
    expect(box(moved, "outer").right).toBeGreaterThan(
      box(nodes, "neighbour").left,
    );
    expect(layoutProblems(moved)).toEqual([]);
  });

  it("背の高いグループを入れても下隣の要素を覆わず、中身も一緒に移る", () => {
    const nodes = [
      group("g", 0, 0, SNUG_WIDTH, SNUG_HEIGHT),
      firstMember("a", "g"),
      point("below", 0, SNUG_HEIGHT + 20),
      group("tall", 1000, 0, SNUG_WIDTH, 700, undefined, { minHeight: 700 }),
      firstMember("child", "tall"),
    ];

    const moved = moveToGroup(nodes, "tall", "g");

    expect(find(moved, "tall").parentId).toBe("g");
    expect(find(moved, "child")).toEqual(find(nodes, "child"));
    expect(box(moved, "g").bottom).toBeGreaterThan(box(nodes, "below").top);
    expect(layoutProblems(moved)).toEqual([]);
  });
});

describe("moveToGroup: グループから出す", () => {
  const nested = () => [
    group("outer", 0, 0, 900, 600, undefined, {
      minWidth: 900,
      minHeight: 600,
    }),
    group(
      "inner",
      GROUP_FIT_PADDING_X,
      GROUP_FIT_PADDING_TOP,
      SNUG_WIDTH,
      SNUG_HEIGHT,
      "outer",
    ),
    firstMember("p", "inner"),
  ];

  it("入れ子のグループから所属なしにすると、すべてのグループの外に出る", () => {
    const moved = moveToGroup(nested(), "p", undefined);

    expect(find(moved, "p").parentId).toBeUndefined();
    expect(overlaps(box(moved, "p"), box(moved, "outer"))).toBe(false);
    expect(overlaps(box(moved, "p"), box(moved, "inner"))).toBe(false);
    expect(layoutProblems(moved)).toEqual([]);
  });

  it("1つ外側のグループへ移すと、内側のグループの外で外側のグループの中に入る", () => {
    const moved = moveToGroup(nested(), "p", "outer");

    expect(find(moved, "p").parentId).toBe("outer");
    expect(find(moved, "inner").parentId).toBe("outer");
    expect(layoutProblems(moved)).toEqual([]);
  });

  it("最後の子が出た小さいグループが既定の大きさに戻っても、隣の要素を覆わない", () => {
    const nodes = [
      group("g", 0, 0, SNUG_WIDTH, SNUG_HEIGHT),
      firstMember("p", "g"),
      point("right", SNUG_WIDTH + 20, 0),
      point("below", 0, SNUG_HEIGHT + 20),
    ];

    const moved = moveToGroup(nodes, "p", undefined);

    expect(sizeOf(find(moved, "g"))).toEqual({
      width: GROUP_DEFAULT_WIDTH,
      height: GROUP_DEFAULT_HEIGHT,
    });
    expect(layoutProblems(moved)).toEqual([]);
  });
});

describe("moveToGroup: 何も変えない操作", () => {
  const nodes = [
    group("parent", 0, 0, 900, 600),
    group("child", 48, 56, 480, 320, "parent"),
    firstMember("p", "child"),
    point("free", 1200, 0),
    point("external", 1200, 400, undefined, "EXTERNAL"),
  ];

  it.each([
    ["自分自身", "parent", "parent"],
    ["自分の子孫", "parent", "child"],
    ["今と同じグループ", "p", "child"],
    ["所属のないポイントの所属なし", "free", undefined],
    ["外部ポイントのグループ", "external", "parent"],
    ["存在しないノードのグループ", "missing", "parent"],
    ["存在しないグループ", "free", "missing"],
    ["グループではないポイント", "free", "p"],
  ])("%sを選んでも元の配列をそのまま返す", (_, id, parentId) => {
    expect(moveToGroup(nodes, id, parentId)).toBe(nodes);
  });

  it("所属先の候補から自分自身と子孫を除き、外部ポイントと存在しないノードには候補を出さない", () => {
    const candidates = (id: string) =>
      selectableParentGroups(nodes, id).map((g) => g.id);

    expect(candidates("free")).toEqual(["parent", "child"]);
    expect(candidates("p")).toEqual(["parent", "child"]);
    expect(candidates("child")).toEqual(["parent"]);
    expect(candidates("parent")).toEqual([]);
    expect(candidates("external")).toEqual([]);
    expect(candidates("missing")).toEqual([]);
  });
});

describe("moveToGroup: 無作為な配置", () => {
  function createRandom(seed: number) {
    let state = seed;
    return (max: number) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.floor((state / 2 ** 32) * max);
    };
  }

  function randomLayout(random: (max: number) => number): GraphCanvasNode[] {
    const nodes: GraphCanvasNode[] = [];
    const place = (
      parentId: string | undefined,
      depth: number,
      count: number,
    ) => {
      let left = GROUP_FIT_PADDING_X;
      let top = GROUP_FIT_PADDING_TOP;
      let right = 0;
      let bottom = 0;
      for (let i = 0; i < count; i++) {
        if (i > 0 && random(3) === 0) {
          left = GROUP_FIT_PADDING_X;
          top = bottom + random(80);
        }
        const id = `n${nodes.length}`;
        let width = POINT_WIDTH;
        let height = POINT_HEIGHT;
        if (depth < 3 && random(2) === 0) {
          const container = group(id, left, top, 0, 0, parentId);
          nodes.push(container);
          const content = place(id, depth + 1, random(4));
          if (random(3) === 0) {
            container.data.minWidth = 200 + random(600);
            container.data.minHeight = 120 + random(500);
          }
          width = Math.max(content.width, container.data.minWidth ?? 0);
          height = Math.max(content.height, container.data.minHeight ?? 0);
          container.width = width;
          container.height = height;
        } else {
          nodes.push(point(id, left, top, parentId));
        }
        right = Math.max(right, left + width);
        bottom = Math.max(bottom, top + height);
        left += width + random(80);
      }
      return count === 0
        ? { width: GROUP_DEFAULT_WIDTH, height: GROUP_DEFAULT_HEIGHT }
        : {
            width: Math.max(right + GROUP_FIT_PADDING_X, GROUP_MIN_WIDTH),
            height: Math.max(
              bottom + GROUP_FIT_PADDING_BOTTOM,
              GROUP_MIN_HEIGHT,
            ),
          };
    };
    place(undefined, 0, 3 + random(5));
    return nodes;
  }

  it("どの要素をどこへ移しても、同じ階層の要素は重ならず子は親に収まる", () => {
    const random = createRandom(20261224);
    let moves = 0;
    for (let layout = 0; layout < 300; layout++) {
      let nodes = randomLayout(random);
      expect(layoutProblems(nodes), `layout ${layout}`).toEqual([]);
      expect(fitGroupsToChildren(nodes), `layout ${layout}`).toBe(nodes);
      for (let step = 0; step < 8; step++) {
        const { id } = nodes[random(nodes.length)];
        const choices = [
          undefined,
          ...selectableParentGroups(nodes, id).map((g) => g.id),
        ];
        const parentId = choices[random(choices.length)];
        const moved = moveToGroup(nodes, id, parentId);
        const label = `layout ${layout} step ${step}: ${id} -> ${parentId}`;
        expect(find(moved, id).parentId, label).toBe(parentId);
        expect(layoutProblems(moved), label).toEqual([]);
        expect(moved.filter(isGroupNode).length, label).toBe(
          nodes.filter(isGroupNode).length,
        );
        if (moved !== nodes) moves++;
        nodes = moved;
      }
    }
    expect(moves).toBeGreaterThan(1000);
  });
});
