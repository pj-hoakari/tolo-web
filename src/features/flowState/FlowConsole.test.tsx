// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { GraphData } from "@/features/tenant/management/graph/type";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { FlowConsole } from "./FlowConsole";
import type { FlowDiagnostics } from "./type";

const api = vi.hoisted(() => ({
  diagnostics: null as unknown as FlowDiagnostics,
  setRouteDirection: vi.fn(),
  setRouteRestriction: vi.fn(),
  toggleDangerFlag: vi.fn(),
}));

vi.mock("@/lib/orpc", () => ({
  orpc: {
    graph: { getPublishedGraph: () => Promise.resolve(graph) },
    guest: {
      getCrowd: () =>
        Promise.resolve({ takenAt: "2027-01-15T08:00:00.000Z", crowd: [] }),
    },
    observation: {
      getFlowDiagnostics: () => Promise.resolve(api.diagnostics),
      setRouteDirection: api.setRouteDirection,
      setRouteRestriction: api.setRouteRestriction,
      toggleDangerFlag: api.toggleDangerFlag,
    },
  },
}));

const point = (id: string, label: string): GraphData["nodes"][number] => ({
  id,
  type: "graph",
  position: { x: 0, y: 0 },
  data: { labels: { ja: label }, nodeType: "GOAL" },
});
const route = (id: string, label: string): GraphData["edges"][number] => ({
  id,
  source: "entrance",
  target: "hall",
  type: "graph",
  data: { direction: "both", label },
});
const graph: GraphData = {
  nodes: [point("entrance", "入口"), point("hall", "ホール")],
  edges: [
    route("main", "大通路"),
    route("side", "脇道"),
    route("stairs", "階段"),
  ],
};

const diagnostics = (over: Partial<FlowDiagnostics> = {}): FlowDiagnostics => ({
  flowElementStates: [],
  flowWarnings: [],
  latestCycle: null,
  lastOptimizedCycle: {
    verdict: "optimized",
    judgedAt: "2027-01-15T08:00:00.000Z",
    triggerEvidences: [],
    fallbacks: [],
    reproductionError: null,
    proposals: {
      direction: [
        {
          routeId: "main",
          proposedDirection: "toFrom",
          change: "convertOneWay",
          confidence: 0.8,
        },
        {
          routeId: "gone",
          proposedDirection: "fromTo",
          change: "convertOneWay",
          confidence: 0.9,
        },
      ],
      restriction: [],
      detour: [],
    },
  },
  routeControls: [
    {
      routeId: "main",
      authoredDirection: "bothWays",
      directionChangeable: true,
      currentDirection: "bothWays",
      capacity: { value: 42, source: "history" },
      closure: null,
    },
    {
      routeId: "side",
      authoredDirection: "bothWays",
      directionChangeable: true,
      currentDirection: "fromTo",
      capacity: null,
      closure: null,
    },
    {
      routeId: "stairs",
      authoredDirection: "bothWays",
      directionChangeable: false,
      currentDirection: "bothWays",
      capacity: null,
      closure: null,
    },
  ],
  dangerFlags: [
    {
      target: { kind: "route", id: "removed" },
      operatedBy: "staff-1",
      operatedAt: "2027-01-15T07:50:00.000Z",
    },
  ],
  ...over,
});

const proposalItem = (text: string) =>
  screen.findByText(
    (_, el) => el?.tagName === "LI" && !!el.textContent?.includes(text),
  );

const openRoutes = async () =>
  fireEvent.click(
    await screen.findByRole("button", { name: /すべての通路を表示/ }),
  );

const renderConsole = (canOperate: boolean) =>
  render(<FlowConsole tenantId="t" eventId="e" canOperate={canOperate} />, {
    wrapper: IntlTestProvider,
  });

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  api.diagnostics = diagnostics();
  api.setRouteDirection.mockReset().mockResolvedValue(undefined);
  api.setRouteRestriction.mockReset().mockResolvedValue(undefined);
  api.toggleDangerFlag.mockReset().mockResolvedValue(undefined);
});

