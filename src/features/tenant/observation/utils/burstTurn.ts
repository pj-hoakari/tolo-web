import type { DeviceBurstReceived } from "./videoSource";

export type BurstTurn = {
  readonly requested: number;
  readonly sent: number | null;
  readonly people: readonly number[];
  readonly waitMs: number;
  readonly roundMs: number | null;
  readonly finishedAt: number;
} & (
  | { readonly outcome: "empty" }
  | {
      readonly outcome: "complete" | "partial";
      readonly meanPeople: number;
      readonly captureIntervalMs: {
        readonly min: number;
        readonly max: number;
      } | null;
      readonly inferenceMs: number;
    }
);

export function buildBurstTurn({
  burst,
  people,
  inferenceMs,
  finishedAt,
  previousFinishedAt,
}: {
  burst: DeviceBurstReceived;
  people: readonly number[];
  inferenceMs: number;
  finishedAt: number;
  previousFinishedAt: number | null;
}): BurstTurn {
  const common = {
    requested: burst.requested,
    sent: burst.sent,
    people,
    waitMs: burst.waitMs,
    roundMs:
      previousFinishedAt === null ? null : finishedAt - previousFinishedAt,
    finishedAt,
  };
  if (burst.frames.length === 0) {
    return { ...common, outcome: "empty" };
  }
  const intervals = burst.frames
    .slice(1)
    .map(
      (frame, index) =>
        (frame.capturedAt - burst.frames[index].capturedAt) >>> 0,
    );
  return {
    ...common,
    outcome: burst.frames.length >= burst.requested ? "complete" : "partial",
    meanPeople: people.reduce((sum, count) => sum + count, 0) / people.length,
    captureIntervalMs:
      intervals.length === 0
        ? null
        : { min: Math.min(...intervals), max: Math.max(...intervals) },
    inferenceMs,
  };
}
