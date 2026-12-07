import type { TenantEvent } from "@/features/tenant/management/events/type";
import type { GraphData } from "@/features/tenant/management/graph/type";
import { sampleGuideMapGraph } from "./guest";

/**
 * 開発サーバーのモックに足せるイベントの見本。
 * kcg-test：「イベント設定・ルート図」が KCG本館のグラフ（案内マップの見本が結び付いているもの）のイベント。
 * ルート図を先に作ってから案内マップを作る流れを、見本の地図で試せる
 */
export const KCG_TEST_EVENT: TenantEvent = {
  eventId: "0000000000c90001",
  name: "KCGテストモック",
  status: "open",
};

export type MockEventFixture = { event: TenantEvent; graph: GraphData };

export function mockEventFixture(name: string): MockEventFixture | undefined {
  if (name === "kcg-test")
    return {
      event: structuredClone(KCG_TEST_EVENT),
      graph: structuredClone(sampleGuideMapGraph),
    };
  return undefined;
}
