import {
  type Timestamp,
  timestampDate,
  timestampFromDate,
} from "@bufbuild/protobuf/wkt";
import {
  type Client,
  Code,
  ConnectError,
  createContextValues,
} from "@connectrpc/connect";
import { os as baseOs, ORPCError } from "@orpc/server";
import type { SignalingService } from "@pj-hoakari/tolo-edge-bridge-client-es/tolo/edgebridge/v1/signaling_pb";
import {
  ElementKind,
  type GetGraphResponse,
  type GraphDocument,
  type GraphViolations,
  GraphViolationsSchema,
  ViolationKind,
} from "@pj-hoakari/tolo-graph-authoring-client-es/tolo/graph/v1/graph_pb";
import {
  CrowdLevel,
  GuestComponent,
} from "@pj-hoakari/tolo-guest-client-es/tolo/guest/v1/guest_pb";
import {
  DirectionAttribute,
  type DangerFlag as ProtoDangerFlag,
} from "@pj-hoakari/tolo-observation-client-es/tolo/kernel/v1/kernel_pb";
import {
  FlowFallbackKind,
  FlowHistoryTier,
  FlowObservationState,
  FlowTriggerEvidenceSource,
  MeasurementSource,
  type CameraLink as ProtoCameraLink,
  type EdgeDevice as ProtoEdgeDevice,
  EdgeDeviceKind as ProtoEdgeDeviceKind,
  EventType as ProtoEventType,
  type FlowCycle as ProtoFlowCycle,
  FlowDirectionChange as ProtoFlowDirectionChange,
  type FlowElementState as ProtoFlowElementState,
  FlowJudgement as ProtoFlowJudgement,
  type FlowProposals as ProtoFlowProposals,
  FlowRestrictionAction as ProtoFlowRestrictionAction,
  FlowRestrictionReason as ProtoFlowRestrictionReason,
  FlowVerdict as ProtoFlowVerdict,
  FlowWarningCode as ProtoFlowWarningCode,
  type ObservationPoint as ProtoObservationPoint,
  type ObservationSettings as ProtoObservationSettings,
  RouteCapacitySource as ProtoRouteCapacitySource,
  type RouteControlState as ProtoRouteControlState,
  RouteDirection as ProtoRouteDirection,
} from "@pj-hoakari/tolo-observation-client-es/tolo/observation/v1/observation_pb";
import {
  type Membership,
  type TenantInvitation as ProtoTenantInvitation,
  Role,
} from "@pj-hoakari/tolo-tenant-management-connect-es/tolo/relation/v1/relation_pb";
import {
  type Event,
  EventStatus as ProtoEventStatus,
} from "@pj-hoakari/tolo-tenant-management-connect-es/tolo/tenant/v1/tenant_pb";
import { z } from "zod";
import type {
  DangerFlag,
  FlowCycle,
  FlowDiagnostics,
  FlowDirectionChange,
  FlowElementState,
  FlowFallback,
  FlowHistory,
  FlowJudgement,
  FlowObservation,
  FlowProposals,
  FlowRestrictionAction,
  FlowRestrictionReason,
  FlowTarget,
  FlowTriggerEvidence,
  FlowTriggerSource,
  FlowVerdict,
  FlowWarning,
  FlowWarningCode,
  RouteCapacitySource,
  RouteControl,
  RouteDirection,
} from "@/features/flowState/type";
import {
  type GraphMeta,
  type GraphPlacementRejection,
  type GraphViolation,
  graphDataSchema,
  type LinkableElement,
  observationPointLinksSchema,
  type QrLocationsSnapshot,
  qrLocationInputSchema,
} from "@/features/graph/graphDataSchema";
import type { GuestGuideMapGraph } from "@/features/guest/info/guideMapGraph";
import type { LocalizedGuideMapLayout } from "@/features/guest/info/guideMapLayout";
import { guideMapLayoutSchema } from "@/features/guest/info/guideMapLayoutSchema";
import {
  GUEST_PAGE_COMPONENTS,
  type GuestPageComponent,
} from "@/features/guest/pageComponents";
import {
  EVENT_STATUSES as EVENT_STATUS_VALUES,
  type EventStatus,
  type TenantEvent,
} from "@/features/tenant/management/events/type";
import type {
  GraphData,
  LocalizedLabel,
} from "@/features/tenant/management/graph/type";
import { withObservationPointPlacements } from "@/features/tenant/management/graph/utils/observationPoints";
import type {
  CreatedInvitation,
  TenantInvitation,
  TenantMember,
  TenantRole,
} from "@/features/tenant/management/members/type";
import {
  EVENT_TYPES,
  type EventType,
  type ObservationSettings,
  UNSET_OBSERVATION_SETTINGS,
} from "@/features/tenant/management/settings/type";
import { isSingleOrigin } from "@/lib/control/tenant";
import {
  mockObservationPoint,
  registeredEdgeDeviceWire,
  sampleObservationDevicesWire,
} from "@/mocks/fixtures/edges";
import {
  authMockingEnabled,
  getAccessToken,
  getRegistrationToken,
  getViewer,
  prepareOnboarding,
  requestTenantId,
  type Viewer,
} from "./auth";
import {
  addCameraToConnectionDelegation,
  CONNECTION_ERROR_CODES,
  connectionDelegationCameraIds,
  connectionEventAccess,
  deleteConnectionDelegationsForCamera,
  deleteConnectionDelegationsForEvent,
  deleteConnectionDelegationsForPage,
  withCameraConnectionAuthorization,
} from "./auth/connection";
import { withEventLifecycle } from "./auth/eventLifecycle";
import { forgetInvitation, pendingInvitationToken } from "./auth/invitation";
import {
  revokeMachineSessionsForEdge,
  revokeMachineSessionsForEvent,
} from "./auth/machineSessionRevocation";
import { tokenScopes } from "./auth/session";
import {
  connectionAccessTokenKey,
  eventIdKey,
  pageEdgeDeviceIdKey,
  tenantIdKey,
} from "./authorize";
import {
  approveDeviceAuthorization,
  type CameraAuthorizationState,
  type CameraProvisioningDefaults,
  deviceAuthorizationStates,
  provisioningDefaults,
  revokeDeviceAuthorization,
} from "./camera";
import { observationMocking } from "./cameraDelegation";
import { requireApprovableEvent, requireArchivableEvent } from "./eventStatus";
import { graphAuthoringClient } from "./graphAuthoring";
import { fromGraphDocument, toGraphDocument } from "./graphDocument";
import { guestPageClient, guestSettingsClient } from "./guest";
import { fromGuideMapResponse } from "./guideMap";
import {
  fromGuideMapLayoutMessage,
  toGuideMapLayoutMessage,
} from "./guideMapLayout";
import {
  consoleEdgeDeviceClient,
  consoleManualInterventionClient,
  consoleObservationSettingsClient,
  consoleStatusQueryClient,
  edgeEdgeDeviceClient,
  edgeMeasurementIngestClient,
  listEdgeDevicesWithAccessToken,
} from "./observation";
import {
  anchorOn,
  fromQrLocationMessages,
  hasAnchorOn,
  isLinkable,
  placementsOf,
  planObservationPointLinks,
  toObservationPointMapping,
  unlinkableElements,
} from "./observationPointLinks";
import { claimTenantOwnership } from "./registration";
import {
  connectionSignalingClient,
  consoleSignalingClient,
  edgeSignalingClient,
} from "./signaling";
import {
  relationAdminClient,
  relationRegistrationClient,
  tenantManagementClient,
  tenantRegistrationClient,
} from "./tenantManagement";

const publicId = z.string().regex(/^[0-9a-f]{16}$/);
const displayName = z.string().trim().min(1).max(64);

async function requireCurrentTenant(tenantId: string): Promise<void> {
  const currentTenantId = await requestTenantId();
  if (!currentTenantId) throw new ORPCError("UNAUTHORIZED");
  if (tenantId !== currentTenantId) throw new ORPCError("FORBIDDEN");
}

const MACHINE_ALLOWED_PROCEDURES = new WeakSet<object>();

const os = baseOs.use(async ({ procedure, next }) => {
  const viewer = await getViewer();
  if (viewer.type === "machine" && !MACHINE_ALLOWED_PROCEDURES.has(procedure)) {
    throw new ORPCError("FORBIDDEN", {
      message: "this procedure is not available to observation page machines",
    });
  }
  return next({ context: { viewer } });
});

function tenantMemberProcedure(scope: "tenant.read" | "tenant.write") {
  return os.use(async ({ context: { viewer }, next }) => {
    if (viewer.type !== "staff") throw new ORPCError("UNAUTHORIZED");

    let scopes: Set<string>;
    try {
      scopes = tokenScopes(await getAccessToken({ type: "tenant_access" }));
    } catch {
      throw new ORPCError("UNAUTHORIZED");
    }
    if (!scopes.has(scope)) throw new ORPCError("FORBIDDEN");
    return next({ context: { userId: viewer.userId } });
  });
}

const readTenantMembers = tenantMemberProcedure("tenant.read");
const manageTenantMembers = tenantMemberProcedure("tenant.write");

async function observationDeviceForViewer<
  T extends { eventId: string; edgeDeviceId: string },
>(input: T): Promise<T> {
  const viewer = await getViewer();
  if (viewer.type !== "machine") return input;
  return {
    ...input,
    eventId: viewer.eventId,
    edgeDeviceId: viewer.edgeDeviceId,
  };
}

const edgeDeviceInput = z.object({
  eventId: z.string().min(1),
  edgeDeviceId: publicId,
});

const cameraConnectionInput = z.object({
  eventId: z.string().min(1),
  pageEdgeDeviceId: publicId,
  cameraEdgeId: publicId,
});

type CameraConnectionErrorContext = {
  eventId: string;
  pageEdgeDeviceId: string;
  cameraEdgeDeviceId?: string;
};

type CameraConnectionErrorData = {
  code: string;
  viewerType: "staff" | "machine";
  eventId: string;
  pageEdgeDeviceId: string;
  cameraEdgeDeviceId?: string;
};

function viewerType(viewer: Viewer): "staff" | "machine" {
  return viewer.type === "machine" ? "machine" : "staff";
}

