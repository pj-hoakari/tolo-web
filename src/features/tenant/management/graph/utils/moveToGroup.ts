import type { XYPosition } from "@xyflow/react";
import {
  type GraphCanvasNode,
  type GroupNodeType,
  isExternalNode,
  isGroupNode,
  isPointNode,
} from "../type";
import { MEMBER_GAP } from "./autoLayout/constants";
import {
  descendantIdsOf,
  fitGroup,
  GROUP_FIT_PADDING_BOTTOM,
  GROUP_FIT_PADDING_TOP,
  GROUP_FIT_PADDING_X,
  groupIdsInnermostFirst,
  sizeOf,
  sortByNesting,
  withAbsolutePositions,
} from "./groups";

type Rect = { left: number; top: number; width: number; height: number };

function rectOf(node: GraphCanvasNode): Rect {
  const { width, height } = sizeOf(node);
  const { x, y } = node.position;
  return isPointNode(node)
    ? { left: x - width / 2, top: y - height / 2, width, height }
    : { left: x, top: y, width, height };
}

const rightOf = (rect: Rect) => rect.left + rect.width;
const bottomOf = (rect: Rect) => rect.top + rect.height;

function isTooClose(a: Rect, b: Rect): boolean {
  return (
    a.left < rightOf(b) + MEMBER_GAP &&
    b.left < rightOf(a) + MEMBER_GAP &&
    a.top < bottomOf(b) + MEMBER_GAP &&
    b.top < bottomOf(a) + MEMBER_GAP
  );
}

function firstVacancyInRow(start: Rect, obstacles: Rect[]): Rect {
  let rect = start;
  let blocker = obstacles.find((o) => isTooClose(rect, o));
  while (blocker) {
    rect = { ...rect, left: rightOf(blocker) + MEMBER_GAP };
    blocker = obstacles.find((o) => isTooClose(rect, o));
  }
  return rect;
}

function vacancyInGroup(
  nodes: GraphCanvasNode[],
  node: GraphCanvasNode,
  group: GroupNodeType,
): Rect {
  const members = nodes.filter((n) => n.parentId === group.id).map(rectOf);
  const rowTops = [
    GROUP_FIT_PADDING_TOP,
    ...members.map((m) => bottomOf(m) + MEMBER_GAP).sort((a, b) => a - b),
  ];
  const candidates = rowTops.map((top) =>
    firstVacancyInRow(
      { ...sizeOf(node), left: GROUP_FIT_PADDING_X, top },
      members,
    ),
  );
  const { width, height } = sizeOf(group);
  return (
    candidates.find(
      (c) =>
        rightOf(c) <= width - GROUP_FIT_PADDING_X &&
        bottomOf(c) <= height - GROUP_FIT_PADDING_BOTTOM,
    ) ?? candidates[0]
  );
}

function vacancyOutsideGroups(
  nodes: GraphCanvasNode[],
  node: GraphCanvasNode,
): Rect {
  const absolute = withAbsolutePositions(nodes);
  const current = rectOf(absolute.find((n) => n.id === node.id) ?? node);
  const topLevel = nodes.filter((n) => !n.parentId && n.id !== node.id);
  const outermost = topLevel.find((n) =>
    descendantIdsOf(nodes, n.id).has(node.id),
  );
  return firstVacancyInRow(
    {
      ...current,
      left: rightOf(outermost ? rectOf(outermost) : current) + MEMBER_GAP,
    },
    topLevel.map(rectOf),
  );
}

function shiftSiblings(
  nodes: GraphCanvasNode[],
  group: GraphCanvasNode,
  isBeyond: (rect: Rect) => boolean,
  delta: XYPosition,
): GraphCanvasNode[] {
  const beyond = nodes.filter(
    (n) =>
      n.id !== group.id && n.parentId === group.parentId && isBeyond(rectOf(n)),
  );
  if (!beyond.some((n) => isTooClose(rectOf(n), rectOf(group)))) return nodes;
  const shifting = new Set(beyond.map((n) => n.id));
  return nodes.map((n) =>
    shifting.has(n.id)
      ? {
          ...n,
          position: { x: n.position.x + delta.x, y: n.position.y + delta.y },
        }
      : n,
  );
}

function fitGroupWithRoom(
  nodes: GraphCanvasNode[],
  groupId: string,
): GraphCanvasNode[] {
  const before = nodes.find((n) => n.id === groupId);
  let next = fitGroup(nodes, groupId);
  const after = next.find((n) => n.id === groupId);
  if (!before || !after || before === after) return next;

  const oldRight = rightOf(rectOf(before));
  const oldBottom = bottomOf(rectOf(before));
  const dx = rightOf(rectOf(after)) - oldRight;
  const dy = bottomOf(rectOf(after)) - oldBottom;
  if (dx > 0)
    next = shiftSiblings(next, after, (r) => r.left >= oldRight, {
      x: dx,
      y: 0,
    });
  if (dy > 0)
    next = shiftSiblings(next, after, (r) => r.top >= oldBottom, {
      x: 0,
      y: dy,
    });
  return next;
}

export function selectableParentGroups(
  nodes: GraphCanvasNode[],
  id: string,
): GroupNodeType[] {
  const node = nodes.find((n) => n.id === id);
  if (!node || isExternalNode(node)) return [];
  const descendants = descendantIdsOf(nodes, id);
  return nodes
    .filter(isGroupNode)
    .filter((g) => g.id !== id && !descendants.has(g.id));
}

export function moveToGroup(
  nodes: GraphCanvasNode[],
  id: string,
  parentId: string | undefined,
): GraphCanvasNode[] {
  const node = nodes.find((n) => n.id === id);
  if (!node || isExternalNode(node) || node.parentId === parentId) return nodes;
  const target = selectableParentGroups(nodes, id).find(
    (g) => g.id === parentId,
  );
  if (parentId !== undefined && !target) return nodes;

  const { left, top, width, height } = target
    ? vacancyInGroup(nodes, node, target)
    : vacancyOutsideGroups(nodes, node);
  const position = isPointNode(node)
    ? { x: left + width / 2, y: top + height / 2 }
    : { x: left, y: top };

  let next = sortByNesting(
    nodes.map((n) => (n.id === id ? { ...n, parentId, position } : n)),
  );
  for (const groupId of groupIdsInnermostFirst(next))
    next = fitGroupWithRoom(next, groupId);
  return next;
}
