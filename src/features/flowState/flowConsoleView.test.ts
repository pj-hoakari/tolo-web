import { describe, expect, it } from "vitest";
import {
  attentionTargets,
  flowConsoleView,
  flowMapMarks,
  limitPercent,
} from "./flowConsoleView";
import type {
  FlowDiagnostics,
  FlowRestrictionProposal,
  RouteControl,
} from "./type";

const control = (
  routeId: string,
  closure: RouteControl["closure"] = null,
): RouteControl => ({
  routeId,
  authoredDirection: "bothWays",
  directionChangeable: true,
  currentDirection: "bothWays",
  capacity: null,
  closure,
});

const proposal = (
  routeId: string,
  action: FlowRestrictionProposal["action"],
  limitRatio: number | null = null,
): FlowRestrictionProposal => ({
  routeId,
  action,
  limitValue: limitRatio === null ? null : 30,
  limitRatio,
  reason: "residualStagnation",
  confidence: 0.7,
});

const diagnostics = (
  restriction: FlowRestrictionProposal[],
  routeControls: RouteControl[],
): FlowDiagnostics => ({
  flowElementStates: [],
  flowWarnings: [],
  latestCycle: null,
  lastOptimizedCycle: {
    verdict: "optimized",
    judgedAt: null,
    triggerEvidences: [],
    fallbacks: [],
    reproductionError: null,
    proposals: { direction: [], restriction, detour: [] },
  },
  routeControls,
  dangerFlags: [],
});

describe("limitPercent", () => {
  it.each([
    { ratio: 0.6, expected: 60 },
    { ratio: 0.634, expected: 63 },
    { ratio: 0.996, expected: 99 },
    { ratio: 0.004, expected: 1 },
    { ratio: 0, expected: 1 },
  ])("shows a ratio of $ratio as $expected%", ({ ratio, expected }) => {
    expect(limitPercent(ratio)).toBe(expected);
  });

  it.each([null, -0.1, 1, 1.2, Number.NaN])(
    "has no percentage for a ratio of %s",
    (ratio) => {
      expect(limitPercent(ratio)).toBeNull();
    },
  );
});

describe("flowConsoleView restrictions", () => {
  it("lets staff adopt a closure only on an open route, and never a limit", () => {
    const view = flowConsoleView(
      diagnostics(
        [
          proposal("open", "close"),
          proposal("shut", "close"),
          proposal("narrow", "limit", 0.6),
          proposal("shut", "limit", 0.5),
        ],
        [
          control("open"),
          control("shut", { operatedBy: "staff-1", operatedAt: null }),
          control("narrow"),
        ],
      ),
    );

    expect(
      view.restrictions.map(({ proposal, ...rest }) => ({
        routeId: proposal.routeId,
        ...rest,
      })),
    ).toEqual([
      {
        routeId: "open",
        limitPercent: null,
        closed: false,
        canAdoptClose: true,
      },
      {
        routeId: "shut",
        limitPercent: null,
        closed: true,
        canAdoptClose: false,
      },
      {
        routeId: "narrow",
        limitPercent: 60,
        closed: false,
        canAdoptClose: false,
      },
      {
        routeId: "shut",
        limitPercent: 50,
        closed: false,
        canAdoptClose: false,
      },
    ]);
  });

  it("hides proposals for routes outside the route state and offers no closure without route state", () => {
    expect(
      flowConsoleView(
        diagnostics([proposal("gone", "close")], [control("open")]),
      ).restrictions,
    ).toEqual([]);

    expect(
      flowConsoleView(diagnostics([proposal("open", "close")], []))
        .restrictions,
    ).toMatchObject([{ canAdoptClose: false }]);
  });
});

describe("flowMapMarks", () => {
  it("marks routes and points with crowd, closure, danger and open proposals", () => {
    const view = flowConsoleView({
      ...diagnostics(
        [proposal("main", "close"), proposal("side", "close")],
        [
          { ...control("main"), currentDirection: "toFrom" },
          control("side", { operatedBy: "staff", operatedAt: null }),
          control("quiet"),
        ],
      ),
      dangerFlags: [
        {
          target: { kind: "point", id: "gate" },
          operatedBy: "s",
          operatedAt: null,
        },
      ],
    });
    const marks = flowMapMarks(view, [
      { id: "routeId:main", level: "high" },
      { id: "pointId:hall", level: "low" },
    ]);

    expect(marks.routes.get("main")).toEqual({
      crowd: "high",
      danger: false,
      direction: "toFrom",
      closed: false,
      proposed: true,
    });
    expect(marks.routes.get("side")).toMatchObject({
      closed: true,
      proposed: false,
    });
    expect(marks.routes.get("quiet")).toMatchObject({
      crowd: null,
      proposed: false,
    });
    expect(marks.points.get("gate")).toEqual({ crowd: null, danger: true });
    expect(marks.points.get("hall")).toEqual({ crowd: "low", danger: false });
  });
});

describe("attentionTargets", () => {
  it("lists danger, proposals, high crowd and closures in that order and leaves the rest out", () => {
    const route = {
      crowd: null,
      danger: false,
      direction: null,
      closed: false,
      proposed: false,
    };
    expect(
      attentionTargets({
        routes: new Map([
          ["closed", { ...route, closed: true }],
          ["calm", { ...route, crowd: "low" }],
          ["proposed", { ...route, proposed: true }],
        ]),
        points: new Map([
          ["crowded", { crowd: "high", danger: false }],
          ["danger", { crowd: null, danger: true }],
        ]),
      }).map((target) => target.id),
    ).toEqual(["danger", "proposed", "crowded", "closed"]);
  });
});