function connectionErrorData(
  viewer: Viewer,
  {
    eventId,
    pageEdgeDeviceId,
    cameraEdgeDeviceId,
  }: CameraConnectionErrorContext,
  code: string,
): CameraConnectionErrorData {
  return {
    code,
    viewerType: viewerType(viewer),
    eventId,
    pageEdgeDeviceId,
    ...(cameraEdgeDeviceId && { cameraEdgeDeviceId }),
  };
}

function connectionAuthorizationRequiredError(
  viewer: Viewer,
  context: CameraConnectionErrorContext,
): ORPCError<"PRECONDITION_FAILED", CameraConnectionErrorData> {
  return new ORPCError("PRECONDITION_FAILED", {
    message:
      "no camera connection authorization; authorize the camera connection",
    data: connectionErrorData(
      viewer,
      context,
      CONNECTION_ERROR_CODES.authorizationRequired,
    ),
  });
}

function cameraNotDelegatedError(
  viewer: Viewer,
  context: CameraConnectionErrorContext,
): ORPCError<"PRECONDITION_FAILED", CameraConnectionErrorData> {
  return new ORPCError("PRECONDITION_FAILED", {
    message: "the camera is not linked to the observation page",
    data: connectionErrorData(
      viewer,
      context,
      CONNECTION_ERROR_CODES.cameraNotDelegated,
    ),
  });
}

function asConnectionAuthorizationRequiredError(
  err: unknown,
  viewer: Viewer,
  context: CameraConnectionErrorContext,
): unknown {
  if (!(err instanceof ORPCError)) return err;
  const code = (err.data as { code?: unknown } | undefined)?.code;
  return code === CONNECTION_ERROR_CODES.authorizationRequired ||
    code === CONNECTION_ERROR_CODES.cameraNotDelegated
    ? connectionAuthorizationRequiredError(viewer, context)
    : err;
}

const registerEdgeDeviceInput = z
  .object({
    eventId: z.string().min(1),
    name: z.string().trim().min(1),
    kind: z.enum(["observation_page", "camera"]).default("observation_page"),
    linkedObservationPageEdgeDeviceId: z.preprocess(
      (value) => (value === "" ? undefined : value),
      publicId.optional(),
    ),
  })
  .superRefine((input, ctx) => {
    if (input.kind === "camera") {
      if (!input.linkedObservationPageEdgeDeviceId) {
        ctx.addIssue({
          code: "custom",
          path: ["linkedObservationPageEdgeDeviceId"],
          message: "a camera edge device needs one linked observation page",
        });
      }
      return;
    }
    if (input.linkedObservationPageEdgeDeviceId) {
      ctx.addIssue({
        code: "custom",
        path: ["linkedObservationPageEdgeDeviceId"],
        message: "an observation page cannot have a linked observation page",
      });
    }
  });

export type RegisterTenantResult =
  { type: "created"; subdomain: string } | { type: "authorize"; next: string };

export interface ObservationPoint {
  observationPointId: string;
  name: string;
}

export type EdgeDeviceKind = "observation_page" | "camera";

export interface CameraLink {
  cameraEdgeDeviceId: string;
  observationPageEdgeDeviceId: string;
}

export interface EdgeDevice {
  edgeDeviceId: string;
  name: string;
  kind: EdgeDeviceKind;
  cameraLinks: CameraLink[];
  online: boolean | null;
  lastHeartbeatAt: string | null;
  observationPoints: ObservationPoint[];
  authorizationState?: CameraAuthorizationState;
}

export interface RegisteredEdgeDevice {
  device: EdgeDevice;
  observationPagePath: string;
}

export interface DelegatedCamera extends EdgeDevice {
  connectionAuthorized: boolean;
}

export type { CameraAuthorizationState, CameraProvisioningDefaults };

const EDGE_DEVICE_KINDS: Partial<Record<ProtoEdgeDeviceKind, EdgeDeviceKind>> =
  {
    [ProtoEdgeDeviceKind.OBSERVATION_PAGE]: "observation_page",
    [ProtoEdgeDeviceKind.CAMERA]: "camera",
  };

const PROTO_EDGE_DEVICE_KINDS: Record<EdgeDeviceKind, ProtoEdgeDeviceKind> = {
  observation_page: ProtoEdgeDeviceKind.OBSERVATION_PAGE,
  camera: ProtoEdgeDeviceKind.CAMERA,
};

function toEdgeDeviceKind(kind: ProtoEdgeDeviceKind): EdgeDeviceKind {
  return EDGE_DEVICE_KINDS[kind] ?? "observation_page";
}

function toObservationPoint(p: ProtoObservationPoint): ObservationPoint {
  return { observationPointId: p.observationPointId, name: p.name };
}

function toCameraLink(link: ProtoCameraLink): CameraLink {
  return {
    cameraEdgeDeviceId: link.cameraEdgeDeviceId,
    observationPageEdgeDeviceId: link.observationPageEdgeDeviceId,
  };
}

function toEdgeDevice(d: ProtoEdgeDevice): EdgeDevice {
  const kind = toEdgeDeviceKind(d.kind);
  return {
    edgeDeviceId: d.edgeDeviceId,
    name: d.name,
    kind,
    cameraLinks: d.cameraLinks.map(toCameraLink),
    online: kind === "camera" ? null : (d.online ?? null),
    lastHeartbeatAt:
      kind === "camera"
        ? null
        : d.lastHeartbeatAt
          ? timestampDate(d.lastHeartbeatAt).toISOString()
          : null,
    observationPoints: d.observationPoints.map(toObservationPoint),
  };
}

async function listEdgeDevices(eventId: string): Promise<EdgeDevice[]> {
  const res = await consoleEdgeDeviceClient.listEdgeDevices({ eventId });
  return res.devices.map(toEdgeDevice);
}

async function withCameraAuthorizationStates(
  eventId: string,
  devices: EdgeDevice[],
): Promise<EdgeDevice[]> {
  const edgeDeviceIds = devices
    .filter((d) => d.kind === "camera")
    .map((d) => d.edgeDeviceId);
  if (edgeDeviceIds.length === 0) return devices;
  let states: Map<string, CameraAuthorizationState>;
  try {
    states = await deviceAuthorizationStates({ eventId, edgeDeviceIds });
  } catch (err) {
    console.error("failed to fetch camera authorization states", err);
    return devices;
  }
  return devices.map((d) => {
    const authorizationState = states.get(d.edgeDeviceId);
    return authorizationState ? { ...d, authorizationState } : d;
  });
}

async function requireEventCamera(
  eventId: string,
  edgeDeviceId: string,
): Promise<EdgeDevice> {
  const devices = observationMocking()
    ? sampleObservationDevicesWire
    : await listEdgeDevices(eventId);
  const device = devices.find((d) => d.edgeDeviceId === edgeDeviceId);
  if (!device) throw new ORPCError("NOT_FOUND");
  if (device.kind !== "camera") {
    throw new ORPCError("PRECONDITION_FAILED");
  }
  return device;
}

async function revokeCameraGrants(eventId: string): Promise<void> {
  const devices = observationMocking()
    ? sampleObservationDevicesWire
    : await listEdgeDevices(eventId);
  for (const device of devices) {
    if (device.kind === "camera") {
      await revokeDeviceAuthorization(
        {
          eventId,
          edgeDeviceId: device.edgeDeviceId,
        },
        { permanent: true },
      );
    }
  }
}

const PROTO_EVENT_TYPES: Record<EventType, ProtoEventType> = {
  shortTerm: ProtoEventType.SHORT_TERM,
  longTerm: ProtoEventType.LONG_TERM,
};

function toObservationSettings(
  settings: ProtoObservationSettings | undefined,
): ObservationSettings {
  if (!settings) {
    throw new Error("observation returned no settings");
  }
  return {
    historyWindowDays: settings.historyWindowDays,
    eventType:
      EVENT_TYPES.find((t) => PROTO_EVENT_TYPES[t] === settings.eventType) ??
      null,
    restrictionProposalsEnabled: settings.restrictionProposalsEnabled,
  };
}

const FLOW_OBSERVATIONS: Partial<
  Record<FlowObservationState, FlowObservation>
> = {
  [FlowObservationState.UNOBSERVED]: "unobserved",
  [FlowObservationState.INVALID]: "invalid",
  [FlowObservationState.HOLD]: "hold",
  [FlowObservationState.STALE]: "stale",
  [FlowObservationState.OK]: "ok",
};

const FLOW_HISTORIES: Partial<Record<FlowHistoryTier, FlowHistory>> = {
  [FlowHistoryTier.NONE]: "none",
  [FlowHistoryTier.WINDOW_ONLY]: "windowOnly",
  [FlowHistoryTier.SHORT]: "short",
  [FlowHistoryTier.ESTABLISHED]: "established",
};

const FLOW_JUDGEMENTS: Partial<Record<ProtoFlowJudgement, FlowJudgement>> = {
  [ProtoFlowJudgement.SURGE]: "surge",
  [ProtoFlowJudgement.HIGH_STAGNATION]: "highStagnation",
  [ProtoFlowJudgement.COMBINED]: "combined",
  [ProtoFlowJudgement.PUNCTURE]: "puncture",
};

function toFlowTarget(
  target:
    | ProtoFlowElementState["target"]
    | ProtoFlowCycle["triggerEvidences"][number]["target"],
): FlowTarget | null {
  switch (target.case) {
    case "pointId":
      return { kind: "point", id: target.value };
    case "routeId":
      return { kind: "route", id: target.value };
    default:
      return null;
  }
}

function toFlowElementStates(state: ProtoFlowElementState): FlowElementState[] {
  const target = toFlowTarget(state.target);
  if (!target) return [];
  return [
    {
      target,
      observation: FLOW_OBSERVATIONS[state.observation] ?? null,
      history: FLOW_HISTORIES[state.history] ?? null,
      linePoints: state.linePoints,
      skipped: state.skipped.flatMap((j) => FLOW_JUDGEMENTS[j] ?? []),
    },
  ];
}

