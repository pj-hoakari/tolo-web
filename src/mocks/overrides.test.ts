import { call } from "@orpc/server";
import { describe, expect, it } from "vitest";
import { PLACEHOLDER_GRAPH } from "@/features/graph/placeholderGraph";
import { KCG_TEST_EVENT } from "./fixtures/events";
import { flowConsoleFixture } from "./fixtures/flowConsole";
import { layoutFixture } from "./fixtures/graphLayout";
import { sampleGuideMapGraph } from "./fixtures/guest";
import {
  MOCK_EVENTS_KEY,
  readEventPageComponents,
  readMockEvents,
  readMockOverrides,
  readObservationPointLinks,
  readSavedGuideMap,
  SAVED_GUIDE_MAP_KEY,
  writeEventPageComponents,
  writeObservationPointLinks,
  writeSavedGuideMap,
} from "./overrides";
import { createMockRouter, DEFAULT_MOCK_EVENTS } from "./router";

const storage = (values: Record<string, string> = {}) => ({
  getItem: (key: string) => values[key] ?? null,
});
const name = "issue249-group-movement";
describe("readMockOverrides", () => {
  it("既定では差し替えず、既存のエラー設定も保持する", () => {
    expect(readMockOverrides(storage(), "")).toBeUndefined();
    expect(
      readMockOverrides(
        storage({ "msw:overrides": '{"getGraphError":true}' }),
        "",
      ),
    ).toEqual({ getGraphError: true });
  });
  it("手動再現用URLのグラフをモック設定へ変換する", () => {
    expect(readMockOverrides(storage(), `?layoutFixture=${name}`)).toEqual({
      graph: layoutFixture(name),
    });
  });
  it("案内マップのグラフを名前で指定すると KCG本館のグラフに差し替える", () => {
    expect(readMockOverrides(storage(), "?layoutFixture=guide-map")).toEqual({
      graph: sampleGuideMapGraph,
    });
  });
  it("既存のグラフ差し替えをURLより優先し、他の設定も保持する", () => {
    const overrides = { graph: { nodes: [], edges: [] }, getGraphError: true };
    expect(
      readMockOverrides(
        storage({ "msw:overrides": JSON.stringify(overrides) }),
        `?layoutFixture=${name}`,
      ),
    ).toEqual(overrides);
  });
  it("セッションのフィクスチャ名を読み、エラー設定は消さない", () => {
    expect(
      readMockOverrides(
        storage({
          "tolo-layout-fixture": name,
          "msw:overrides": '{"getGraphError":true}',
        }),
        "",
      ),
    ).toEqual({ graph: layoutFixture(name), getGraphError: true });
  });
  it("流れのコンソールの見本を名前で読み、セッションの設定を優先する", () => {
    const demo = flowConsoleFixture("demo");
    expect(readMockOverrides(storage(), "?flowFixture=demo")).toEqual(demo);
    expect(
      readMockOverrides(
        storage({ "msw:overrides": '{"dangerFlags":[]}' }),
        "?flowFixture=demo",
      ),
    ).toEqual({ ...demo, dangerFlags: [] });
    expect(
      readMockOverrides(storage(), "?flowFixture=unknown"),
    ).toBeUndefined();
  });
  it("流れのコンソールの見本は既定のグラフにある通路とポイントだけを指す", () => {
    const ids = new Set([
      ...PLACEHOLDER_GRAPH.nodes.map((n) => n.id),
      ...PLACEHOLDER_GRAPH.edges.map((e) => e.id),
    ]);
    const demo = flowConsoleFixture("demo");
    const referenced = [
      ...(demo?.routeControls ?? []).map((r) => r.routeId),
      ...(demo?.dangerFlags ?? []).map((f) => f.target.id),
      ...(demo?.guestCrowd?.crowd ?? []).map((c) => c.id.split(":")[1]),
    ];
    expect(referenced.filter((id) => !ids.has(id))).toEqual([]);
  });
  it("未知の名前・不正なJSON・ストレージ利用不可なら既定のモックへ戻る", () => {
    expect(
      readMockOverrides(storage(), "?layoutFixture=unknown"),
    ).toBeUndefined();
    expect(
      readMockOverrides(storage({ "msw:overrides": "{" }), ""),
    ).toBeUndefined();
    expect(
      readMockOverrides(
        {
          getItem: () => {
            throw new Error("denied");
          },
        },
        "",
      ),
    ).toBeUndefined();
  });
});

