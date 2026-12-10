import { describe, expect, it } from "vitest";
import { isQueuedEvidence } from "./flowCycle";
import type { FlowCycle, FlowTriggerEvidence } from "./type";

const judgedAt = "2027-01-15T08:01:00.000Z";

function evidence(
  overrides: Partial<FlowTriggerEvidence>,
): FlowTriggerEvidence {
  return {
    source: "surge",
    occurredAt: judgedAt,
    target: { kind: "route", id: "hall" },
    metricValue: null,
    thresholdValue: null,
    durationMin: null,
    ...overrides,
  };
}

function cycle(verdict: FlowCycle["verdict"]): FlowCycle {
  return { verdict, judgedAt, triggerEvidences: [], fallbacks: [] };
}

describe("isQueuedEvidence", () => {
  it("reads a trigger without an observed value as queued while no proposal was made", () => {
    expect(isQueuedEvidence(evidence({}), cycle("skippedCooldown"))).toBe(true);
    expect(
      isQueuedEvidence(evidence({ source: "danger" }), cycle("queued")),
    ).toBe(true);
  });

  it("reads a trigger with an observed value as fired", () => {
    expect(
      isQueuedEvidence(evidence({ metricValue: 12 }), cycle("optimized")),
    ).toBe(false);
  });

  it("tells a danger flag that fired in an optimized cycle from one that was queued before it", () => {
    const optimized = cycle("optimized");
    expect(isQueuedEvidence(evidence({ source: "danger" }), optimized)).toBe(
      false,
    );
    expect(
      isQueuedEvidence(
        evidence({ source: "danger", occurredAt: "2027-01-15T07:55:00.000Z" }),
        optimized,
      ),
    ).toBe(true);
  });

  it("never reads queue-level evidences as queued triggers", () => {
    expect(
      isQueuedEvidence(
        evidence({ source: "queueExpired", target: null }),
        cycle("skippedNoTrigger"),
      ),
    ).toBe(false);
  });
});
