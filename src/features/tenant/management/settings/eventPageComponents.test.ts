import { describe, expect, it } from "vitest";
import {
  addCard,
  missingCards,
  moveCards,
  removeCard,
  setStaffMessages,
  toLayout,
  toSaved,
} from "./eventPageComponents";

describe("guest page layout", () => {
  it("keeps the saved card order and saves staff messages after the cards", () => {
    const layout = toLayout(["staffMessages", "crowd", "guideMap"]);
    expect(layout).toEqual({
      cards: ["crowd", "guideMap"],
      staffMessages: true,
    });
    expect(toSaved(layout)).toEqual(["crowd", "guideMap", "staffMessages"]);
    expect(toSaved(setStaffMessages(layout, false))).toEqual([
      "crowd",
      "guideMap",
    ]);
  });

  it("moves dragged cards before or after the drop target", () => {
    const layout = toLayout(["guideMap", "queues", "crowd"]);
    expect(moveCards(layout, ["crowd"], "guideMap", "before").cards).toEqual([
      "crowd",
      "guideMap",
      "queues",
    ]);
    expect(moveCards(layout, ["guideMap"], "crowd", "after").cards).toEqual([
      "queues",
      "crowd",
      "guideMap",
    ]);
    expect(
      moveCards(layout, ["guideMap", "crowd"], "queues", "after").cards,
    ).toEqual(["queues", "guideMap", "crowd"]);
    expect(moveCards(layout, ["queues"], "queues", "before")).toBe(layout);
  });

  it("appends an added card and offers only the cards not on the page", () => {
    const layout = removeCard(
      toLayout(["guideMap", "queues", "crowd"]),
      "queues",
    );
    expect(layout.cards).toEqual(["guideMap", "crowd"]);
    expect(missingCards(layout)).toEqual(["queues"]);
    const added = addCard(layout, "queues");
    expect(added.cards).toEqual(["guideMap", "crowd", "queues"]);
    expect(missingCards(added)).toEqual([]);
    expect(addCard(added, "queues")).toBe(added);
  });
});
