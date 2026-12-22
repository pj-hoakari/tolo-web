import type {
  FlowCrowdLevel,
  FlowPointMark,
  FlowRouteMark,
} from "@/features/tenant/management/graph/type";
import type {
  DangerFlag,
  FlowCycle,
  FlowDetourProposal,
  FlowDiagnostics,
  FlowDirectionProposal,
  FlowRestrictionProposal,
  FlowTarget,
  RouteControl,
} from "./type";

export interface ConsoleRoute {
  control: RouteControl;
  proposal: FlowDirectionProposal | null;
  adopted: boolean;
  dangerFlag: DangerFlag | null;
  canRevertToBothWays: boolean;
}

export interface ConsoleRestriction {
  proposal: FlowRestrictionProposal;
  limitPercent: number | null;
  closed: boolean;
  canAdoptClose: boolean;
}

export interface FlowConsoleView {
  routeStateAvailable: boolean;
  proposedCycle: FlowCycle | null;
  routes: ConsoleRoute[];
  unlistedProposals: FlowDirectionProposal[];
  restrictions: ConsoleRestriction[];
  detours: FlowDetourProposal[];
  otherDangerFlags: DangerFlag[];
}

export function limitPercent(ratio: number | null): number | null {
  if (ratio === null || !(ratio >= 0 && ratio < 1)) return null;
  return Math.min(99, Math.max(1, Math.round(ratio * 100)));
}

export function flowConsoleView(diagnostics: FlowDiagnostics): FlowConsoleView {
  const { routeControls, dangerFlags, lastOptimizedCycle } = diagnostics;
  const listed = new Set(routeControls.map((r) => r.routeId));
  const routeAvailable = routeControls.length > 0;
  const shown = (routeId: string) => !routeAvailable || listed.has(routeId);
  const proposals = lastOptimizedCycle?.proposals;
  const directionProposals = proposals?.direction ?? [];
  const routeFlag = (routeId: string) =>
    dangerFlags.find(
      (f) => f.target.kind === "route" && f.target.id === routeId,
    ) ?? null;

  return {
    routeStateAvailable: routeAvailable,
    proposedCycle: lastOptimizedCycle,
    routes: routeControls.map((control) => {
      const proposal =
        directionProposals.find((p) => p.routeId === control.routeId) ?? null;
      return {
        control,
        proposal,
        adopted:
          proposal !== null &&
          proposal.proposedDirection === control.currentDirection,
        dangerFlag: routeFlag(control.routeId),
        canRevertToBothWays:
          control.authoredDirection === "bothWays" &&
          control.currentDirection !== null &&
          control.currentDirection !== "bothWays",
      };
    }),
    unlistedProposals: routeAvailable ? [] : directionProposals,
    restrictions: (proposals?.restriction ?? [])
      .filter((p) => shown(p.routeId))
      .map((proposal) => {
        const closed =
          proposal.action === "close" &&
          routeControls.some(
            (r) => r.routeId === proposal.routeId && r.closure !== null,
          );
        return {
          proposal,
          limitPercent:
            proposal.action === "limit"
              ? limitPercent(proposal.limitRatio)
              : null,
          closed,
          canAdoptClose:
            proposal.action === "close" && routeAvailable && !closed,
        };
      }),
    detours: (proposals?.detour ?? []).filter((p) => shown(p.originRouteId)),
    otherDangerFlags: dangerFlags.filter(
      (f) => f.target.kind === "point" || !listed.has(f.target.id),
    ),
  };
}

export interface FlowCrowd {
  id: string;
  level: FlowCrowdLevel;
}

export interface FlowMapMarks {
  routes: Map<string, FlowRouteMark>;
  points: Map<string, FlowPointMark>;
}

export function flowMapMarks(
  view: FlowConsoleView,
  crowd: FlowCrowd[],
): FlowMapMarks {
  const crowdOf = (kind: "pointId" | "routeId", id: string) =>
    crowd.find((c) => c.id === `${kind}:${id}`) ?? null;
  const routeIds = new Set([
    ...view.routes.map((r) => r.control.routeId),
    ...view.unlistedProposals.map((p) => p.routeId),
    ...view.restrictions.map((r) => r.proposal.routeId),
    ...view.detours.map((d) => d.originRouteId),
    ...crowd.flatMap((c) =>
      c.id.startsWith("routeId:") ? [c.id.slice("routeId:".length)] : [],
    ),
  ]);
  const routes = new Map<string, FlowRouteMark>();
  for (const id of routeIds) {
    const route = view.routes.find((r) => r.control.routeId === id);
    const c = crowdOf("routeId", id);
    routes.set(id, {
      crowd: c?.level ?? null,
      danger: Boolean(route?.dangerFlag),
      direction: route?.control.currentDirection ?? null,
      closed: Boolean(route?.control.closure),
      proposed:
        Boolean(route?.proposal && !route.adopted) ||
        view.unlistedProposals.some((p) => p.routeId === id) ||
        view.restrictions.some((r) => r.proposal.routeId === id && !r.closed) ||
        view.detours.some((d) => d.originRouteId === id),
    });
  }
  const flaggedPoints = view.otherDangerFlags.flatMap((f) =>
    f.target.kind === "point" ? [f.target.id] : [],
  );
  const pointIds = new Set([
    ...flaggedPoints,
    ...crowd.flatMap((c) =>
      c.id.startsWith("pointId:") ? [c.id.slice("pointId:".length)] : [],
    ),
  ]);
  const points = new Map<string, FlowPointMark>();
  for (const id of pointIds) {
    const c = crowdOf("pointId", id);
    points.set(id, {
      crowd: c?.level ?? null,
      danger: flaggedPoints.includes(id),
    });
  }
  return { routes, points };
}

export function attentionTargets(marks: FlowMapMarks): FlowTarget[] {
  const rank = (mark: FlowPointMark | FlowRouteMark) => {
    if (mark.danger) return 0;
    if ("proposed" in mark && mark.proposed) return 1;
    if (mark.crowd === "high") return 2;
    if ("closed" in mark && mark.closed) return 3;
    return null;
  };
  const ranked = (
    kind: FlowTarget["kind"],
    entries: FlowMapMarks[keyof FlowMapMarks],
  ) =>
    [...entries].flatMap(([id, mark]) => {
      const order = rank(mark);
      return order === null ? [] : [{ target: { kind, id }, order }];
    });
  return [...ranked("route", marks.routes), ...ranked("point", marks.points)]
    .sort((a, b) => a.order - b.order)
    .map(({ target }) => target);
}
