import type { RouteControl } from "@/features/flowState/type";
import type { MockRouterOverrides } from "../router";

const control = (
  routeId: string,
  over: Partial<RouteControl> = {},
): RouteControl => ({
  routeId,
  authoredDirection: "bothWays",
  directionChangeable: true,
  currentDirection: "bothWays",
  capacity: null,
  closure: null,
  ...over,
});

const demo = (): Partial<MockRouterOverrides> => ({
  latestFlowCycle: {
    verdict: "optimized",
    judgedAt: "2027-01-15T08:00:00.000Z",
    triggerEvidences: [
      {
        source: "highStagnation",
        occurredAt: "2027-01-15T07:58:00.000Z",
        target: { kind: "route", id: "ph_e2" },
        metricValue: 1.8,
        thresholdValue: 1.2,
        durationMin: 4,
        queued: false,
      },
    ],
    fallbacks: [],
    reproductionError: 0.12,
    proposals: null,
  },
  lastOptimizedFlowCycle: {
    verdict: "optimized",
    judgedAt: "2027-01-15T08:00:00.000Z",
    triggerEvidences: [],
    fallbacks: [],
    reproductionError: 0.12,
    proposals: {
      direction: [
        {
          routeId: "ph_e2",
          proposedDirection: "fromTo",
          change: "convertOneWay",
          confidence: 0.82,
        },
      ],
      restriction: [
        {
          routeId: "ph_e7",
          action: "close",
          limitValue: null,
          limitRatio: null,
          reason: "puncture",
          confidence: 0.7,
        },
        {
          routeId: "ph_e10",
          action: "limit",
          limitValue: 30,
          limitRatio: 0.6,
          reason: "residualStagnation",
          confidence: 0.6,
        },
      ],
      detour: [
        {
          originRouteId: "ph_e9",
          routeIds: ["ph_e8", "ph_e10"],
          confidence: 0.65,
        },
      ],
    },
  },
  routeControls: [
    control("ph_e1", {
      authoredDirection: "oneWay",
      currentDirection: "fromTo",
    }),
    control("ph_e2", { capacity: { value: 42, source: "history" } }),
    control("ph_e3", { currentDirection: "toFrom" }),
    control("ph_e4", {
      authoredDirection: "oneWay",
      currentDirection: "fromTo",
    }),
    control("ph_e5", {
      authoredDirection: "oneWay",
      currentDirection: "fromTo",
    }),
    control("ph_e6", {
      closure: { operatedBy: "staff", operatedAt: "2027-01-15T07:40:00.000Z" },
    }),
    control("ph_e7"),
    control("ph_e8", {
      directionChangeable: false,
      capacity: { value: 12, source: "queuedThroughput" },
    }),
    control("ph_e9", { directionChangeable: false }),
    control("ph_e10"),
    control("ph_e11"),
    control("ph_e12"),
  ],
  dangerFlags: [
    {
      target: { kind: "route", id: "ph_e9" },
      operatedBy: "staff",
      operatedAt: "2027-01-15T07:55:00.000Z",
    },
    {
      target: { kind: "point", id: "ph_junction" },
      operatedBy: "staff",
      operatedAt: "2027-01-15T07:50:00.000Z",
    },
  ],
  guestCrowd: {
    takenAt: "2027-01-15T08:00:00.000Z",
    crowd: [
      { id: "routeId:ph_e1", name: "入口", level: "mid", danger: false },
      { id: "routeId:ph_e2", name: "ブースA", level: "high", danger: false },
      { id: "routeId:ph_e3", name: "壁展示", level: "low", danger: false },
      {
        id: "routeId:ph_e7",
        name: "エレベーター前",
        level: "high",
        danger: false,
      },
      { id: "routeId:ph_e8", name: "階段", level: "low", danger: false },
      { id: "routeId:ph_e10", name: "2F ホール", level: "mid", danger: false },
      { id: "pointId:ph_entrance", name: "入口", level: "mid", danger: false },
      { id: "pointId:ph_booth", name: "ブースA", level: "high", danger: false },
      {
        id: "pointId:ph_hall2f",
        name: "2F ホール",
        level: "low",
        danger: false,
      },
    ],
  },
});

const fixtures: Record<string, () => Partial<MockRouterOverrides>> = { demo };

export function flowConsoleFixture(
  name: string,
): Partial<MockRouterOverrides> | undefined {
  return fixtures[name]?.();
}
