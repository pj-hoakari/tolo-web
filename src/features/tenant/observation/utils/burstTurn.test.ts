import { describe, expect, it } from "vitest";
import { buildBurstTurn } from "./burstTurn";
import type { DeviceBurstReceived } from "./videoSource";

const bytes = new Uint8Array();

function burst(
  capturedAt: number[],
  overrides: Partial<DeviceBurstReceived> = {},
): DeviceBurstReceived {
  return {
    kind: "completed",
    frames: capturedAt.map((at, index) => ({
      id: index + 1,
      bytes,
      capturedAt: at,
    })),
    requested: 5,
    sent: capturedAt.length,
    waitMs: 1_150,
    ...overrides,
  };
}

describe("buildBurstTurn", () => {
  it("summarizes a burst that brought every requested frame", () => {
    expect(
      buildBurstTurn({
        burst: burst([1_000, 1_172, 1_402, 1_574, 1_804]),
        people: [2, 3, 3, 2, 4],
        inferenceMs: 420,
        finishedAt: 50_000,
        previousFinishedAt: 44_000,
      }),
    ).toEqual({
      outcome: "complete",
      requested: 5,
      sent: 5,
      people: [2, 3, 3, 2, 4],
      meanPeople: 2.8,
      captureIntervalMs: { min: 172, max: 230 },
      waitMs: 1_150,
      inferenceMs: 420,
      roundMs: 6_000,
      finishedAt: 50_000,
    });
  });

  it("marks a burst with missing frames as partial and averages what arrived", () => {
    const turn = buildBurstTurn({
      burst: burst([1_000, 1_230, 1_402], { kind: "timedOut", sent: 5 }),
      people: [1, 2, 4],
      inferenceMs: 250,
      finishedAt: 50_000,
      previousFinishedAt: null,
    });
    expect(turn).toMatchObject({
      outcome: "partial",
      sent: 5,
      people: [1, 2, 4],
      meanPeople: 7 / 3,
      captureIntervalMs: { min: 172, max: 230 },
    });
  });

  it("marks a timed-out burst without frames as empty", () => {
    expect(
      buildBurstTurn({
        burst: burst([], { kind: "timedOut", sent: null, waitMs: 5_000 }),
        people: [],
        inferenceMs: 0,
        finishedAt: 50_000,
        previousFinishedAt: 40_000,
      }),
    ).toEqual({
      outcome: "empty",
      requested: 5,
      sent: null,
      people: [],
      waitMs: 5_000,
      roundMs: 10_000,
      finishedAt: 50_000,
    });
  });

  it("measures capture intervals across the device clock wrapping around", () => {
    const turn = buildBurstTurn({
      burst: burst([0xffff_ff00, 0xffff_ffac, 0x0000_008e]),
      people: [0, 0, 0],
      inferenceMs: 100,
      finishedAt: 50_000,
      previousFinishedAt: null,
    });
    expect(turn).toMatchObject({
      outcome: "partial",
      captureIntervalMs: { min: 172, max: 226 },
    });
  });

  it("leaves the round time unknown on a camera's first turn", () => {
    const turn = buildBurstTurn({
      burst: burst([1_000]),
      people: [1],
      inferenceMs: 80,
      finishedAt: 50_000,
      previousFinishedAt: null,
    });
    expect(turn).toMatchObject({ roundMs: null, captureIntervalMs: null });
  });
});
