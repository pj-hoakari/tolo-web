import { describe, expect, it } from "vitest";
import { buildBurstTurn } from "./burstTurn";
import type { DeviceBurstReceived } from "./videoSource";

const bytes = new Uint8Array();

function burst(
  frameCount: number,
  overrides: Partial<DeviceBurstReceived> = {},
): DeviceBurstReceived {
  return {
    kind: "completed",
    frames: Array.from({ length: frameCount }, (_, index) => ({
      id: index + 1,
      bytes,
      capturedAt: 1_000 + index * 200,
    })),
    requested: 5,
    ...overrides,
  };
}

describe("buildBurstTurn", () => {
  it("summarizes a burst that brought every requested frame", () => {
    expect(
      buildBurstTurn({
        burst: burst(5),
        people: [2, 3, 3, 2, 4],
        finishedAt: 50_000,
        previousFinishedAt: 44_000,
      }),
    ).toEqual({
      outcome: "complete",
      requested: 5,
      people: [2, 3, 3, 2, 4],
      meanPeople: 2.8,
      roundMs: 6_000,
      finishedAt: 50_000,
    });
  });

  it("marks a burst with missing frames as partial and averages what arrived", () => {
    const turn = buildBurstTurn({
      burst: burst(3, { kind: "timedOut" }),
      people: [1, 2, 4],
      finishedAt: 50_000,
      previousFinishedAt: null,
    });
    expect(turn).toMatchObject({
      outcome: "partial",
      people: [1, 2, 4],
      meanPeople: 7 / 3,
    });
  });

  it("marks a timed-out burst without frames as empty", () => {
    expect(
      buildBurstTurn({
        burst: burst(0, { kind: "timedOut" }),
        people: [],
        finishedAt: 50_000,
        previousFinishedAt: 40_000,
      }),
    ).toEqual({
      outcome: "empty",
      requested: 5,
      people: [],
      roundMs: 10_000,
      finishedAt: 50_000,
    });
  });

  it("leaves the round time unknown on a camera's first turn", () => {
    const turn = buildBurstTurn({
      burst: burst(1),
      people: [1],
      finishedAt: 50_000,
      previousFinishedAt: null,
    });
    expect(turn).toMatchObject({ roundMs: null });
  });
});
