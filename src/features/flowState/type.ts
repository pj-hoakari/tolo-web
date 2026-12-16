export type FlowObservation =
  | "unobserved"
  | "invalid"
  | "hold"
  | "stale"
  | "ok";

export type FlowHistory = "none" | "windowOnly" | "short" | "established";

export type FlowJudgement =
  | "surge"
  | "highStagnation"
  | "combined"
  | "puncture";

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
  | "restrictionProposed";

export interface FlowFallback {
  kind: FlowFallbackKind;
  reason: string;
  affectedTargets: FlowTarget[];
}

export interface FlowCycle {
  verdict: FlowVerdict | null;
  judgedAt: string | null;
  triggerEvidences: FlowTriggerEvidence[];
  fallbacks: FlowFallback[];
  reproductionError: number | null;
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

export interface FlowDiagnostics {
  flowElementStates: FlowElementState[];
  flowWarnings: FlowWarning[];
  latestCycle: FlowCycle | null;
  lastOptimizedCycle: FlowCycle | null;
}