const FLOW_VERDICTS: Partial<Record<ProtoFlowVerdict, FlowVerdict>> = {
  [ProtoFlowVerdict.OPTIMIZED]: "optimized",
  [ProtoFlowVerdict.QUEUED]: "queued",
  [ProtoFlowVerdict.SKIPPED_NO_TRIGGER]: "skippedNoTrigger",
  [ProtoFlowVerdict.SKIPPED_COOLDOWN]: "skippedCooldown",
  [ProtoFlowVerdict.SKIPPED_WARMUP]: "skippedWarmup",
  [ProtoFlowVerdict.SKIPPED_TIME]: "skippedTime",
  [ProtoFlowVerdict.ERROR_SIZE_EXCEEDED]: "errorSizeExceeded",
  [ProtoFlowVerdict.ERROR_INVALID_INPUT]: "errorInvalidInput",
};

const FLOW_TRIGGER_SOURCES: Partial<
  Record<FlowTriggerEvidenceSource, FlowTriggerSource>
> = {
  [FlowTriggerEvidenceSource.SURGE]: "surge",
  [FlowTriggerEvidenceSource.HIGH_STAGNATION]: "highStagnation",
  [FlowTriggerEvidenceSource.PUNCTURE]: "puncture",
  [FlowTriggerEvidenceSource.DANGER]: "danger",
  [FlowTriggerEvidenceSource.QUEUE_DIVERSITY]: "queueDiversity",
  [FlowTriggerEvidenceSource.QUEUE_EXPIRED]: "queueExpired",
  [FlowTriggerEvidenceSource.ONE_WAY_REVIEW]: "oneWayReview",
};

const FLOW_FALLBACK_KINDS: Partial<
  Record<FlowFallbackKind, FlowFallback["kind"]>
> = {
  [FlowFallbackKind.REFERENCE_USED]: "referenceUsed",
  [FlowFallbackKind.DEFAULT_ETA_USED]: "defaultEtaUsed",
  [FlowFallbackKind.PERCENTILE_DEGRADED]: "percentileDegraded",
  [FlowFallbackKind.DIRECTION_PROPOSAL_HELD]: "directionProposalHeld",
  [FlowFallbackKind.PHASE2_SKIPPED]: "phase2Skipped",
  [FlowFallbackKind.BUDGET_EXTENDED]: "budgetExtended",
  [FlowFallbackKind.FORECAST_PRIOR_DEGRADED]: "forecastPriorDegraded",
  [FlowFallbackKind.FORECAST_ARC_IMPUTED]: "forecastArcImputed",
  [FlowFallbackKind.INFEASIBLE_LP_RELAXED]: "infeasibleLpRelaxed",
  [FlowFallbackKind.DETOUR_TRUNCATED]: "detourTruncated",
  [FlowFallbackKind.LP_INFEASIBLE_HELD]: "lpInfeasibleHeld",
  [FlowFallbackKind.GREEDY_NO_IMPROVEMENT]: "greedyNoImprovement",
  [FlowFallbackKind.LOCALIZATION_CAPPED]: "localizationCapped",
  [FlowFallbackKind.RESTRICTION_PROPOSED]: "restrictionProposed",
  [FlowFallbackKind.WARMUP_SHORTENED]: "warmupShortened",
};

const FLOW_WARNING_CODES: Partial<
  Record<ProtoFlowWarningCode, FlowWarningCode>
> = {
  [ProtoFlowWarningCode.RETRIGGER]: "retrigger",
  [ProtoFlowWarningCode.SIZE_NEAR_LIMIT]: "sizeNearLimit",
  [ProtoFlowWarningCode.CONSTRAINT_NEAR]: "constraintNear",
  [ProtoFlowWarningCode.LOW_COVERAGE]: "lowCoverage",
  [ProtoFlowWarningCode.FALLBACK_APPLIED]: "fallbackApplied",
  [ProtoFlowWarningCode.QUEUE_EXPIRED]: "queueExpired",
  [ProtoFlowWarningCode.SOLVER_GIVEUP]: "solverGiveup",
  [ProtoFlowWarningCode.UNDRAINABLE_EDGE]: "undrainableEdge",
  [ProtoFlowWarningCode.MANY_TRIGGER_ZONES]: "manyTriggerZones",
  [ProtoFlowWarningCode.LOW_CONFIDENCE_PROPOSAL]: "lowConfidenceProposal",
  [ProtoFlowWarningCode.INSUFFICIENT_WINDOW_SAMPLES]:
    "insufficientWindowSamples",
  [ProtoFlowWarningCode.PARTIAL_COMBINED_TRIGGER]: "partialCombinedTrigger",
};

const ROUTE_DIRECTIONS = ["bothWays", "fromTo", "toFrom"] as const;

const PROTO_ROUTE_DIRECTIONS: Record<RouteDirection, ProtoRouteDirection> = {
  bothWays: ProtoRouteDirection.BOTH_WAYS,
  fromTo: ProtoRouteDirection.FROM_TO,
  toFrom: ProtoRouteDirection.TO_FROM,
};

function toRouteDirection(direction: ProtoRouteDirection) {
  return ROUTE_DIRECTIONS.find((d) => PROTO_ROUTE_DIRECTIONS[d] === direction);
}

const FLOW_DIRECTION_CHANGES: Partial<
  Record<ProtoFlowDirectionChange, FlowDirectionChange>
> = {
  [ProtoFlowDirectionChange.CONVERT_ONE_WAY]: "convertOneWay",
  [ProtoFlowDirectionChange.RELEASE_ONE_WAY]: "releaseOneWay",
  [ProtoFlowDirectionChange.FLIP_ONE_WAY]: "flipOneWay",
};

const FLOW_RESTRICTION_ACTIONS: Partial<
  Record<ProtoFlowRestrictionAction, FlowRestrictionAction>
> = {
  [ProtoFlowRestrictionAction.CLOSE]: "close",
  [ProtoFlowRestrictionAction.LIMIT]: "limit",
  [ProtoFlowRestrictionAction.RESUME]: "resume",
};

const FLOW_RESTRICTION_REASONS: Partial<
  Record<ProtoFlowRestrictionReason, FlowRestrictionReason>
> = {
  [ProtoFlowRestrictionReason.UNDRAINABLE_STAGNATION]: "undrainableStagnation",
  [ProtoFlowRestrictionReason.RESIDUAL_STAGNATION]: "residualStagnation",
  [ProtoFlowRestrictionReason.PUNCTURE]: "puncture",
  [ProtoFlowRestrictionReason.DANGER_UPSTREAM]: "dangerUpstream",
  [ProtoFlowRestrictionReason.OVERLOAD]: "overload",
};

function toFlowProposals(
  proposals: ProtoFlowProposals | undefined,
): FlowProposals | null {
  if (!proposals) return null;
  return {
    direction: proposals.directionProposals.flatMap((p) => {
      const proposedDirection = toRouteDirection(p.proposedDirection);
      const change = FLOW_DIRECTION_CHANGES[p.change];
      return proposedDirection && change
        ? [
            {
              routeId: p.routeId,
              proposedDirection,
              change,
              confidence: p.confidence,
            },
          ]
        : [];
    }),
    restriction: proposals.restrictionProposals.flatMap((p) => {
      const action = FLOW_RESTRICTION_ACTIONS[p.action];
      return action
        ? [
            {
              routeId: p.routeId,
              action,
              limitValue: p.limitValue ?? null,
              limitRatio: p.limitRatio ?? null,
              reason: FLOW_RESTRICTION_REASONS[p.reason] ?? null,
              confidence: p.confidence,
            },
          ]
        : [];
    }),
    detour: proposals.detourProposals.map((p) => ({
      originRouteId: p.originRouteId,
      routeIds: p.routeIds,
      confidence: p.confidence,
    })),
  };
}

const AUTHORED_DIRECTIONS: Partial<
  Record<DirectionAttribute, RouteControl["authoredDirection"]>
> = {
  [DirectionAttribute.ONE_WAY]: "oneWay",
  [DirectionAttribute.BOTH_WAYS]: "bothWays",
};

const ROUTE_CAPACITY_SOURCES: Partial<
  Record<ProtoRouteCapacitySource, RouteCapacitySource>
> = {
  [ProtoRouteCapacitySource.ENTERED]: "entered",
  [ProtoRouteCapacitySource.DANGER_FLAG]: "dangerFlag",
  [ProtoRouteCapacitySource.HISTORY]: "history",
  [ProtoRouteCapacitySource.QUEUED_THROUGHPUT]: "queuedThroughput",
};

function toRouteControl(state: ProtoRouteControlState): RouteControl {
  const source =
    state.capacity && ROUTE_CAPACITY_SOURCES[state.capacity.source];
  return {
    routeId: state.routeId,
    authoredDirection: AUTHORED_DIRECTIONS[state.directionAttribute] ?? null,
    directionChangeable: state.directionChangeable,
    currentDirection: toRouteDirection(state.currentDirection) ?? null,
    capacity:
      state.capacity && source ? { value: state.capacity.value, source } : null,
    closure: state.restriction?.closed
      ? {
          operatedBy: state.restriction.operatedBy,
          operatedAt: toISOString(state.restriction.operatedAt),
        }
      : null,
  };
}

function toDangerFlags(flag: ProtoDangerFlag): DangerFlag[] {
  const target = toFlowTarget(flag.target);
  return target && flag.active
    ? [
        {
          target,
          operatedBy: flag.operatedBy,
          operatedAt: toISOString(flag.operatedAt),
        },
      ]
    : [];
}

function toFlowCycle(cycle: ProtoFlowCycle | undefined): FlowCycle | null {
  if (!cycle) return null;
  return {
    verdict: FLOW_VERDICTS[cycle.verdict] ?? null,
    judgedAt: toISOString(cycle.judgedAt),
    triggerEvidences: cycle.triggerEvidences.flatMap(
      (e): FlowTriggerEvidence[] => {
        const source = FLOW_TRIGGER_SOURCES[e.source];
        if (!source) return [];
        return [
          {
            source,
            occurredAt: toISOString(e.occurredAt),
            target: toFlowTarget(e.target),
            metricValue: e.metricValue ?? null,
            thresholdValue: e.thresholdValue ?? null,
            durationMin: e.durationMin ?? null,
            queued: e.queued,
          },
        ];
      },
    ),
    fallbacks: cycle.fallbacks.flatMap((f): FlowFallback[] => {
      const kind = FLOW_FALLBACK_KINDS[f.kind];
      return kind
        ? [
            {
              kind,
              reason: f.reason,
              affectedTargets: [
                ...f.affectedPointIds.map(
                  (id): FlowTarget => ({ kind: "point", id }),
                ),
                ...f.affectedRouteIds.map(
                  (id): FlowTarget => ({ kind: "route", id }),
                ),
              ],
            },
          ]
        : [];
    }),
    reproductionError: cycle.reproductionError ?? null,
    proposals: toFlowProposals(cycle.proposals),
  };
}