describe("イベントのゲストページの構成", () => {
  it("保存した構成をイベントのページだけに返し、書き残して読み戻せる", async () => {
    const values: Record<string, string> = {};
    const router = createMockRouter({
      guestComponents: ["queues"],
      onEventPageComponentsSaved: (byEvent) =>
        writeEventPageComponents(
          {
            setItem: (key, value) => {
              values[key] = value;
            },
          },
          byEvent,
        ),
    });
    const open = (qrLocationId: string) =>
      call(router.guest.openGuestPage, {
        eventId: "e1",
        qrLocationId,
        sessionId: "",
      });

    await call(router.guest.updateEventPageComponents, {
      eventId: "e1",
      components: ["crowd", "guideMap"],
    });

    expect(await open("")).toEqual({ components: ["crowd", "guideMap"] });
    expect(await open("gate-east")).toEqual({ components: ["queues"] });
    expect(readEventPageComponents(storage(values))).toEqual({
      e1: ["crowd", "guideMap"],
    });
  });
});

describe("readSavedGuideMap / writeSavedGuideMap", () => {
  const saved = {
    layout: {
      version: 1 as const,
      groups: [{ groupId: "g1" }],
      objects: [],
      north: 0,
      scale: 0,
    },
    groupLabels: { g1: { ja: "1階" } },
  };

  it("保存した地図を書いて読み戻す", () => {
    const values: Record<string, string> = {};
    writeSavedGuideMap(
      {
        setItem: (key, value) => {
          values[key] = value;
        },
      },
      saved,
    );
    expect(readSavedGuideMap(storage(values))).toEqual(saved);
  });

  it("保存が無い・壊れているときは使わない（見本のまま）", () => {
    expect(readSavedGuideMap(storage())).toBeUndefined();
    expect(
      readSavedGuideMap(storage({ [SAVED_GUIDE_MAP_KEY]: "{" })),
    ).toBeUndefined();
  });
});

describe("readMockEvents（見本のイベントを足す）", () => {
  const memory = (values: Record<string, string> = {}) => ({
    values,
    getItem: (key: string) => values[key] ?? null,
    setItem: (key: string, value: string) => {
      values[key] = value;
    },
  });

  it("既定では何も足さない", () => {
    expect(readMockEvents(memory(), "")).toBeUndefined();
  });

  it("?mockEvent=kcg-test で KCGテストのイベントを足し、ルート図を KCG本館のグラフにする。開き直しても残る", () => {
    const storage = memory();
    const added = readMockEvents(storage, "?mockEvent=kcg-test");
    expect(added?.events?.map((e) => e.name)).toEqual([
      ...DEFAULT_MOCK_EVENTS.map((e) => e.name),
      KCG_TEST_EVENT.name,
    ]);
    expect(added?.graphsByEvent).toEqual({
      [KCG_TEST_EVENT.eventId]: sampleGuideMapGraph,
    });
    expect(
      added?.observationSettingsByEvent?.[KCG_TEST_EVENT.eventId]?.eventType,
    ).toBe("shortTerm");
    expect(storage.values[MOCK_EVENTS_KEY]).toBe('["kcg-test"]');
    // URL に付けずに開き直しても、覚えておいたイベントが出る
    expect(readMockEvents(storage, "")).toEqual(added);
  });

  it("知らない名前は足さない", () => {
    const storage = memory();
    expect(readMockEvents(storage, "?mockEvent=unknown")).toBeUndefined();
    expect(storage.values[MOCK_EVENTS_KEY]).toBeUndefined();
  });

  it("足したイベントの「ルート図」だけが KCG本館のグラフになる", async () => {
    const router = createMockRouter(
      readMockEvents(memory(), "?mockEvent=kcg-test"),
    );
    await expect(
      call(router.graph.getGraph, { eventId: KCG_TEST_EVENT.eventId }),
    ).resolves.toEqual(sampleGuideMapGraph);
    await expect(
      call(router.graph.getGraph, { eventId: "0000000000000001" }),
    ).resolves.toEqual(PLACEHOLDER_GRAPH);
    await expect(
      call(router.observation.getSettings, {
        eventId: KCG_TEST_EVENT.eventId,
      }),
    ).resolves.toMatchObject({ eventType: "shortTerm" });
    await expect(
      call(router.observation.getSettings, { eventId: "0000000000000001" }),
    ).resolves.toMatchObject({ eventType: null });
  });
});

describe("観測点の紐づけの保存", () => {
  it("保存した紐づけを読み戻すと、作り直したモックでもグラフに残る", async () => {
    const values: Record<string, string> = {};
    const input = { eventId: "test" };
    const router = createMockRouter({
      onObservationPointLinksSaved: (byEvent) =>
        writeObservationPointLinks(
          {
            setItem: (key, value) => {
              values[key] = value;
            },
          },
          byEvent,
        ),
    });
    await call(router.graph.saveObservationPointLinks, {
      ...input,
      links: [
        {
          observationPointId: "cam-1",
          element: { kind: "node", id: "ph_booth" },
        },
      ],
    });

    const reopened = createMockRouter({
      observationPointLinksByEvent: readObservationPointLinks(storage(values)),
    });
    const graph = await call(reopened.graph.getGraph, input);

    expect(graph.nodes.find((n) => n.id === "ph_booth")?.data).toMatchObject({
      observationPointIds: ["cam-1"],
    });
  });
});
