import type { TenantEvent } from "@/features/tenant/management/events/type";
import type { GraphData } from "@/features/tenant/management/graph/type";
import type { ObservationSettings } from "@/features/tenant/management/settings/type";
import type { MockRouterOverrides } from "../router";
import { sampleGuideMapGraph } from "./guest";

/**
 * 開発サーバーのモックに足せるイベントの見本。
 * kcg-test：「イベント設定・ルート図」が KCG本館のグラフ（案内マップの見本が結び付いているもの）のイベント。
 * ルート図を先に作ってから案内マップを作る流れを、見本の地図で試せる
 */
export const KCG_TEST_EVENT: TenantEvent = {
  eventId: "0000000000c90001",
  name: "KCG本館",
  status: "open",
};

export type MockEventFixture = {
  event: TenantEvent;
  graph: GraphData;
  settings: ObservationSettings;
  flow: Pick<
    MockRouterOverrides,
    | "flowElementStates"
    | "latestFlowCycle"
    | "lastOptimizedFlowCycle"
    | "routeControls"
  >;
};

const kcgStairs = "e_5eca12b9";
const kcgOtherStairs = "e_d83b7f18";
const kcgElevator = "e_8b773b4d";

const kcgFlowCycle = {
  verdict: "optimized",
  judgedAt: "2027-01-15T10:30:00.000Z",
  triggerEvidences: [
    {
      source: "surge",
      occurredAt: "2027-01-15T10:28:00.000Z",
      target: { kind: "route", id: kcgStairs },
      metricValue: 1.8,
      thresholdValue: 1.2,
      durationMin: 6,
      queued: false,
    },
  ],
  fallbacks: [],
  reproductionError: 0.12,
  proposals: {
    direction: [
      {
        routeId: kcgStairs,
        proposedDirection: "fromTo",
        change: "convertOneWay",
        confidence: 0.82,
      },
      {
        routeId: kcgOtherStairs,
        proposedDirection: "toFrom",
        change: "convertOneWay",
        confidence: 0.74,
      },
    ],
    restriction: [
      {
        routeId: kcgElevator,
        action: "limit",
        limitValue: 8,
        limitRatio: null,
        reason: "overload",
        confidence: 0.66,
      },
    ],
    detour: [
      {
        originRouteId: kcgStairs,
        routeIds: [kcgOtherStairs],
        confidence: 0.7,
      },
    ],
  },
} satisfies MockRouterOverrides["latestFlowCycle"];

const kcgRouteControl = (routeId: string) => ({
  routeId,
  authoredDirection: "bothWays" as const,
  directionChangeable: true,
  currentDirection: "bothWays" as const,
  capacity: { value: 120, source: "history" as const },
  closure: null,
});

export function mockEventFixture(name: string): MockEventFixture | undefined {
  if (name === "kcg-test")
    return {
      event: structuredClone(KCG_TEST_EVENT),
      graph: structuredClone(sampleGuideMapGraph),
      settings: {
        historyWindowDays: 30,
        eventType: "shortTerm",
        restrictionProposalsEnabled: true,
      },
      flow: {
        flowElementStates: [kcgStairs, kcgOtherStairs, kcgElevator].map(
          (id) => ({
            target: { kind: "route", id },
            observation: "ok",
            history: "established",
            linePoints: 2,
            skipped: [],
          }),
        ),
        latestFlowCycle: structuredClone(kcgFlowCycle),
        lastOptimizedFlowCycle: structuredClone(kcgFlowCycle),
        routeControls: [kcgStairs, kcgOtherStairs, kcgElevator].map(
          kcgRouteControl,
        ),
      },
    };
  return undefined;
}