const EVENT_STATUSES: Partial<Record<ProtoEventStatus, EventStatus>> = {
  [ProtoEventStatus.DRAFT]: "draft",
  [ProtoEventStatus.OPEN]: "open",
  [ProtoEventStatus.LOCKED]: "locked",
  [ProtoEventStatus.CLOSED]: "closed",
  [ProtoEventStatus.ARCHIVED]: "archived",
};

const PROTO_EVENT_STATUSES: Record<EventStatus, ProtoEventStatus> = {
  draft: ProtoEventStatus.DRAFT,
  open: ProtoEventStatus.OPEN,
  locked: ProtoEventStatus.LOCKED,
  closed: ProtoEventStatus.CLOSED,
  archived: ProtoEventStatus.ARCHIVED,
};

function toTenantEvent(event: Event | undefined): TenantEvent {
  const status = event && EVENT_STATUSES[event.status];
  if (!event || !status) {
    throw new Error(
      `unexpected event from tenant-management: ${event?.status}`,
    );
  }
  return {
    eventId: event.eventId,
    name: event.name,
    status,
    venueName: event.venueName || undefined,
    startsAt: event.startsAt && timestampDate(event.startsAt).toISOString(),
    endsAt: event.endsAt && timestampDate(event.endsAt).toISOString(),
  };
}

const eventDetailsInput = z.object({
  name: z.string().trim().min(1),
  venueName: z.string().trim().default(""),
  startsAt: z.date().optional(),
  endsAt: z.date().optional(),
});

function toEventDetails<T extends z.infer<typeof eventDetailsInput>>({
  startsAt,
  endsAt,
  ...rest
}: T) {
  return {
    ...rest,
    startsAt: startsAt && timestampFromDate(startsAt),
    endsAt: endsAt && timestampFromDate(endsAt),
  };
}

function transitionTenantEventStatus(
  eventId: string,
  to: ProtoEventStatus,
): Promise<TenantEvent> {
  return withEventLifecycle(eventId, async () => {
    if (to === ProtoEventStatus.ARCHIVED) {
      await requireArchivableEvent(eventId);
      await revokeCameraGrants(eventId);
      await revokeMachineSessionsForEvent(eventId);
      await deleteConnectionDelegationsForEvent(eventId);
    }
    const res = await tenantManagementClient.transitionEventStatus({
      eventId,
      to,
    });
    return toTenantEvent(res.event);
  });
}

const TENANT_ROLES: Partial<Record<Role, TenantRole>> = {
  [Role.OWNER]: "owner",
  [Role.STAFF]: "staff",
};

const PROTO_ROLES: Record<TenantRole, Role> = {
  owner: Role.OWNER,
  staff: Role.STAFF,
};

async function assignedEventIds(
  tenantId: string,
  userId: string,
): Promise<Set<string> | undefined> {
  try {
    const res = await relationAdminClient.listMemberships({
      filter: { case: "tenantId", value: tenantId },
    });
    const self = res.memberships.find((m) => m.userId === userId);
    return new Set(self?.eventRoles.map((role) => role.eventId));
  } catch {
    return undefined;
  }
}

function toTenantRole(role: Role): TenantRole {
  const known = TENANT_ROLES[role];
  if (!known) {
    throw new Error(`unexpected role from tenant-management: ${role}`);
  }
  return known;
}

function toTenantMember(membership: Membership | undefined): TenantMember {
  if (!membership) {
    throw new Error("tenant-management returned no membership");
  }
  return {
    userId: membership.userId,
    displayName: membership.displayName,
    role: toTenantRole(membership.tenantRole),
    joinedAt: toISOString(membership.joinedAt),
    eventRoles: membership.eventRoles.map((r) => ({
      eventId: r.eventId,
      role: toTenantRole(r.role),
    })),
  };
}

function toTenantInvitation(
  invitation: ProtoTenantInvitation | undefined,
): TenantInvitation {
  if (!invitation) {
    throw new Error("tenant-management returned no invitation");
  }
  return {
    invitationId: invitation.invitationId,
    displayName: invitation.displayName,
    expiresAt: toISOString(invitation.expiresAt),
  };
}

const memberInput = z.object({
  tenantId: publicId,
  userId: z.string().min(1),
});

const ELEMENT_KINDS: Partial<
  Record<ElementKind, GraphViolation["elementKind"]>
> = {
  [ElementKind.NODE]: "node",
  [ElementKind.GROUP]: "group",
  [ElementKind.EDGE]: "edge",
  [ElementKind.GATE]: "gate",
};

function toGraphViolations({ violations }: GraphViolations): GraphViolation[] {
  return violations.map((v) => ({
    kind: ViolationKind[v.kind] ?? "UNSPECIFIED",
    elementKind: ELEMENT_KINDS[v.elementKind] ?? null,
    elementId: v.elementId,
    relatedIds: v.relatedIds,
  }));
}

const ORPC_ERROR_CODES: Partial<Record<Code, string>> = {
  [Code.InvalidArgument]: "BAD_REQUEST",
  [Code.Unauthenticated]: "UNAUTHORIZED",
  [Code.FailedPrecondition]: "PRECONDITION_FAILED",
  [Code.NotFound]: "NOT_FOUND",
  [Code.AlreadyExists]: "CONFLICT",
  [Code.PermissionDenied]: "FORBIDDEN",
};

function toORPCError(err: unknown): unknown {
  if (!(err instanceof ConnectError)) return err;
  const code = ORPC_ERROR_CODES[err.code];
  return code ? new ORPCError(code) : err;
}

function toGraphViolationsError(err: unknown, code: Code): unknown {
  if (!(err instanceof ConnectError) || err.code !== code) {
    return toORPCError(err);
  }
  return new ORPCError(ORPC_ERROR_CODES[code] ?? "BAD_REQUEST", {
    data: {
      violations: err
        .findDetails(GraphViolationsSchema)
        .flatMap(toGraphViolations),
    },
  });
}

const placementRejection = (data: GraphPlacementRejection) =>
  new ORPCError("PRECONDITION_FAILED", { data });

async function rereadAfterFailedPrecondition(err: unknown, eventId: string) {
  if (!(err instanceof ConnectError) || err.code !== Code.FailedPrecondition) {
    return undefined;
  }
  return graphAuthoringClient.getGraph({ eventId }).catch(() => undefined);
}

async function linkRejectedError(
  err: unknown,
  eventId: string,
  element: LinkableElement,
  occupiedBy: "qrLocation" | "observationPoint",
) {
  const stored = await rereadAfterFailedPrecondition(err, eventId);
  if (!stored) return undefined;
  const occupants =
    occupiedBy === "qrLocation"
      ? stored.qrLocations
      : stored.observationPointMappings;
  if (hasAnchorOn(occupants, element)) {
    return placementRejection({ reason: occupiedBy, elements: [element] });
  }
  if (!isLinkable(stored.document, element)) {
    return placementRejection({ reason: "notLinkable", elements: [element] });
  }
  return undefined;
}

const qrLocationError = async (
  err: unknown,
  eventId: string,
  element: LinkableElement,
) =>
  (await linkRejectedError(err, eventId, element, "observationPoint")) ??
  toORPCError(err);

async function linkedElementRemovedError(
  err: unknown,
  eventId: string,
  document: GraphDocument,
) {
  const stored = await rereadAfterFailedPrecondition(err, eventId);
  if (!stored) return undefined;
  const elements = unlinkableElements(document, [
    ...stored.observationPointMappings,
    ...stored.qrLocations,
  ]);
  return elements.length > 0
    ? placementRejection({ reason: "linkedElementRemoved", elements })
    : undefined;
}

const toPlacedGraph = ({
  document,
  observationPointMappings,
}: GetGraphResponse): GraphData =>
  document
    ? withObservationPointPlacements(
        fromGraphDocument(document),
        placementsOf(observationPointMappings),
      )
    : { nodes: [], edges: [] };

function toGraphMeta({
  revisionId,
  draftRevisionId,
}: {
  revisionId: string;
  draftRevisionId: string;
}): GraphMeta {
  return { revisionId, draftRevisionId };
}

export type GuestCrowdLevel = "low" | "mid" | "high";

export interface GuestCrowd {
  id: string;
  name: string;
  level: GuestCrowdLevel;
  danger: boolean;
}

export interface GuestCrowdSnapshot {
  takenAt: string | null;
  crowd: GuestCrowd[];
}

export interface GuestQueueGate {
  pointId: string;
  name: string;
  recommended: boolean;
}

export interface GuestQueue {
  queueId: string;
  name: string;
  waitTimeMinutes: number;
  gates: GuestQueueGate[];
}

/** 案内マップエディタで保存した案内マップと、その階（グループ）の名前 */
export interface SavedGuideMap {
  layout: LocalizedGuideMapLayout;
  groupLabels: Record<string, LocalizedLabel>;
}

export interface GuestGuideMap {
  graph: GuestGuideMapGraph;
  layout: LocalizedGuideMapLayout;
  currentPointId?: string;
}

export interface GuestMessage {
  messageId: string;
  body: string;
  sentAt: string | null;
}

const PROTO_GUEST_COMPONENTS: Record<GuestPageComponent, GuestComponent> = {
  guideMap: GuestComponent.GUIDE_MAP,
  queues: GuestComponent.QUEUES,
  crowd: GuestComponent.CROWD,
  staffMessages: GuestComponent.STAFF_MESSAGES,
};

function toGuestPageComponents(
  components: GuestComponent[],
): GuestPageComponent[] {
  return components.flatMap(
    (c) =>
      GUEST_PAGE_COMPONENTS.find((p) => PROTO_GUEST_COMPONENTS[p] === c) ?? [],
  );
}

