import { setupWorker } from "msw/browser";
import type { GuestPageComponent } from "@/features/guest/pageComponents";
import type { SavedGuideMap } from "@/server/router";
import { createOrpcHandlers } from "./handlers";
import {
  readEventPageComponents,
  readMockEvents,
  readMockOverrides,
  readObservationPointLinks,
  readSavedGuideMap,
  writeEventPageComponents,
  writeObservationPointLinks,
  writeSavedGuideMap,
} from "./overrides";
import type { MockObservationPointLinks } from "./router";

// 案内マップエディタで保存した地図は localStorage に残し、開き直しても・ゲスト画面でも同じ地図を返す
const storedOverrides = () => {
  const overrides = readMockOverrides(sessionStorage, window.location.search);
  return {
    savedGuideMap: readSavedGuideMap(localStorage),
    eventPageComponentsByEvent: readEventPageComponents(localStorage),
    observationPointLinksByEvent: readObservationPointLinks(localStorage),
    // ?mockEvent=kcg-test で足した見本のイベント（「ルート図」が KCG本館のグラフ）
    ...readMockEvents(localStorage, window.location.search),
    ...overrides,
    onGuideMapSaved: (saved: SavedGuideMap) =>
      writeSavedGuideMap(localStorage, saved),
    onEventPageComponentsSaved: (
      byEvent: Record<string, GuestPageComponent[]>,
    ) => writeEventPageComponents(localStorage, byEvent),
    onObservationPointLinksSaved: (byEvent: MockObservationPointLinks) =>
      writeObservationPointLinks(localStorage, byEvent),
  };
};

/**
 * next dev でモック API を有効化するための Service Worker
 * instrumentation-client（NEXT_PUBLIC_API_MOCKING=enabled のとき）から startWorker で起動
 */
export const worker = setupWorker(...createOrpcHandlers(storedOverrides()));

window.addEventListener("msw:overrides", () => {
  worker.use(...createOrpcHandlers(storedOverrides()));
});

let startPromise: Promise<unknown> | undefined;

export function startWorker(): Promise<unknown> {
  startPromise ??= worker.start({ onUnhandledFrame: "bypass" });
  return startPromise;
}
