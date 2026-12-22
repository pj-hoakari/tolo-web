import { describe, expect, it } from "vitest";
import { type AreaObject, type Pt, pointInPolygon } from "./guideMapLayout";
import { computeRoute } from "./guideMapRoute";

const uShapedBuilding = (closed: boolean): AreaObject => ({
  id: "building",
  kind: "area",
  groupId: "1F",
  color: "building",
  closed,
  points: [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 400 },
    { x: 400, y: 400 },
    { x: 400, y: 0 },
    { x: 600, y: 0 },
    { x: 600, y: 600 },
    { x: 0, y: 600 },
  ],
});

function leavesArea(route: Pt[], area: AreaObject) {
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    for (let t = 0; t <= 1; t += 0.05) {
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (!pointInPolygon(p, area.points)) return true;
    }
  }
  return false;
}

describe("computeRoute", () => {
  it.each([false, true])(
    "出発と目的地が同じ建物の中なら、建物の外に出ない（closed: %s）",
    (closed) => {
      const building = uShapedBuilding(closed);
      const route = computeRoute(
        [building],
        { x: 100, y: 50 },
        { x: 500, y: 50 },
        800,
        800,
      );
      expect(route).not.toBeNull();
      expect(leavesArea(route ?? [], building)).toBe(false);
    },
  );
});
