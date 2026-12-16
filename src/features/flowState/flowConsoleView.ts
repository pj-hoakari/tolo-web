import type {
  DangerFlag,
  FlowCycle,
  FlowDetourProposal,
  FlowDiagnostics,
  FlowDirectionProposal,
  FlowRestrictionProposal,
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
