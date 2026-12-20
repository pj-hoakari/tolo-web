import type { DeviceBurstReceived } from "./videoSource";

export type BurstTurn = {
  readonly requested: number;
  readonly people: readonly number[];
  readonly roundMs: number | null;
  readonly finishedAt: number;
} & (
  | { readonly outcome: "empty" }
  | {
      readonly outcome: "complete" | "partial";
      readonly meanPeople: number;
    }
);

export function buildBurstTurn({
  burst,
  people,
  finishedAt,
  previousFinishedAt,
}: {
  burst: DeviceBurstReceived;
  people: readonly number[];
  finishedAt: number;
  previousFinishedAt: number | null;
}): BurstTurn {
  const common = {
    requested: burst.requested,
    people,
    roundMs:
      previousFinishedAt === null ? null : finishedAt - previousFinishedAt,
    finishedAt,
  };
  if (burst.frames.length === 0) {
    return { ...common, outcome: "empty" };
  }
  return {
    ...common,
    outcome: burst.frames.length >= burst.requested ? "complete" : "partial",
    meanPeople: people.reduce((sum, count) => sum + count, 0) / people.length,
  };
}