const withRestrictions = (): FlowDiagnostics => {
  const base = diagnostics();
  return {
    ...base,
    lastOptimizedCycle: base.lastOptimizedCycle && {
      ...base.lastOptimizedCycle,
      proposals: {
        direction: [],
        restriction: [
          {
            routeId: "main",
            action: "close",
            limitValue: null,
            limitRatio: null,
            reason: "dangerUpstream",
            confidence: 0.6,
          },
          {
            routeId: "stairs",
            action: "limit",
            limitValue: 25,
            limitRatio: 0.6,
            reason: "residualStagnation",
            confidence: 0.5,
          },
        ],
        detour: [],
      },
    },
    routeControls: base.routeControls.map((r) =>
      r.routeId === "side"
        ? {
            ...r,
            closure: {
              operatedBy: "staff-1",
              operatedAt: "2027-01-15T07:30:00.000Z",
            },
          }
        : r,
    ),
  };
};
afterEach(cleanup);

describe("FlowConsole", () => {
  it("shows each route's capacity with its source, or that it is not known yet", async () => {
    renderConsole(true);

    await openRoutes();
    const main = await screen.findByRole("listitem", { name: "大通路" });
    expect(
      within(main).getByText(
        "容量の目安: 毎分 42 人（観測の履歴から見積もり）",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("listitem", { name: "脇道" })).getByText(
        /容量の目安はまだ分かりません/,
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("listitem", { name: "階段" })).getByText(
        /人が詰まって待ちが出たときに流れた人数から/,
      ),
    ).toBeTruthy();
  });

  it("shows a capacity estimated from the queued throughput on a route that is not direction changeable", async () => {
    api.diagnostics = diagnostics({
      routeControls: diagnostics().routeControls.map((r) =>
        r.routeId === "stairs"
          ? { ...r, capacity: { value: 12, source: "queuedThroughput" } }
          : r,
      ),
    });
    renderConsole(true);

    await openRoutes();
    const stairs = await screen.findByRole("listitem", { name: "階段" });
    expect(
      within(stairs).getByText(
        "容量の目安: 毎分 12 人（人が詰まっているときに流れた人数から見積もり）",
      ),
    ).toBeTruthy();
  });

  it("adopts a proposal with its proposed direction and hides proposals for routes outside the current revision", async () => {
    renderConsole(true);

    expect(
      await proposalItem("大通路: ホール → 入口 の一方通行にする"),
    ).toBeTruthy();
    expect(screen.queryByText(/gone/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "採用する" }));

    await waitFor(() =>
      expect(api.setRouteDirection).toHaveBeenCalledWith({
        eventId: "e",
        routeId: "main",
        direction: "toFrom",
      }),
    );
  });

  it("selects a proposed route on the map and adopts the proposal from the side panel", async () => {
    renderConsole(true);

    const panel = await screen.findByRole("complementary", {
      name: "選んだ場所の詳細と操作",
    });
    expect(within(panel).queryByRole("button")).toBeNull();
    fireEvent.click(
      await screen.findByRole("button", { name: "大通路 をルート図で選ぶ" }),
    );
    expect(within(panel).getByText(/容量の目安: 毎分 42 人/)).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "採用する" }));

    await waitFor(() =>
      expect(api.setRouteDirection).toHaveBeenCalledWith({
        eventId: "e",
        routeId: "main",
        direction: "toFrom",
      }),
    );
  });

  it("shows an adopted proposal as adopted", async () => {
    api.diagnostics = diagnostics({
      routeControls: [
        {
          routeId: "main",
          authoredDirection: "bothWays",
          directionChangeable: true,
          currentDirection: "toFrom",
          capacity: null,
          closure: null,
        },
      ],
    });
    renderConsole(true);

    expect(await screen.findByText("採用済み")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "採用する" })).toBeNull();
  });

  it("reverts a one-way route to two-way and lowers a flag on a route outside the current revision", async () => {
    renderConsole(true);

    await openRoutes();
    const side = await screen.findByRole("listitem", { name: "脇道" });
    fireEvent.click(within(side).getByRole("button", { name: "両通行に戻す" }));
    await waitFor(() =>
      expect(api.setRouteDirection).toHaveBeenCalledWith({
        eventId: "e",
        routeId: "side",
        direction: "bothWays",
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "危険フラグを下げる" }));
    await waitFor(() =>
      expect(api.toggleDangerFlag).toHaveBeenCalledWith({
        eventId: "e",
        target: { kind: "route", id: "removed" },
        active: false,
      }),
    );
  });

  it("raises a danger flag only after confirmation and keeps the capacity unknown when the flag recorded no flow", async () => {
    api.diagnostics = diagnostics({
      dangerFlags: [
        {
          target: { kind: "route", id: "side" },
          operatedBy: "staff-1",
          operatedAt: null,
        },
      ],
    });
    renderConsole(true);

    await openRoutes();
    const side = await screen.findByRole("listitem", { name: "脇道" });
    expect(within(side).getByText("危険フラグが立っています")).toBeTruthy();
    expect(within(side).getByText(/容量の目安はまだ分かりません/)).toBeTruthy();

    const main = screen.getByRole("listitem", { name: "大通路" });
    fireEvent.click(
      within(main).getByRole("button", { name: "危険フラグを立てる" }),
    );
    expect(api.toggleDangerFlag).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "危険フラグを立てる" }),
    );
    await waitFor(() =>
      expect(api.toggleDangerFlag).toHaveBeenCalledWith({
        eventId: "e",
        target: { kind: "route", id: "main" },
        active: true,
      }),
    );
  });

  it("shows a limit as a share of the current flow with its reason and closes a route only after confirmation", async () => {
    api.diagnostics = withRestrictions();
    renderConsole(true);

    const limit = await proposalItem("階段: 流入を今の約 60% に絞る");
    expect(limit.textContent).toContain("（提案の後も残る停滞）");
    expect(limit.textContent).not.toContain("25");
    expect(within(limit).queryByRole("button", { name: /採用/ })).toBeNull();

    const close = await proposalItem("大通路: 通行止めにする");
    fireEvent.click(within(close).getByRole("button", { name: "閉鎖を採用" }));
    expect(api.setRouteRestriction).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("大通路 を通行止めにしますか");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "通行止めにする" }),
    );
    await waitFor(() =>
      expect(api.setRouteRestriction).toHaveBeenCalledWith({
        eventId: "e",
        routeId: "main",
        closed: true,
      }),
    );
  });

  it("shows who closed a route and when, and reopens it without confirmation", async () => {
    api.diagnostics = withRestrictions();
    renderConsole(true);

    await openRoutes();
    const side = await screen.findByRole("listitem", { name: "脇道" });
    expect(within(side).getByText("通行止め")).toBeTruthy();
    expect(
      within(side).getByText("16:30 から通行止めにしています"),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("listitem", { name: "大通路" })).queryByText(
        "通行止め",
      ),
    ).toBeNull();
    fireEvent.click(within(side).getByRole("button", { name: "再開" }));
    await waitFor(() =>
      expect(api.setRouteRestriction).toHaveBeenCalledWith({
        eventId: "e",
        routeId: "side",
        closed: false,
      }),
    );
  });

  it("hides every operation without the operate permission", async () => {
    api.diagnostics = withRestrictions();
    renderConsole(false);

    await openRoutes();
    await screen.findByRole("listitem", { name: "大通路" });
    const operations = screen
      .queryAllByRole("button")
      .filter(
        (b) =>
          !b.closest(".react-flow") &&
          !b.getAttribute("aria-label")?.endsWith("をルート図で選ぶ") &&
          !b.textContent?.startsWith("すべての通路を表示"),
      );
    expect(operations).toEqual([]);
    expect(screen.getByText(/イベントの運用の権限が要ります/)).toBeTruthy();
  });

  it("says the route status is unavailable and still lists the proposals read-only when no route state comes back", async () => {
    api.diagnostics = diagnostics({ routeControls: [] });
    renderConsole(true);

    expect(
      await screen.findByText(/通路の状態を読めませんでした/),
    ).toBeTruthy();
    expect(await proposalItem("大通路: ホール → 入口")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "採用する" })).toBeNull();
  });
});
