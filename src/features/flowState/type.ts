export type FlowObservation =
  "unobserved" | "invalid" | "hold" | "stale" | "ok";

export type FlowHistory = "none" | "windowOnly" | "short" | "established";

export type FlowJudgement =
  "surge" | "highStagnation" | "combined" | "puncture";

export type FlowTarget = { kind: "point" | "route"; id: string };

export interface FlowElementState {
  target: FlowTarget;
  observation: FlowObservation | null;
  history: FlowHistory | null;
  linePoints: number;
  skipped: FlowJudgement[];
}

export type FlowVerdict =
  | "optimized"
  | "queued"
  | "skippedNoTrigger"
  | "skippedCooldown"
  | "skippedWarmup"
  | "skippedTime"
  | "errorSizeExceeded"
  | "errorInvalidInput";

export type FlowTriggerSource =
  | "surge"
  | "highStagnation"
  | "puncture"
  | "danger"
  | "queueDiversity"
  | "queueExpired"
  | "oneWayReview";

export interface FlowTriggerEvidence {
  source: FlowTriggerSource;
  occurredAt: string | null;
  target: FlowTarget | null;
  metricValue: number | null;
  thresholdValue: number | null;
  durationMin: number | null;
  queued: boolean;
}

export type FlowFallbackKind =
  | "referenceUsed"
  | "defaultEtaUsed"
  | "percentileDegraded"
  | "directionProposalHeld"
  | "phase2Skipped"
  | "budgetExtended"
  | "forecastPriorDegraded"
  | "forecastArcImputed"
  | "infeasibleLpRelaxed"
  | "detourTruncated"
  | "lpInfeasibleHeld"
  | "greedyNoImprovement"
  | "localizationCapped"
  | "restrictionProposed"
  | "warmupShortened";

export interface FlowFallback {
  kind: FlowFallbackKind;
  reason: string;
  affectedTargets: FlowTarget[];
}

export type RouteDirection = "bothWays" | "fromTo" | "toFrom";

export type FlowDirectionChange =
  "convertOneWay" | "releaseOneWay" | "flipOneWay";

export interface FlowDirectionProposal {
  routeId: string;
  proposedDirection: RouteDirection;
  change: FlowDirectionChange;
  confidence: number;
}

export type FlowRestrictionAction = "close" | "limit" | "resume";

export type FlowRestrictionReason =
  | "undrainableStagnation"
  | "residualStagnation"
  | "puncture"
  | "dangerUpstream"
  | "overload";

export interface FlowRestrictionProposal {
  routeId: string;
  action: FlowRestrictionAction;
  limitValue: number | null;
  limitRatio: number | null;
  reason: FlowRestrictionReason | null;
  confidence: number;
}

export interface FlowDetourProposal {
  originRouteId: string;
  routeIds: string[];
  confidence: number;
}

export interface FlowProposals {
  direction: FlowDirectionProposal[];
  restriction: FlowRestrictionProposal[];
  detour: FlowDetourProposal[];
}

export interface FlowCycle {
  verdict: FlowVerdict | null;
  judgedAt: string | null;
  triggerEvidences: FlowTriggerEvidence[];
  fallbacks: FlowFallback[];
  reproductionError: number | null;
  proposals: FlowProposals | null;
}

export type FlowWarningCode =
  | "retrigger"
  | "sizeNearLimit"
  | "constraintNear"
  | "lowCoverage"
  | "fallbackApplied"
  | "queueExpired"
  | "solverGiveup"
  | "undrainableEdge"
  | "manyTriggerZones"
  | "lowConfidenceProposal"
  | "insufficientWindowSamples"
  | "partialCombinedTrigger";

export interface FlowWarning {
  code: FlowWarningCode;
  context: Record<string, string>;
}

export type RouteCapacitySource =
  "entered" | "dangerFlag" | "history" | "queuedThroughput";

export interface RouteControl {
  routeId: string;
  authoredDirection: "oneWay" | "bothWays" | null;
  directionChangeable: boolean;
  currentDirection: RouteDirection | null;
  capacity: { value: number; source: RouteCapacitySource } | null;
  closure: RouteClosure | null;
}

export interface RouteClosure {
  operatedBy: string;
  operatedAt: string | null;
}

export interface DangerFlag {
  target: FlowTarget;
  operatedBy: string;
  operatedAt: string | null;
}

export interface FlowDiagnostics {
  flowElementStates: FlowElementState[];
  flowWarnings: FlowWarning[];
  latestCycle: FlowCycle | null;
  lastOptimizedCycle: FlowCycle | null;
  routeControls: RouteControl[];
  dangerFlags: DangerFlag[];
}