const eventPageComponentsInput = z
  .array(z.enum(GUEST_PAGE_COMPONENTS))
  .min(1)
  .refine((components) => new Set(components).size === components.length, {
    message: "each component may appear only once",
  });

const GUEST_CROWD_LEVELS: Partial<Record<CrowdLevel, GuestCrowdLevel>> = {
  [CrowdLevel.LOW]: "low",
  [CrowdLevel.MID]: "mid",
  [CrowdLevel.HIGH]: "high",
};

function toISOString(timestamp: Timestamp | undefined): string | null {
  return timestamp ? timestampDate(timestamp).toISOString() : null;
}

const guestContentInput = z.object({
  eventId: z.string().min(1),
  language: z.string(),
});

export interface FirestoreToken {
  customToken: string;
  expiresAt: Date;
}

export interface CameraConnection {
  sessionId: string;
  firestoreToken: string;
  expiresAt: Date;
}

function eventContext(eventId: string) {
  return { contextValues: createContextValues().set(eventIdKey, eventId) };
}

async function issueFirestoreToken(
  client: Client<typeof SignalingService>,
  eventId: string,
  pageEdgeDeviceId?: string,
): Promise<FirestoreToken> {
  const context = eventContext(eventId);
  if (pageEdgeDeviceId) {
    context.contextValues.set(pageEdgeDeviceIdKey, pageEdgeDeviceId);
  }
  const res = await client.issueFirestoreToken({}, context);
  if (!res.expiresAt) {
    throw new Error("IssueFirestoreToken returned no expires_at");
  }
  return {
    customToken: res.firebaseCustomToken,
    expiresAt: timestampDate(res.expiresAt),
  };
}

async function requestBoundCameraToken(
  eventId: string,
  tenantId: string,
  pageEdgeDeviceId: string,
  cameraEdgeId: string,
  sessionId: string,
  accessToken: string,
): Promise<FirestoreToken> {
  const res = await connectionSignalingClient.issueFirestoreToken(
    { edgeDeviceId: cameraEdgeId, sessionId },
    {
      contextValues: createContextValues()
        .set(eventIdKey, eventId)
        .set(tenantIdKey, tenantId)
        .set(pageEdgeDeviceIdKey, pageEdgeDeviceId)
        .set(connectionAccessTokenKey, accessToken),
    },
  );
  if (!res.expiresAt) {
    throw new Error("IssueFirestoreToken returned no expires_at");
  }
  return {
    customToken: res.firebaseCustomToken,
    expiresAt: timestampDate(res.expiresAt),
  };
}

async function observationDevices(eventId: string): Promise<EdgeDevice[]> {
  return observationMocking()
    ? sampleObservationDevicesWire
    : listEdgeDevices(eventId);
}

function pageCameras(
  devices: EdgeDevice[],
  pageEdgeDeviceId: string,
): { page: EdgeDevice; cameras: EdgeDevice[] } {
  const page = devices.find((d) => d.edgeDeviceId === pageEdgeDeviceId);
  if (!page) throw new ORPCError("NOT_FOUND");
  if (page.kind !== "observation_page") {
    throw new ORPCError("PRECONDITION_FAILED");
  }
  const cameraIds = new Set(
    page.cameraLinks.map((link) => link.cameraEdgeDeviceId),
  );
  return {
    page,
    cameras: devices.filter(
      (device) =>
        device.kind === "camera" && cameraIds.has(device.edgeDeviceId),
    ),
  };
}

async function pageDevicesForViewer({
  viewer,
  tenantId,
  eventId,
  pageEdgeDeviceId,
}: {
  viewer:
    | { type: "anonymous" }
    | { type: "staff"; userId: string; tenantId: string }
    | {
        type: "machine";
        userId: string;
        tenantId: string;
        eventId: string;
        edgeDeviceId: string;
      };
  tenantId: string;
  eventId: string;
  pageEdgeDeviceId: string;
}): Promise<EdgeDevice[]> {
  if (viewer.type === "anonymous") throw new ORPCError("UNAUTHORIZED");
  if (viewer.type === "staff") return observationDevices(eventId);
  if (viewer.eventId !== eventId || viewer.edgeDeviceId !== pageEdgeDeviceId) {
    throw new ORPCError("FORBIDDEN");
  }
  if (observationMocking()) return sampleObservationDevicesWire;
  const accessToken = await connectionEventAccess(
    tenantId,
    eventId,
    pageEdgeDeviceId,
  );
  const response = await listEdgeDevicesWithAccessToken(eventId, accessToken);
  return response.devices.map(toEdgeDevice);
}

function delegatedCamera(
  devices: EdgeDevice[],
  pageEdgeDeviceId: string,
  cameraEdgeId: string,
  viewer: Viewer,
  eventId: string,
): EdgeDevice {
  const page = devices.find((d) => d.edgeDeviceId === pageEdgeDeviceId);
  if (!page) {
    throw new ORPCError("NOT_FOUND");
  }
  if (page.kind !== "observation_page") {
    throw new ORPCError("PRECONDITION_FAILED");
  }

  const camera = devices.find((d) => d.edgeDeviceId === cameraEdgeId);
  if (!camera) {
    throw new ORPCError("NOT_FOUND");
  }
  if (camera.kind !== "camera") {
    throw new ORPCError("PRECONDITION_FAILED");
  }
  if (
    !page.cameraLinks.some((link) => link.cameraEdgeDeviceId === cameraEdgeId)
  ) {
    throw cameraNotDelegatedError(viewer, {
      eventId,
      pageEdgeDeviceId,
      cameraEdgeDeviceId: cameraEdgeId,
    });
  }
  return camera;
}

