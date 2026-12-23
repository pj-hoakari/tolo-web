import type { GuestPageComponent } from "@/features/guest/pageComponents";
import type { SavedGuideMap } from "@/server/router";
import { mockEventFixture } from "./fixtures/events";
import { flowConsoleFixture } from "./fixtures/flowConsole";
import { LAYOUT_FIXTURE_KEY, layoutFixture } from "./fixtures/graphLayout";
import {
  DEFAULT_MOCK_EVENTS,
  type MockObservationPointLinks,
  type MockRouterOverrides,
} from "./router";

/**
 * 開発サーバーのモックで、案内マップエディタが保存した地図を残す場所。
 * ページを開き直しても、別のタブのゲスト画面でも同じ地図を出すため、localStorage に置く（消すと KCG本館の見本に戻る）
 */
export const SAVED_GUIDE_MAP_KEY = "msw:saved-guide-map";

export function readSavedGuideMap(
  storage: Pick<Storage, "getItem">,
): SavedGuideMap | undefined {
  try {
    const stored = storage.getItem(SAVED_GUIDE_MAP_KEY);
    return stored ? (JSON.parse(stored) as SavedGuideMap) : undefined;
  } catch {
    return undefined;
  }
}

export function writeSavedGuideMap(
  storage: Pick<Storage, "setItem">,
  saved: SavedGuideMap,
) {
  try {
    storage.setItem(SAVED_GUIDE_MAP_KEY, JSON.stringify(saved));
  } catch {
    // 残せなくても、開いている間は保存した地図を返す
  }
}

export const EVENT_PAGE_COMPONENTS_KEY = "msw:event-page-components";

export function readEventPageComponents(
  storage: Pick<Storage, "getItem">,
): Record<string, GuestPageComponent[]> | undefined {
  try {
    const stored = storage.getItem(EVENT_PAGE_COMPONENTS_KEY);
    return stored ? JSON.parse(stored) : undefined;
  } catch {
    return undefined;
  }
}

export function writeEventPageComponents(
  storage: Pick<Storage, "setItem">,
  byEvent: Record<string, GuestPageComponent[]>,
) {
  try {
    storage.setItem(EVENT_PAGE_COMPONENTS_KEY, JSON.stringify(byEvent));
  } catch {}
}

export const OBSERVATION_POINT_LINKS_KEY = "msw:observation-point-links";

export function readObservationPointLinks(
  storage: Pick<Storage, "getItem">,
): MockObservationPointLinks | undefined {
  try {
    const stored = storage.getItem(OBSERVATION_POINT_LINKS_KEY);
    return stored ? JSON.parse(stored) : undefined;
  } catch {
    return undefined;
  }
}

export function writeObservationPointLinks(
  storage: Pick<Storage, "setItem">,
  byEvent: MockObservationPointLinks,
) {
  try {
    storage.setItem(OBSERVATION_POINT_LINKS_KEY, JSON.stringify(byEvent));
  } catch {}
}

/** モック専用。既存の差し替え設定を優先し、手動再現用URLも同じRPC経由で扱う。 */
export function readMockOverrides(
  storage: Pick<Storage, "getItem">,
  search: string,
): MockRouterOverrides | undefined {
  try {
    const stored = storage.getItem("msw:overrides");
    const flowName = new URLSearchParams(search).get("flowFixture");
    const flow = flowName ? flowConsoleFixture(flowName) : undefined;
    const overrides: MockRouterOverrides | undefined =
      stored || flow
        ? { ...flow, ...(stored ? JSON.parse(stored) : undefined) }
        : undefined;
    if (overrides?.graph !== undefined) return overrides;
    const name =
      new URLSearchParams(search).get("layoutFixture") ??
      storage.getItem(LAYOUT_FIXTURE_KEY);
    const graph = name ? layoutFixture(name) : undefined;
    return graph ? { ...overrides, graph } : overrides;
  } catch {
    return undefined;
  }
}

/**
 * 開発サーバーのモックに足す見本のイベント（fixtures/events.ts）。URL に ?mockEvent=<名前> を付けて開くと足し、
 * このブラウザに覚えておく（ページを開き直しても、別のページでも出る）。消すときは localStorage の msw:mock-events を消す
 */
export const MOCK_EVENTS_KEY = "msw:mock-events";

export function readMockEvents(
  storage: Pick<Storage, "getItem" | "setItem">,
  search: string,
):
  | Pick<
      MockRouterOverrides,
      | "events"
      | "graphsByEvent"
      | "observationSettingsByEvent"
      | "flowElementStates"
      | "latestFlowCycle"
      | "lastOptimizedFlowCycle"
      | "routeControls"
    >
  | undefined {
  try {
    const stored: string[] = JSON.parse(
      storage.getItem(MOCK_EVENTS_KEY) ?? "[]",
    );
    const requested = new URLSearchParams(search).get("mockEvent");
    const names =
      requested && mockEventFixture(requested) && !stored.includes(requested)
        ? [...stored, requested]
        : stored;
    if (names !== stored)
      storage.setItem(MOCK_EVENTS_KEY, JSON.stringify(names));
    const fixtures = names.flatMap((n) => mockEventFixture(n) ?? []);
    if (fixtures.length === 0) return undefined;
    return {
      ...Object.assign({}, ...fixtures.map((f) => f.flow)),
      events: [
        ...structuredClone(DEFAULT_MOCK_EVENTS),
        ...fixtures.map((f) => f.event),
      ],
      graphsByEvent: Object.fromEntries(
        fixtures.map((f) => [f.event.eventId, f.graph]),
      ),
      observationSettingsByEvent: Object.fromEntries(
        fixtures.map((f) => [f.event.eventId, f.settings]),
      ),
    };
  } catch {
    return undefined;
  }
}
