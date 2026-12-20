import { describe, expect, it } from "vitest";
import { moveRow, setShown, toRows, toSaved } from "./eventPageComponents";

describe("event page component rows", () => {
  it("lists the saved components first and the rest hidden in default order", () => {
    expect(toRows(["crowd", "queues"])).toEqual([
      { component: "crowd", shown: true },
      { component: "queues", shown: true },
      { component: "guideMap", shown: false },
      { component: "staffMessages", shown: false },
    ]);
  });

  it("round-trips the saved order", () => {
    expect(toSaved(toRows(["staffMessages", "guideMap"]))).toEqual([
      "staffMessages",
      "guideMap",
    ]);
  });

  it("swaps a row with its neighbour and ignores moves past either end", () => {
    const rows = toRows(["guideMap", "queues", "crowd"]);
    expect(toSaved(moveRow(rows, 2, -1))).toEqual([
      "guideMap",
      "crowd",
      "queues",
    ]);
    expect(moveRow(rows, 0, -1)).toEqual(rows);
    expect(moveRow(rows, 3, 1)).toEqual(rows);
  });

  it("keeps a hidden row in place so showing it again restores its position", () => {
    const rows = toRows(["guideMap", "queues", "crowd"]);
    const hidden = setShown(rows, 1, false);
    expect(toSaved(hidden)).toEqual(["guideMap", "crowd"]);
    expect(toSaved(setShown(hidden, 1, true))).toEqual([
      "guideMap",
      "queues",
      "crowd",
    ]);
  });
});