// フロント ↔ Next.js バックエンド間の oRPC ルータ。
// tolo-edge-bridge への Connect-RPC はこの層だけが叩く。
export const router = {
  graph: {
    getGraph: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<GraphData> => {
        try {
          return toPlacedGraph(await graphAuthoringClient.getGraph(input));
        } catch (err) {
          if (err instanceof ConnectError && err.code === Code.NotFound) {
            return { nodes: [], edges: [] };
          }
          throw err;
        }
      }),
    getGraphMeta: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<GraphMeta | null> => {
        try {
          const { meta } = await graphAuthoringClient.getGraph(input);
          return meta ? toGraphMeta(meta) : null;
        } catch (err) {
          if (err instanceof ConnectError && err.code === Code.NotFound) {
            return null;
          }
          throw toORPCError(err);
        }
      }),
    getPublishedGraph: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<GraphData> => {
        try {
          const res = await graphAuthoringClient.getPublishedGraph(input);
          return res.document
            ? fromGraphDocument(res.document)
            : { nodes: [], edges: [] };
        } catch (err) {
          if (err instanceof ConnectError && err.code === Code.NotFound) {
            return { nodes: [], edges: [] };
          }
          throw toORPCError(err);
        }
      }),
    saveGraph: os
      .input(z.object({ eventId: z.string().min(1), graph: graphDataSchema }))
      .handler(async ({ input }): Promise<GraphMeta> => {
        const document = toGraphDocument(input.graph);
        try {
          return toGraphMeta(
            await graphAuthoringClient.saveGraph({
              eventId: input.eventId,
              document,
            }),
          );
        } catch (err) {
          throw (
            (await linkedElementRemovedError(err, input.eventId, document)) ??
            toGraphViolationsError(err, Code.InvalidArgument)
          );
        }
      }),
    saveObservationPointLinks: os
      .input(
        z.object({
          eventId: z.string().min(1),
          links: observationPointLinksSchema,
        }),
      )
      .handler(async ({ input: { eventId, links } }): Promise<GraphMeta> => {
        try {
          const stored = await graphAuthoringClient.getGraph({ eventId });
          const plan = planObservationPointLinks(
            stored.observationPointMappings,
            links,
          );
          let { meta } = stored;
          for (const link of plan.map) {
            try {
              ({ meta } = await graphAuthoringClient.mapObservationPoint({
                eventId,
                mapping: toObservationPointMapping(link),
              }));
            } catch (err) {
              throw (
                (await linkRejectedError(
                  err,
                  eventId,
                  link.element,
                  "qrLocation",
                )) ?? err
              );
            }
          }
          for (const observationPointId of plan.unmap) {
            try {
              ({ meta } = await graphAuthoringClient.unmapObservationPoint({
                eventId,
                observationPointId,
              }));
            } catch (err) {
              if (!(err instanceof ConnectError && err.code === Code.NotFound))
                throw err;
            }
          }
          if (!meta) throw new Error("graph-authoring returned no graph meta");
          return toGraphMeta(meta);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    getQrLocations: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<QrLocationsSnapshot> => {
        try {
          const res = await graphAuthoringClient.getGraph(input);
          return {
            graph: toPlacedGraph(res),
            qrLocations: fromQrLocationMessages(res.qrLocations),
            meta: res.meta ? toGraphMeta(res.meta) : null,
          };
        } catch (err) {
          if (err instanceof ConnectError && err.code === Code.NotFound) {
            return {
              graph: { nodes: [], edges: [] },
              qrLocations: [],
              meta: null,
            };
          }
          throw toORPCError(err);
        }
      }),
    addQrLocation: os
      .input(qrLocationInputSchema.extend({ eventId: z.string().min(1) }))
      .handler(
        async ({ input: { eventId, name, kind, element } }): Promise<void> => {
          try {
            await graphAuthoringClient.addQrLocation({
              eventId,
              qrLocation: { name, kind, anchor: anchorOn(element) },
            });
          } catch (err) {
            throw await qrLocationError(err, eventId, element);
          }
        },
      ),
    updateQrLocation: os
      .input(
        qrLocationInputSchema.extend({
          eventId: z.string().min(1),
          qrLocationId: z.string().min(1),
        }),
      )
      .handler(
        async ({
          input: { eventId, qrLocationId, name, kind, element },
        }): Promise<void> => {
          try {
            const { qrLocations } = await graphAuthoringClient.getGraph({
              eventId,
            });
            const stored = qrLocations.find(
              (q) => q.qrLocationId === qrLocationId,
            );
            await graphAuthoringClient.updateQrLocation({
              eventId,
              qrLocation: {
                qrLocationId,
                name,
                kind,
                anchor: anchorOn(element, stored),
              },
            });
          } catch (err) {
            throw await qrLocationError(err, eventId, element);
          }
        },
      ),
    removeQrLocation: os
      .input(
        z.object({
          eventId: z.string().min(1),
          qrLocationId: z.string().min(1),
        }),
      )
      .handler(async ({ input }): Promise<void> => {
        try {
          await graphAuthoringClient.removeQrLocation(input);
        } catch (err) {
          if (err instanceof ConnectError && err.code === Code.NotFound) return;
          throw toORPCError(err);
        }
      }),
    publishRevision: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<GraphMeta> => {
        try {
          return toGraphMeta(await graphAuthoringClient.publishRevision(input));
        } catch (err) {
          throw toGraphViolationsError(err, Code.FailedPrecondition);
        }
      }),
    getGuideMapLayout: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<SavedGuideMap> => {
        try {
          // 案内マップはグラフと一緒に返る。階の名前はグラフのグループ名を使う
          const res = await graphAuthoringClient.getGraph(input);
          const graph = res.document
            ? fromGraphDocument(res.document)
            : { nodes: [], edges: [] };
          return {
            layout: fromGuideMapLayoutMessage(res.guideMapLayout),
            groupLabels: Object.fromEntries(
              graph.nodes
                .filter((n) => n.type === "graphGroup")
                .map((n) => [n.id, n.data.labels]),
            ),
          };
        } catch (err) {
          // まだ一度も保存していないイベントは、空の案内マップにする
          if (err instanceof ConnectError && err.code === Code.NotFound) {
            return {
              layout: fromGuideMapLayoutMessage(undefined),
              groupLabels: {},
            };
          }
          throw toORPCError(err);
        }
      }),
    saveGuideMapLayout: os
      .input(
        z.object({
          eventId: z.string().min(1),
          layout: guideMapLayoutSchema,
        }),
      )
      .handler(async ({ input }): Promise<void> => {
        try {
          await graphAuthoringClient.saveGuideMapLayout({
            eventId: input.eventId,
            guideMapLayout: toGuideMapLayoutMessage(input.layout),
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
  },
  tenant: {
    register: os
      .input(
        z.object({
          name: z.string().trim().min(1),
          subdomain: z.string().trim().min(1),
          ownerDisplayName: displayName,
        }),
      )
      .handler(async ({ input }): Promise<RegisterTenantResult> => {
        if (isSingleOrigin()) {
          throw new ORPCError("NOT_FOUND");
        }
        const start = async () => {
          const started =
            await tenantRegistrationClient.startTenantRegistration({
              name: input.name,
              contractPlan: "standard",
            });
          if (!started.tenant) {
            throw new Error("StartTenantRegistration returned no tenant");
          }
          return {
            tenantId: started.tenant.tenantId,
            ownershipClaimToken: started.ownershipClaimToken,
            expiresAt: started.expiresAt
              ? timestampDate(started.expiresAt)
              : new Date(Date.now() + 60 * 60 * 1000),
          };
        };
        try {
          if (!authMockingEnabled()) {
            const next = await prepareOnboarding(
              {
                name: input.name,
                subdomain: input.subdomain,
                displayName: input.ownerDisplayName,
              },
              start,
            );
            return { type: "authorize", next };
          }
          const started = await start();
          const subdomain = await claimTenantOwnership(
            {
              tenantId: started.tenantId,
              ownershipClaimToken: started.ownershipClaimToken,
              subdomain: input.subdomain,
              displayName: input.ownerDisplayName,
            },
            await getRegistrationToken(),
          );
          return { type: "created", subdomain };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    listEvents: os
      .input(
        z.object({
          tenantId: publicId,
          includeArchived: z.boolean().default(false),
        }),
      )
      .handler(
        async ({
          input,
          context: { viewer },
        }): Promise<{ events: TenantEvent[] }> => {
          await requireCurrentTenant(input.tenantId);
          try {
            const [res, assigned] = await Promise.all([
              tenantManagementClient.listEvents(input),
              viewer.type === "staff"
                ? assignedEventIds(input.tenantId, viewer.userId)
                : undefined,
            ]);
            return {
              events: res.events.map((event) => ({
                ...toTenantEvent(event),
                assigned: assigned?.has(event.eventId) ?? true,
              })),
            };
          } catch (err) {
            throw toORPCError(err);
          }
        },
      ),
    createEvent: os
      .input(eventDetailsInput.extend({ tenantId: publicId }))
      .handler(async ({ input }): Promise<TenantEvent> => {
        await requireCurrentTenant(input.tenantId);
        try {
          const res = await tenantManagementClient.createEvent(
            toEventDetails(input),
          );
          return toTenantEvent(res.event);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    updateEvent: os
      .input(eventDetailsInput.extend({ eventId: publicId }))
      .handler(async ({ input }): Promise<TenantEvent> => {
        try {
          const res = await tenantManagementClient.updateEvent(
            toEventDetails(input),
          );
          return toTenantEvent(res.event);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    transitionEventStatus: os
      .input(z.object({ eventId: publicId, to: z.enum(EVENT_STATUS_VALUES) }))
      .handler(async ({ input }): Promise<TenantEvent> => {
        try {
          return await transitionTenantEventStatus(
            input.eventId,
            PROTO_EVENT_STATUSES[input.to],
          );
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    archiveEvent: os
      .input(z.object({ eventId: publicId }))
      .handler(async ({ input }): Promise<TenantEvent> => {
        try {
          return await transitionTenantEventStatus(
            input.eventId,
            ProtoEventStatus.ARCHIVED,
          );
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    restoreEvent: os
      .input(z.object({ eventId: publicId }))
      .handler(async ({ input }): Promise<TenantEvent> => {
        try {
          return await transitionTenantEventStatus(
            input.eventId,
            ProtoEventStatus.CLOSED,
          );
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    listMembers: readTenantMembers
      .input(z.object({ tenantId: publicId }))
      .handler(async ({ input }): Promise<{ members: TenantMember[] }> => {
        await requireCurrentTenant(input.tenantId);
        try {
          const res = await relationAdminClient.listMemberships({
            filter: { case: "tenantId", value: input.tenantId },
          });
          return { members: res.memberships.map(toTenantMember) };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    changeMemberRole: manageTenantMembers
      .input(memberInput.extend({ role: z.enum(["owner", "staff"]) }))
      .handler(async ({ input }): Promise<TenantMember> => {
        await requireCurrentTenant(input.tenantId);
        try {
          const res = await relationAdminClient.changeTenantRole({
            tenantId: input.tenantId,
            userId: input.userId,
            tenantRole: PROTO_ROLES[input.role],
          });
          return toTenantMember(res.membership);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    removeMember: manageTenantMembers
      .input(memberInput)
      .handler(async ({ input }): Promise<void> => {
        await requireCurrentTenant(input.tenantId);
        try {
          await relationAdminClient.revokeRole({
            userId: input.userId,
            scope: { case: "tenantId", value: input.tenantId },
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    grantEventRole: manageTenantMembers
      .input(
        z.object({
          eventId: publicId,
          userId: z.string().min(1),
          role: z.enum(["owner", "staff"]),
        }),
      )
      .handler(async ({ input }): Promise<TenantMember> => {
        try {
          const res = await relationAdminClient.grantEventRole({
            eventId: input.eventId,
            userId: input.userId,
            role: PROTO_ROLES[input.role],
          });
          return toTenantMember(res.membership);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    assignSelfToEvent: manageTenantMembers
      .input(z.object({ eventId: publicId }))
      .handler(async ({ input, context: { userId } }): Promise<void> => {
        try {
          await relationAdminClient.grantEventRole({
            eventId: input.eventId,
            userId,
            role: Role.OWNER,
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    revokeEventRole: manageTenantMembers
      .input(z.object({ eventId: publicId, userId: z.string().min(1) }))
      .handler(async ({ input }): Promise<void> => {
        try {
          await relationAdminClient.revokeRole({
            userId: input.userId,
            scope: { case: "eventId", value: input.eventId },
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    listInvitations: manageTenantMembers
      .input(z.object({ tenantId: publicId }))
      .handler(
        async ({ input }): Promise<{ invitations: TenantInvitation[] }> => {
          await requireCurrentTenant(input.tenantId);
          try {
            const res = await relationAdminClient.listTenantInvitations(input);
            return { invitations: res.invitations.map(toTenantInvitation) };
          } catch (err) {
            throw toORPCError(err);
          }
        },
      ),
    createInvitation: manageTenantMembers
      .input(z.object({ tenantId: publicId, displayName }))
      .handler(async ({ input }): Promise<CreatedInvitation> => {
        await requireCurrentTenant(input.tenantId);
        try {
          const res = await relationAdminClient.createTenantInvitation({
            tenantId: input.tenantId,
            tenantRole: Role.STAFF,
            displayName: input.displayName,
          });
          return {
            invitation: toTenantInvitation(res.invitation),
            invitationToken: res.invitationToken,
          };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    acceptInvitation: os.handler(async (): Promise<{ next: string }> => {
      const invitationToken = await pendingInvitationToken();
      const tenantId = await requestTenantId();
      if (!invitationToken || !tenantId) throw new ORPCError("NOT_FOUND");
      if (!authMockingEnabled()) return { next: "/auth/join" };
      const registrationToken = await getRegistrationToken();
      try {
        await relationRegistrationClient.acceptTenantInvitation(
          { tenantId, invitationToken },
          { headers: { Authorization: `Bearer ${registrationToken}` } },
        );
      } catch (err) {
        if (err instanceof ConnectError && err.code === Code.PermissionDenied) {
          throw new ORPCError("FORBIDDEN");
        }
        throw toORPCError(err);
      }
      await forgetInvitation();
      return { next: "/management" };
    }),
    revokeInvitation: manageTenantMembers
      .input(z.object({ tenantId: publicId, invitationId: z.string().min(1) }))
      .handler(async ({ input }): Promise<void> => {
        await requireCurrentTenant(input.tenantId);
        try {
          await relationAdminClient.revokeTenantInvitation(input);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
  },
  guest: {
    openGuestPage: os
      .input(
        z.object({
          eventId: z.string().min(1),
          qrLocationId: z.string(),
          sessionId: z.string(),
        }),
      )
      .handler(
        async ({
          input,
        }): Promise<{
          components: GuestPageComponent[];
          eventName?: string;
        }> => {
          try {
            const res = await guestPageClient.openGuestPage(input);
            return {
              components: toGuestPageComponents(res.components),
              eventName: res.eventName,
            };
          } catch (err) {
            throw toORPCError(err);
          }
        },
      ),
    getEventPageComponents: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(
        async ({ input }): Promise<{ components: GuestPageComponent[] }> => {
          try {
            const res = await guestSettingsClient.getGuestSettings(input);
            return {
              components: toGuestPageComponents(res.eventPageComponents),
            };
          } catch (err) {
            throw toORPCError(err);
          }
        },
      ),
    updateEventPageComponents: os
      .input(
        z.object({
          eventId: z.string().min(1),
          components: eventPageComponentsInput,
        }),
      )
      .handler(
        async ({
          input: { eventId, components },
        }): Promise<{ components: GuestPageComponent[] }> => {
          try {
            const current = await guestSettingsClient.getGuestSettings({
              eventId,
            });
            const res = await guestSettingsClient.updateGuestSettings({
              eventId,
              pageCompositions: current.pageCompositions,
              eventPageComponents: components.map(
                (c) => PROTO_GUEST_COMPONENTS[c],
              ),
            });
            return {
              components: toGuestPageComponents(res.eventPageComponents),
            };
          } catch (err) {
            throw toORPCError(err);
          }
        },
      ),
    listIssuedUrls: os.input(z.object({ eventId: z.string().min(1) })).handler(
      async ({
        input,
      }): Promise<{
        issuedUrls: { qrLocationId: string; path: string }[];
      }> => {
        try {
          const res = await guestSettingsClient.listIssuedUrls(input);
          return {
            issuedUrls: res.issuedUrls.map(({ qrLocationId, path }) => ({
              qrLocationId,
              path,
            })),
          };
        } catch (err) {
          throw toORPCError(err);
        }
      },
    ),
    getCrowd: os
      .input(guestContentInput)
      .handler(async ({ input }): Promise<GuestCrowdSnapshot> => {
        try {
          const res = await guestPageClient.getCrowd(input);
          return {
            takenAt: toISOString(res.takenAt),
            crowd: res.crowd.flatMap((c) => {
              const level = GUEST_CROWD_LEVELS[c.level];
              if (!level || !c.target.case) return [];
              return [
                {
                  id: `${c.target.case}:${c.target.value}`,
                  name: c.displayName,
                  level,
                  danger: c.danger,
                },
              ];
            }),
          };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    getGuideMap: os
      .input(
        z.object({
          eventId: z.string().min(1),
          qrLocationId: z.string().optional(),
        }),
      )
      .handler(async ({ input }): Promise<GuestGuideMap> => {
        try {
          return fromGuideMapResponse(
            await guestPageClient.getGuideMap({
              eventId: input.eventId,
              qrLocationId: input.qrLocationId ?? "",
            }),
          );
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    getQueues: os
      .input(guestContentInput)
      .handler(async ({ input }): Promise<{ queues: GuestQueue[] }> => {
        try {
          const res = await guestPageClient.getQueues(input);
          return {
            queues: res.queues.map((q) => ({
              queueId: q.queueId,
              name: q.displayName,
              waitTimeMinutes: q.waitTimeMinutes,
              gates: q.gates.map((g) => ({
                pointId: g.pointId,
                name: g.displayName,
                recommended: g.recommended,
              })),
            })),
          };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    listGuestMessages: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<{ messages: GuestMessage[] }> => {
        try {
          const res = await guestPageClient.listGuestMessages(input);
          return {
            messages: res.messages.map((m) => ({
              messageId: m.messageId,
              body: m.body,
              sentAt: toISOString(m.sentAt),
            })),
          };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
  },
  signaling: {
    // edge への接続を要求する。tolo-edge-bridge が Firestore にセッションを作成し session_id を返す。
    requestConnection: os
      .input(
        z.object({ eventId: z.string().min(1), edgeId: z.string().min(1) }),
      )
      .handler(async ({ input }): Promise<{ sessionId: string }> => {
        const res = await consoleSignalingClient.requestConnection(
          { edgeDeviceId: input.edgeId },
          eventContext(input.eventId),
        );
        return { sessionId: res.sessionId };
      }),
    // 観測ページが委任されたカメラへ接続する。ページ自身の edge 端末と
    // cameraLinks を確かめ、Edge Bridge にはカメラの edge_device_id だけを渡す。
    // ブラウザへ返すのはセッションに束縛した Firebase カスタムトークンだけ。
    requestCameraConnection: os
      .input(cameraConnectionInput)
      .handler(async ({ input }): Promise<CameraConnection> => {
        try {
          const tenantId = await requestTenantId();
          if (!tenantId) throw new ORPCError("UNAUTHORIZED");
          const viewer = await getViewer();
          const errorContext = {
            eventId: input.eventId,
            pageEdgeDeviceId: input.pageEdgeDeviceId,
            cameraEdgeDeviceId: input.cameraEdgeId,
          };
          let devices: EdgeDevice[];
          try {
            devices = await pageDevicesForViewer({
              viewer,
              tenantId,
              eventId: input.eventId,
              pageEdgeDeviceId: input.pageEdgeDeviceId,
            });
          } catch (err) {
            throw asConnectionAuthorizationRequiredError(
              err,
              viewer,
              errorContext,
            );
          }
          delegatedCamera(
            devices,
            input.pageEdgeDeviceId,
            input.cameraEdgeId,
            viewer,
            input.eventId,
          );
          try {
            return await withCameraConnectionAuthorization(
              tenantId,
              input.eventId,
              input.pageEdgeDeviceId,
              input.cameraEdgeId,
              async (accessToken) => {
                const context = {
                  contextValues: createContextValues()
                    .set(eventIdKey, input.eventId)
                    .set(tenantIdKey, tenantId)
                    .set(pageEdgeDeviceIdKey, input.pageEdgeDeviceId)
                    .set(connectionAccessTokenKey, accessToken),
                };
                const res = await connectionSignalingClient.requestConnection(
                  { edgeDeviceId: input.cameraEdgeId },
                  context,
                );
                const token = await requestBoundCameraToken(
                  input.eventId,
                  tenantId,
                  input.pageEdgeDeviceId,
                  input.cameraEdgeId,
                  res.sessionId,
                  accessToken,
                );
                return {
                  sessionId: res.sessionId,
                  firestoreToken: token.customToken,
                  expiresAt: token.expiresAt,
                };
              },
            );
          } catch (err) {
            throw asConnectionAuthorizationRequiredError(
              err,
              viewer,
              errorContext,
            );
          }
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    issueConsoleFirestoreToken: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(({ input }) =>
        issueFirestoreToken(consoleSignalingClient, input.eventId),
      ),
    issueEdgeFirestoreToken: os
      .input(
        z.object({
          eventId: z.string().min(1),
          edgeDeviceId: z.string().min(1),
        }),
      )
      .handler(({ input }) =>
        issueFirestoreToken(
          edgeSignalingClient,
          input.eventId,
          input.edgeDeviceId,
        ),
      ),
  },
  camera: {
    listDelegatedCameras: os
      .input(
        z.object({
          eventId: z.string().min(1),
          pageEdgeDeviceId: publicId,
        }),
      )
      .handler(async ({ input }): Promise<{ cameras: DelegatedCamera[] }> => {
        try {
          const tenantId = await requestTenantId();
          if (!tenantId) throw new ORPCError("UNAUTHORIZED");
          const viewer = await getViewer();
          const errorContext = {
            eventId: input.eventId,
            pageEdgeDeviceId: input.pageEdgeDeviceId,
          };
          let devices: EdgeDevice[];
          try {
            devices = await pageDevicesForViewer({
              viewer,
              tenantId,
              eventId: input.eventId,
              pageEdgeDeviceId: input.pageEdgeDeviceId,
            });
          } catch (err) {
            throw asConnectionAuthorizationRequiredError(
              err,
              viewer,
              errorContext,
            );
          }
          const { cameras } = pageCameras(devices, input.pageEdgeDeviceId);
          let delegatedCameraIds: string[] | null | undefined = [];
          if (cameras.length > 0) {
            delegatedCameraIds = await connectionDelegationCameraIds(
              tenantId,
              input.eventId,
              input.pageEdgeDeviceId,
            );
            if (delegatedCameraIds === null) {
              throw connectionAuthorizationRequiredError(viewer, errorContext);
            }
          }
          return {
            cameras: cameras.map((camera) => ({
              ...camera,
              connectionAuthorized:
                delegatedCameraIds?.includes(camera.edgeDeviceId) ?? true,
            })),
          };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    approveDeviceAuthorization: os
      .input(
        z.object({
          eventId: z.string().min(1),
          edgeDeviceId: publicId,
          userCode: z.string().trim().min(1).max(64),
          reapproval: z.boolean().optional(),
        }),
      )
      .handler(async ({ input }): Promise<void> => {
        try {
          await withEventLifecycle(input.eventId, async () => {
            await requireApprovableEvent(input.eventId);
            await requireEventCamera(input.eventId, input.edgeDeviceId);
            await approveDeviceAuthorization(input, {
              reapproval: input.reapproval === true,
            });
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    revokeDeviceAuthorization: os
      .input(edgeDeviceInput)
      .handler(async ({ input }): Promise<void> => {
        try {
          await withEventLifecycle(input.eventId, async () => {
            await requireEventCamera(input.eventId, input.edgeDeviceId);
            await revokeDeviceAuthorization(input, { permanent: true });
            await deleteConnectionDelegationsForCamera(
              input.eventId,
              input.edgeDeviceId,
            );
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    stopDeviceAuthorization: os
      .input(edgeDeviceInput)
      .handler(async ({ input }): Promise<void> => {
        try {
          await withEventLifecycle(input.eventId, async () => {
            await requireEventCamera(input.eventId, input.edgeDeviceId);
            await revokeDeviceAuthorization(input, { permanent: false });
            await deleteConnectionDelegationsForCamera(
              input.eventId,
              input.edgeDeviceId,
            );
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    provisioningDefaults: os.handler(
      async (): Promise<CameraProvisioningDefaults> => provisioningDefaults(),
    ),
  },
  observation: {
    listEdgeDevices: os.input(z.object({ eventId: z.string().min(1) })).handler(
      async ({ input }): Promise<{ devices: EdgeDevice[] }> => ({
        devices: observationMocking()
          ? sampleObservationDevicesWire
          : await withCameraAuthorizationStates(
              input.eventId,
              await listEdgeDevices(input.eventId),
            ),
      }),
    ),
    registerEdgeDevice: os
      .input(registerEdgeDeviceInput)
      .handler(async ({ input }): Promise<RegisteredEdgeDevice> => {
        if (observationMocking()) {
          return registeredEdgeDeviceWire(input);
        }
        try {
          return await withEventLifecycle(input.eventId, async () => {
            await requireApprovableEvent(input.eventId);
            const res = await consoleEdgeDeviceClient.registerEdgeDevice({
              eventId: input.eventId,
              name: input.name,
              kind: PROTO_EDGE_DEVICE_KINDS[input.kind],
              linkedObservationPageEdgeDeviceId:
                input.linkedObservationPageEdgeDeviceId ?? "",
            });
            if (!res.device) {
              throw new Error("RegisterEdgeDevice returned no device");
            }
            if (input.kind === "camera") {
              try {
                const pageEdgeDeviceId =
                  input.linkedObservationPageEdgeDeviceId;
                if (pageEdgeDeviceId) {
                  await addCameraToConnectionDelegation(
                    input.eventId,
                    pageEdgeDeviceId,
                    res.device.edgeDeviceId,
                  );
                }
              } catch (error) {
                console.error(
                  "failed to add the camera to the connection delegation",
                  error,
                );
              }
            }
            return {
              device: toEdgeDevice(res.device),
              observationPagePath: res.observationPagePath,
            };
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    unregisterEdgeDevice: os
      .input(edgeDeviceInput)
      .handler(async ({ input }): Promise<void> => {
        if (observationMocking()) {
          return;
        }
        try {
          await withEventLifecycle(input.eventId, async () => {
            const device = (await listEdgeDevices(input.eventId)).find(
              (d) => d.edgeDeviceId === input.edgeDeviceId,
            );
            if (device?.kind === "camera") {
              await revokeDeviceAuthorization(input, { permanent: true });
              await deleteConnectionDelegationsForCamera(
                input.eventId,
                input.edgeDeviceId,
              );
            } else {
              await deleteConnectionDelegationsForPage(
                input.eventId,
                input.edgeDeviceId,
              );
            }
            await revokeMachineSessionsForEdge(
              input.eventId,
              input.edgeDeviceId,
            );
            await consoleEdgeDeviceClient.unregisterEdgeDevice(input);
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    listObservationPoints: os
      .input(edgeDeviceInput)
      .handler(
        async ({
          input,
        }): Promise<{ observationPoints: ObservationPoint[] }> => {
          input = await observationDeviceForViewer(input);
          if (observationMocking()) {
            const device = sampleObservationDevicesWire.find(
              (d) => d.edgeDeviceId === input.edgeDeviceId,
            );
            return { observationPoints: device?.observationPoints ?? [] };
          }
          try {
            const res =
              await edgeEdgeDeviceClient.listEdgeDeviceObservationPoints(input);
            return {
              observationPoints: res.observationPoints.map(toObservationPoint),
            };
          } catch (err) {
            throw toORPCError(err);
          }
        },
      ),
    addObservationPoint: os
      .input(edgeDeviceInput.extend({ name: displayName }))
      .handler(async ({ input }): Promise<{ point: ObservationPoint }> => {
        input = await observationDeviceForViewer(input);
        if (observationMocking()) {
          const device = sampleObservationDevicesWire.find(
            (d) => d.edgeDeviceId === input.edgeDeviceId,
          );
          if (!device) throw new ORPCError("NOT_FOUND");
          if (device.observationPoints.some((p) => p.name === input.name)) {
            throw new ORPCError("CONFLICT");
          }
          return { point: mockObservationPoint(input.name) };
        }
        try {
          const res = await edgeEdgeDeviceClient.addObservationPoint(input);
          if (!res.point) {
            throw new Error("AddObservationPoint returned no point");
          }
          return { point: toObservationPoint(res.point) };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    getFlowDiagnostics: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<FlowDiagnostics> => {
        if (observationMocking()) {
          return {
            flowElementStates: [],
            flowWarnings: [],
            latestCycle: null,
            lastOptimizedCycle: null,
            routeControls: [],
            dangerFlags: [],
          };
        }
        try {
          const res = await consoleStatusQueryClient.getEventOverview(input);
          const overview = res.overview;
          return {
            flowElementStates: (overview?.flowElementStates ?? []).flatMap(
              toFlowElementStates,
            ),
            flowWarnings: (overview?.flowWarnings ?? []).flatMap(
              (w): FlowWarning[] => {
                const code = FLOW_WARNING_CODES[w.code];
                return code ? [{ code, context: { ...w.context } }] : [];
              },
            ),
            latestCycle: toFlowCycle(overview?.latestFlowCycle),
            lastOptimizedCycle: toFlowCycle(overview?.lastOptimizedFlowCycle),
            routeControls: (overview?.routeControls ?? []).map(toRouteControl),
            dangerFlags: (overview?.dangerFlags ?? []).flatMap(toDangerFlags),
          };
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    setRouteDirection: os
      .input(
        z.object({
          eventId: z.string().min(1),
          routeId: z.string().min(1),
          direction: z.enum(ROUTE_DIRECTIONS),
        }),
      )
      .handler(async ({ input }): Promise<void> => {
        if (observationMocking()) return;
        try {
          await consoleManualInterventionClient.setRouteDirection({
            eventId: input.eventId,
            routeId: input.routeId,
            direction: PROTO_ROUTE_DIRECTIONS[input.direction],
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    setRouteRestriction: os
      .input(
        z.object({
          eventId: z.string().min(1),
          routeId: z.string().min(1),
          closed: z.boolean(),
        }),
      )
      .handler(async ({ input }): Promise<void> => {
        if (observationMocking()) return;
        try {
          await consoleManualInterventionClient.setRouteRestriction(input);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    toggleDangerFlag: os
      .input(
        z.object({
          eventId: z.string().min(1),
          target: z.object({
            kind: z.enum(["point", "route"]),
            id: z.string().min(1),
          }),
          active: z.boolean(),
        }),
      )
      .handler(async ({ input }): Promise<void> => {
        if (observationMocking()) return;
        try {
          await consoleManualInterventionClient.toggleDangerFlag({
            eventId: input.eventId,
            flag: {
              target: {
                case: input.target.kind === "point" ? "pointId" : "routeId",
                value: input.target.id,
              },
              active: input.active,
            },
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    getSettings: os
      .input(z.object({ eventId: z.string().min(1) }))
      .handler(async ({ input }): Promise<ObservationSettings> => {
        if (observationMocking()) {
          return UNSET_OBSERVATION_SETTINGS;
        }
        try {
          const res =
            await consoleObservationSettingsClient.getObservationSettings(
              input,
            );
          return toObservationSettings(res.settings);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    updateSettings: os
      .input(
        z.object({
          eventId: z.string().min(1),
          historyWindowDays: z.int32().min(1),
          eventType: z.enum(EVENT_TYPES),
          restrictionProposalsEnabled: z.boolean(),
        }),
      )
      .handler(
        async ({
          input: {
            eventId,
            historyWindowDays,
            eventType,
            restrictionProposalsEnabled,
          },
        }): Promise<ObservationSettings> => {
          if (observationMocking()) {
            return {
              historyWindowDays,
              eventType,
              restrictionProposalsEnabled,
            };
          }
          try {
            const res =
              await consoleObservationSettingsClient.updateObservationSettings({
                eventId,
                settings: {
                  historyWindowDays,
                  eventType: PROTO_EVENT_TYPES[eventType],
                  restrictionProposalsEnabled,
                },
              });
            return toObservationSettings(res.settings);
          } catch (err) {
            throw toORPCError(err);
          }
        },
      ),
    heartbeat: os
      .input(
        edgeDeviceInput.extend({
          activeObservationPointIds: z.array(publicId),
        }),
      )
      .handler(async ({ input }): Promise<void> => {
        input = await observationDeviceForViewer(input);
        if (observationMocking()) {
          return;
        }
        try {
          await edgeEdgeDeviceClient.heartbeat(input);
        } catch (err) {
          throw toORPCError(err);
        }
      }),
    reportMeasurements: os
      .input(
        edgeDeviceInput.extend({
          measurements: z.array(
            z.object({
              observationPointId: publicId,
              windowStart: z.coerce.date(),
              windowEnd: z.coerce.date(),
              countIn: z.number().int().nonnegative(),
              countOut: z.number().int().nonnegative(),
              meanDetectedPeople: z.number().nonnegative().finite().optional(),
            }),
          ),
        }),
      )
      .handler(async ({ input }): Promise<void> => {
        input = await observationDeviceForViewer(input);
        if (observationMocking()) {
          return;
        }
        try {
          await edgeMeasurementIngestClient.reportMeasurements({
            eventId: input.eventId,
            edgeDeviceId: input.edgeDeviceId,
            measurements: input.measurements.map((m) => ({
              ...m,
              windowStart: timestampFromDate(m.windowStart),
              windowEnd: timestampFromDate(m.windowEnd),
              source: MeasurementSource.EDGE,
            })),
          });
        } catch (err) {
          throw toORPCError(err);
        }
      }),
  },
};

for (const procedure of [
  router.observation.heartbeat,
  router.observation.reportMeasurements,
  router.observation.listObservationPoints,
  router.observation.addObservationPoint,
  router.camera.listDelegatedCameras,
  router.signaling.requestCameraConnection,
  router.signaling.issueEdgeFirestoreToken,
]) {
  MACHINE_ALLOWED_PROCEDURES.add(procedure);
}
