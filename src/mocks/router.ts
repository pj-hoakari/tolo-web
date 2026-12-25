import type { CommonORPCErrorCode } from "@orpc/client";
import { ORPCError, os } from "@orpc/server";
import { z } from "zod";
import type {
  DangerFlag,
  FlowCycle,
  FlowDiagnostics,
  FlowElementState,
  FlowWarning,
  RouteControl,
} from "@/features/flowState/type";
import {
  type GraphMeta,
  type GraphPlacementRejection,
  type GraphViolation,
  graphDataSchema,
  type LinkableElement,
  observationPointLinksSchema,
  type QrLocation,
  type QrLocationsSnapshot,
  qrLocationInputSchema,
} from "@/features/graph/graphDataSchema";
import { PLACEHOLDER_GRAPH } from "@/features/graph/placeholderGraph";
import { guideMapLayoutSchema } from "@/features/guest/info/guideMapLayoutSchema";
import {
  DEFAULT_GUEST_PAGE_COMPONENTS,
  GUEST_PAGE_COMPONENTS,
  type GuestPageComponent,
} from "@/features/guest/pageComponents";
import {
  ARCHIVABLE_STATUSES,
  EVENT_STATUS_TRANSITIONS,
  EVENT_STATUSES,
  RESTORABLE_STATUSES,
  type TenantEvent,
} from "@/features/tenant/management/events/type";
import type { GraphData } from "@/features/tenant/management/graph/type";
import {
  observationPointPlacements,
  withObservationPointPlacements,
} from "@/features/tenant/management/graph/utils/observationPoints";
import type {
  CreatedInvitation,
  TenantInvitation,
  TenantMember,
} from "@/features/tenant/management/members/type";
import {
  EVENT_TYPES,
  type ObservationSettings,
  UNSET_OBSERVATION_SETTINGS,
} from "@/features/tenant/management/settings/type";
import type {
  CameraAuthorizationState,
  CameraConnection,
  CameraProvisioningDefaults,
  EdgeDevice,
  FirestoreToken,
  GuestCrowdSnapshot,
  GuestGuideMap,
  GuestMessage,
  GuestQueue,
  RegisteredEdgeDevice,
  RegisterTenantResult,
  SavedGuideMap,
} from "@/server/router";
import {
  mockObservationPoint,
  registeredEdgeDeviceWire,
  sampleObservationDevicesWire,
} from "./fixtures/edges";
import {
  sampleGuestCrowd,
  sampleGuestMessages,
  sampleGuestQueues,
  sampleGuideMap,
  sampleSavedGuideMap,
} from "./fixtures/guest";

/** tenant.listEvents の既定のイベント一覧 */
export const DEFAULT_MOCK_EVENTS: readonly TenantEvent[] = [
  { eventId: "0000000000000001", name: "Event A", status: "draft" },
  { eventId: "0000000000000002", name: "Event B", status: "open" },
  { eventId: "0000000000000003", name: "Event C", status: "locked" },
  { eventId: "0000000000000004", name: "Event D", status: "closed" },
  { eventId: "0000000000000005", name: "Event E", status: "archived" },
];

export type MockObservationPointLinks = Record<
  string,
  Record<string, LinkableElement>
>;

export type MockRouterOverrides = {
  /** observation.listEdgeDevices が返すエッジ端末一覧（未指定なら sampleEdgeDevicesWire） */
  devices?: EdgeDevice[];
  /** observation.listEdgeDevices を失敗させる（status: error の確認用） */
  devicesError?: boolean;
  /** camera.approveDeviceAuthorization が呼ばれたときの記録用フック */
  approveDeviceAuthorization?: (input: {
    eventId: string;
    edgeDeviceId: string;
    userCode: string;
    reapproval?: boolean;
  }) => void | Promise<void>;
  registerEdgeDeviceError?: CommonORPCErrorCode;
  unregisterEdgeDeviceError?: CommonORPCErrorCode;
  listObservationPointsError?: CommonORPCErrorCode;
  addObservationPointError?: CommonORPCErrorCode;
  heartbeatError?: CommonORPCErrorCode;
  reportMeasurementsError?: CommonORPCErrorCode;
  requestCameraConnectionError?: {
    viewerType: "staff" | "machine";
    eventId?: string;
    pageEdgeDeviceId?: string;
    cameraEdgeDeviceId?: string;
  };
  getObservationSettingsError?: boolean;
  updateObservationSettingsError?: CommonORPCErrorCode;
  flowElementStates?: FlowElementState[];
  flowWarnings?: FlowWarning[];
  latestFlowCycle?: FlowCycle | null;
  lastOptimizedFlowCycle?: FlowCycle | null;
  routeControls?: RouteControl[];
  dangerFlags?: DangerFlag[];
  guestCrowd?: GuestCrowdSnapshot;
  manualInterventionError?: CommonORPCErrorCode;
  getFlowElementStatesError?: boolean;
  /** graph.getGraph が返すグラフ（未指定なら PLACEHOLDER_GRAPH） */
  graph?: GraphData;
  /** イベントごとの graph.getGraph のグラフ（graph より先に使う。見本のイベントの「ルート図」など） */
  graphsByEvent?: Record<string, GraphData>;
  observationSettingsByEvent?: Record<string, ObservationSettings>;
  observationPointLinksByEvent?: MockObservationPointLinks;
  onObservationPointLinksSaved?: (byEvent: MockObservationPointLinks) => void;
  qrLocations?: QrLocation[];
  issuedQrLocationIds?: string[];
  listIssuedUrlsError?: boolean;
  getGraphError?: boolean;
  saveGraphError?: {
    code: CommonORPCErrorCode;
    violations?: GraphViolation[];
    placement?: GraphPlacementRejection;
  };
  graphMeta?: GraphMeta | null;
  publishRevisionError?: {
    code: CommonORPCErrorCode;
    violations?: GraphViolation[];
  };
  /** graph.getGuideMapLayout が返す案内マップ（未指定なら KCG本館の見本。保存するとその内容に置き換わる） */
  savedGuideMap?: SavedGuideMap;
  /** 案内マップを保存したときに呼ぶ（開発サーバーで、開き直しても保存した地図を残すのに使う） */
  onGuideMapSaved?: (saved: SavedGuideMap) => void;
  getGuideMapLayoutError?: boolean;
  saveGuideMapLayoutError?: CommonORPCErrorCode;
  registerTenantError?: CommonORPCErrorCode;
  listEventsError?: boolean;
  events?: TenantEvent[];
  unassignedEventIds?: string[];
  createEventError?: CommonORPCErrorCode;
  archiveEventError?: CommonORPCErrorCode;
  restoreEventError?: CommonORPCErrorCode;
  members?: TenantMember[];
  listMembersError?: boolean;
  createInvitationError?: CommonORPCErrorCode;
  acceptInvitationError?: CommonORPCErrorCode;
  grantEventRoleError?: CommonORPCErrorCode;
  guestComponents?: GuestPageComponent[];
  eventPageComponentsByEvent?: Record<string, GuestPageComponent[]>;
  onEventPageComponentsSaved?: (
    byEvent: Record<string, GuestPageComponent[]>,
  ) => void;
  updateEventPageComponentsError?: CommonORPCErrorCode;
  guideMap?: GuestGuideMap;
  getGuideMapError?: boolean;
  transitionEventStatusError?: CommonORPCErrorCode;
  updateEventError?: CommonORPCErrorCode;
};

const eventDetailsInput = z.object({
  name: z.string().trim().min(1),
  venueName: z.string().trim().default(""),
  startsAt: z.date().optional(),
  endsAt: z.date().optional(),
});

function toEventDetails({
  name,
  venueName,
  startsAt,
  endsAt,
}: z.infer<typeof eventDetailsInput>) {
  if (startsAt && endsAt && endsAt < startsAt) {
    throw new ORPCError("BAD_REQUEST");
  }
  return {
    name,
    venueName: venueName || undefined,
    startsAt: startsAt?.toISOString(),
    endsAt: endsAt?.toISOString(),
  };
}

export const MOCK_SERVER_MESSAGE = "message from the mock server";

export const SAMPLE_MEMBERS: TenantMember[] = [
  {
    userId: "user-owner",
    displayName: "山田 太郎",
    role: "owner",
    joinedAt: "2026-10-01T00:00:00.000Z",
    eventRoles: [
      { eventId: "0000000000000001", role: "owner" },
      { eventId: "0000000000000002", role: "owner" },
    ],
  },
  {
    userId: "user-staff",
    displayName: "佐藤 花子",
    role: "staff",
    joinedAt: "2026-10-29T01:30:00.000Z",
    eventRoles: [],
  },
];

/**
 * 本物の `@/server/router` と同じ shape のモック router。
 * server-only な `@/server/signaling`（Connect-RPC クライアント）には依存しないので、
 * ブラウザ（Storybook / next dev）でも node（Vitest）でも動く。
 * RPCHandler に載せて MSW から `/rpc` を傍受するために使う。
 */
export function createMockRouter(overrides: MockRouterOverrides = {}) {
  const {
    devices: initialDevices = sampleObservationDevicesWire,
    devicesError = false,
    approveDeviceAuthorization,
    registerEdgeDeviceError,
    unregisterEdgeDeviceError,
    listObservationPointsError,
    addObservationPointError,
    heartbeatError,
    reportMeasurementsError,
    requestCameraConnectionError,
    getObservationSettingsError = false,
    updateObservationSettingsError,
    flowElementStates = [],
    flowWarnings = [],
    latestFlowCycle = null,
    lastOptimizedFlowCycle = null,
    routeControls: initialRouteControls = [],
    dangerFlags: initialDangerFlags = [],
    guestCrowd,
    manualInterventionError,
    getFlowElementStatesError = false,
    graph = PLACEHOLDER_GRAPH,
    graphsByEvent = {},
    observationPointLinksByEvent = {},
    onObservationPointLinksSaved,
    observationSettingsByEvent = {},
    getGraphError = false,
    saveGraphError,
    publishRevisionError,
    getGuideMapLayoutError = false,
    saveGuideMapLayoutError,
    onGuideMapSaved,
    registerTenantError,
    listEventsError = false,
    createEventError,
    archiveEventError,
    restoreEventError,
    members: initialMembers = SAMPLE_MEMBERS,
    listMembersError = false,
    createInvitationError,
    acceptInvitationError,
    grantEventRoleError,
    guestComponents = [...DEFAULT_GUEST_PAGE_COMPONENTS],
    eventPageComponentsByEvent = {},
    onEventPageComponentsSaved,
    updateEventPageComponentsError,
    listIssuedUrlsError = false,
    guideMap,
    getGuideMapError = false,
    transitionEventStatusError,
    updateEventError,
  } = overrides;

  const events: TenantEvent[] = structuredClone(
    overrides.events ?? [...DEFAULT_MOCK_EVENTS],
  );
  let nextEventNumber = events.length + 1;
  const unassignedEventIds = new Set(overrides.unassignedEventIds);
  let savedGuideMap: SavedGuideMap = overrides.savedGuideMap
    ? structuredClone(overrides.savedGuideMap)
    : sampleSavedGuideMap();
  let devices = [...initialDevices];
  let routeControls = structuredClone(initialRouteControls);
  let dangerFlags = structuredClone(initialDangerFlags);
  let graphMeta: GraphMeta | null =
    overrides.graphMeta === undefined
      ? { revisionId: "revision-1", draftRevisionId: "revision-1" }
      : structuredClone(overrides.graphMeta);
  let nextRevisionNumber = 2;
  const observationPointLinks = structuredClone(observationPointLinksByEvent);
  const graphOf = (eventId: string): GraphData => {
    const stored = structuredClone(graphsByEvent[eventId] ?? graph);
    const links = observationPointLinks[eventId];
    return links
      ? withObservationPointPlacements(stored, new Map(Object.entries(links)))
      : stored;
  };
  const advanceDraft = (): GraphMeta => {
    graphMeta = {
      revisionId: graphMeta?.revisionId ?? "",
      draftRevisionId: `revision-${nextRevisionNumber++}`,
    };
    return structuredClone(graphMeta);
  };
  let qrLocations = structuredClone(overrides.qrLocations ?? []);
  let issuedQrLocationIds =
    overrides.issuedQrLocationIds ?? qrLocations.map((q) => q.qrLocationId);
  let nextQrLocationNumber = 1;
  const rejectOccupied = (
    reason: "qrLocation" | "observationPoint",
    occupied: LinkableElement[],
    element: LinkableElement,
  ) => {
    if (occupied.some((e) => e.kind === element.kind && e.id === element.id)) {
      throw new ORPCError("PRECONDITION_FAILED", {
        message: MOCK_SERVER_MESSAGE,
        data: { reason, elements: [element] },
      });
    }
  };
  const rejectObserved = (eventId: string, element: LinkableElement) =>
    rejectOccupied(
      "observationPoint",
      [...observationPointPlacements(graphOf(eventId)).values()],
      element,
    );
  const setAuthorizationState = (
    edgeDeviceId: string,
    authorizationState: CameraAuthorizationState,
  ) => {
    devices = devices.map((d) =>
      d.edgeDeviceId === edgeDeviceId ? { ...d, authorizationState } : d,
    );
  };
  const eventPageComponents = new Map<string, GuestPageComponent[]>(
    Object.entries(structuredClone(eventPageComponentsByEvent)),
  );
  const observationSettings = new Map<string, ObservationSettings>(
    Object.entries(structuredClone(observationSettingsByEvent)),
  );
  let members = structuredClone(initialMembers);
  let invitations: TenantInvitation[] = [
    {
      invitationId: "invitation-1",
      displayName: "鈴木 一郎",
      expiresAt: "2027-11-05T01:00:00.000Z",
    },
  ];
  let nextInvitationNumber = invitations.length + 1;

  const findMember = (userId: string) => {
    const member = members.find((m) => m.userId === userId);
    if (!member) throw new ORPCError("NOT_FOUND");
    return member;
  };
  const keepAnotherOwner = (userId: string) => {
    if (!members.some((m) => m.role === "owner" && m.userId !== userId)) {
      throw new ORPCError("PRECONDITION_FAILED", {
        message: "the tenant must keep at least one owner",
      });
    }
  };

  return {
    graph: {
      getGraph: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async ({ input }): Promise<GraphData> => {
          if (getGraphError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          return graphOf(input.eventId);
        }),
      getPublishedGraph: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async ({ input }): Promise<GraphData> => {
          if (getGraphError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          return structuredClone(graphsByEvent[input.eventId] ?? graph);
        }),
      getGraphMeta: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(
          async (): Promise<GraphMeta | null> => structuredClone(graphMeta),
        ),
      saveGraph: os
        .input(z.object({ eventId: z.string().min(1), graph: graphDataSchema }))
        .handler(async (): Promise<GraphMeta> => {
          if (saveGraphError !== undefined) {
            const { code, violations, placement } = saveGraphError;
            throw new ORPCError(code, {
              message: MOCK_SERVER_MESSAGE,
              data: placement ?? (violations && { violations }),
            });
          }
          return advanceDraft();
        }),
      saveObservationPointLinks: os
        .input(
          z.object({
            eventId: z.string().min(1),
            links: observationPointLinksSchema,
          }),
        )
        .handler(async ({ input: { eventId, links } }): Promise<GraphMeta> => {
          const stored = Object.fromEntries(
            observationPointPlacements(graphOf(eventId)),
          );
          let meta = graphMeta;
          const store = () => {
            observationPointLinks[eventId] = stored;
            onObservationPointLinksSaved?.(
              structuredClone(observationPointLinks),
            );
            meta = advanceDraft();
          };
          for (const { observationPointId, element } of links) {
            const current = stored[observationPointId];
            if (!element) {
              if (current) {
                delete stored[observationPointId];
                store();
              }
              continue;
            }
            if (current?.kind === element.kind && current.id === element.id)
              continue;
            rejectOccupied(
              "qrLocation",
              qrLocations.map((q) => q.element),
              element,
            );
            stored[observationPointId] = element;
            store();
          }
          if (!meta) throw new ORPCError("NOT_FOUND");
          return structuredClone(meta);
        }),
      getQrLocations: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async ({ input }): Promise<QrLocationsSnapshot> => {
          if (getGraphError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          return structuredClone({
            graph: graphOf(input.eventId),
            qrLocations,
            meta: graphMeta,
          });
        }),
      addQrLocation: os
        .input(qrLocationInputSchema.extend({ eventId: z.string().min(1) }))
        .handler(async ({ input: { eventId, ...input } }): Promise<void> => {
          rejectObserved(eventId, input.element);
          qrLocations.push({
            ...input,
            qrLocationId: `qr-location-${nextQrLocationNumber++}`,
          });
          advanceDraft();
        }),
      updateQrLocation: os
        .input(
          qrLocationInputSchema.extend({
            eventId: z.string().min(1),
            qrLocationId: z.string().min(1),
          }),
        )
        .handler(async ({ input: { eventId, ...location } }): Promise<void> => {
          const index = qrLocations.findIndex(
            (q) => q.qrLocationId === location.qrLocationId,
          );
          if (index < 0) {
            throw new ORPCError("NOT_FOUND", { message: MOCK_SERVER_MESSAGE });
          }
          rejectObserved(eventId, location.element);
          qrLocations[index] = location;
          advanceDraft();
        }),
      removeQrLocation: os
        .input(
          z.object({
            eventId: z.string().min(1),
            qrLocationId: z.string().min(1),
          }),
        )
        .handler(async ({ input: { qrLocationId } }): Promise<void> => {
          if (!qrLocations.some((q) => q.qrLocationId === qrLocationId)) return;
          qrLocations = qrLocations.filter(
            (q) => q.qrLocationId !== qrLocationId,
          );
          advanceDraft();
        }),
      publishRevision: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async (): Promise<GraphMeta> => {
          if (publishRevisionError !== undefined) {
            const { code, violations } = publishRevisionError;
            throw new ORPCError(code, {
              message: MOCK_SERVER_MESSAGE,
              data: violations && { violations },
            });
          }
          if (!graphMeta) throw new ORPCError("NOT_FOUND");
          graphMeta = {
            revisionId: graphMeta.draftRevisionId,
            draftRevisionId: graphMeta.draftRevisionId,
          };
          issuedQrLocationIds = qrLocations.map((q) => q.qrLocationId);
          return structuredClone(graphMeta);
        }),
      getGuideMapLayout: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async (): Promise<SavedGuideMap> => {
          if (getGuideMapLayoutError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          return structuredClone(savedGuideMap);
        }),
      saveGuideMapLayout: os
        .input(
          z.object({
            eventId: z.string().min(1),
            layout: guideMapLayoutSchema,
          }),
        )
        .handler(async ({ input }): Promise<void> => {
          if (saveGuideMapLayoutError) {
            throw new ORPCError(saveGuideMapLayoutError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          savedGuideMap = {
            ...savedGuideMap,
            layout: structuredClone(input.layout),
          };
          onGuideMapSaved?.(structuredClone(savedGuideMap));
        }),
    },
    camera: {
      listDelegatedCameras: os
        .input(
          z.object({
            eventId: z.string().min(1),
            pageEdgeDeviceId: z.string().min(1),
          }),
        )
        .handler(
          async ({
            input,
          }): Promise<{
            cameras: {
              connectionAuthorized: boolean;
              edgeDeviceId: string;
              name: string;
            }[];
          }> => {
            const page = devices.find(
              (device) => device.edgeDeviceId === input.pageEdgeDeviceId,
            );
            if (!page) {
              throw new ORPCError("NOT_FOUND");
            }
            if (page.kind !== "observation_page") {
              throw new ORPCError("PRECONDITION_FAILED");
            }
            const linkedCameraIds = new Set(
              page.cameraLinks.map((link) => link.cameraEdgeDeviceId),
            );
            return {
              cameras: devices
                .filter(
                  (device) =>
                    device.kind === "camera" &&
                    linkedCameraIds.has(device.edgeDeviceId),
                )
                .map((device) => ({
                  connectionAuthorized: true,
                  edgeDeviceId: device.edgeDeviceId,
                  name: device.name,
                })),
            };
          },
        ),
      approveDeviceAuthorization: os
        .input(
          z.object({
            eventId: z.string().min(1),
            edgeDeviceId: z.string().min(1),
            userCode: z.string().trim().min(1),
            reapproval: z.boolean().optional(),
          }),
        )
        .handler(async ({ input }): Promise<void> => {
          await approveDeviceAuthorization?.(input);
          setAuthorizationState(input.edgeDeviceId, "active");
        }),
      revokeDeviceAuthorization: os
        .input(
          z.object({
            eventId: z.string().min(1),
            edgeDeviceId: z.string().min(1),
          }),
        )
        .handler(async (): Promise<void> => {}),
      stopDeviceAuthorization: os
        .input(
          z.object({
            eventId: z.string().min(1),
            edgeDeviceId: z.string().min(1),
          }),
        )
        .handler(async ({ input }): Promise<void> => {
          setAuthorizationState(input.edgeDeviceId, "suspended");
        }),
      provisioningDefaults: os.handler(
        async (): Promise<CameraProvisioningDefaults> => ({
          signalingUrl: "http://127.0.0.1:8787",
          idpUrl: "",
          firebaseProjectId: "demo-tolo",
          firebaseApiKey: "demo-tolo-web",
          firestoreEmulatorHost: "127.0.0.1:8080",
          firebaseAuthEmulatorHost: "127.0.0.1:9099",
        }),
      ),
    },
    observation: {
      listEdgeDevices: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async (): Promise<{ devices: EdgeDevice[] }> => {
          if (devicesError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR", {
              message: "エッジ一覧の取得に失敗しました（モック）",
            });
          }
          return { devices };
        }),
      registerEdgeDevice: os
        .input(
          z.object({
            eventId: z.string().min(1),
            name: z.string().trim().min(1),
            kind: z
              .enum(["observation_page", "camera"])
              .default("observation_page"),
            linkedObservationPageEdgeDeviceId: z.string().optional(),
          }),
        )
        .handler(async ({ input }): Promise<RegisteredEdgeDevice> => {
          if (registerEdgeDeviceError !== undefined) {
            throw new ORPCError(registerEdgeDeviceError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const registered = registeredEdgeDeviceWire(input);
          devices = [...devices, registered.device];
          return registered;
        }),
      unregisterEdgeDevice: os
        .input(
          z.object({
            eventId: z.string().min(1),
            edgeDeviceId: z.string().min(1),
          }),
        )
        .handler(async ({ input }): Promise<void> => {
          if (unregisterEdgeDeviceError !== undefined) {
            throw new ORPCError(unregisterEdgeDeviceError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          devices = devices.filter(
            (d) => d.edgeDeviceId !== input.edgeDeviceId,
          );
        }),
      listObservationPoints: os
        .input(
          z.object({
            eventId: z.string().min(1),
            edgeDeviceId: z.string().min(1),
          }),
        )
        .handler(async ({ input }) => {
          if (listObservationPointsError !== undefined) {
            throw new ORPCError(listObservationPointsError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          return {
            observationPoints:
              devices.find((d) => d.edgeDeviceId === input.edgeDeviceId)
                ?.observationPoints ?? [],
          };
        }),
      addObservationPoint: os
        .input(
          z.object({
            eventId: z.string().min(1),
            edgeDeviceId: z.string().min(1),
            name: z.string().trim().min(1),
          }),
        )
        .handler(async ({ input }) => {
          if (addObservationPointError !== undefined) {
            throw new ORPCError(addObservationPointError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const device = devices.find(
            (d) => d.edgeDeviceId === input.edgeDeviceId,
          );
          if (!device) {
            throw new ORPCError("NOT_FOUND", { message: MOCK_SERVER_MESSAGE });
          }
          if (device.observationPoints.some((p) => p.name === input.name)) {
            throw new ORPCError("CONFLICT", { message: MOCK_SERVER_MESSAGE });
          }
          const point = mockObservationPoint(input.name);
          devices = devices.map((d) =>
            d === device
              ? { ...d, observationPoints: [...d.observationPoints, point] }
              : d,
          );
          return { point };
        }),
      heartbeat: os.handler(async (): Promise<void> => {
        if (heartbeatError !== undefined) {
          throw new ORPCError(heartbeatError, {
            message: MOCK_SERVER_MESSAGE,
          });
        }
      }),
      reportMeasurements: os.handler(async (): Promise<void> => {
        if (reportMeasurementsError !== undefined) {
          throw new ORPCError(reportMeasurementsError, {
            message: MOCK_SERVER_MESSAGE,
          });
        }
      }),
      getFlowDiagnostics: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async (): Promise<FlowDiagnostics> => {
          if (getFlowElementStatesError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          const closed = new Set(
            routeControls.flatMap((r) => (r.closure ? [r.routeId] : [])),
          );
          const withoutClosedRoutes = (
            cycle: FlowCycle | null,
          ): FlowCycle | null =>
            cycle?.proposals
              ? {
                  ...cycle,
                  proposals: {
                    ...cycle.proposals,
                    restriction: cycle.proposals.restriction.filter(
                      (p) => !(p.action === "close" && closed.has(p.routeId)),
                    ),
                  },
                }
              : cycle;
          return {
            flowElementStates,
            flowWarnings,
            latestCycle: withoutClosedRoutes(latestFlowCycle),
            lastOptimizedCycle: withoutClosedRoutes(lastOptimizedFlowCycle),
            routeControls,
            dangerFlags,
          };
        }),
      setRouteDirection: os
        .input(
          z.object({
            eventId: z.string().min(1),
            routeId: z.string().min(1),
            direction: z.enum(["bothWays", "fromTo", "toFrom"]),
          }),
        )
        .handler(async ({ input }): Promise<void> => {
          if (manualInterventionError !== undefined) {
            throw new ORPCError(manualInterventionError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          routeControls = routeControls.map((r) =>
            r.routeId === input.routeId
              ? { ...r, currentDirection: input.direction }
              : r,
          );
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
          if (manualInterventionError !== undefined) {
            throw new ORPCError(manualInterventionError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          routeControls = routeControls.map((r) =>
            r.routeId === input.routeId
              ? {
                  ...r,
                  closure: input.closed
                    ? {
                        operatedBy: "mock-staff",
                        operatedAt: new Date().toISOString(),
                      }
                    : null,
                }
              : r,
          );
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
          if (manualInterventionError !== undefined) {
            throw new ORPCError(manualInterventionError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const others = dangerFlags.filter(
            (f) =>
              f.target.kind !== input.target.kind ||
              f.target.id !== input.target.id,
          );
          dangerFlags = input.active
            ? [
                ...others,
                {
                  target: input.target,
                  operatedBy: "mock-staff",
                  operatedAt: new Date().toISOString(),
                },
              ]
            : others;
        }),
      getSettings: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async ({ input }): Promise<ObservationSettings> => {
          if (getObservationSettingsError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          return (
            observationSettings.get(input.eventId) ?? UNSET_OBSERVATION_SETTINGS
          );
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
            input: { eventId, ...settings },
          }): Promise<ObservationSettings> => {
            if (updateObservationSettingsError !== undefined) {
              throw new ORPCError(updateObservationSettingsError, {
                message: MOCK_SERVER_MESSAGE,
              });
            }
            observationSettings.set(eventId, settings);
            return settings;
          },
        ),
    },
    tenant: {
      register: os
        .input(
          z.object({
            name: z.string().trim().min(1),
            subdomain: z.string().trim().min(1),
            ownerDisplayName: z.string().trim().min(1).max(64),
          }),
        )
        .handler(async ({ input }): Promise<RegisterTenantResult> => {
          if (registerTenantError !== undefined) {
            throw new ORPCError(registerTenantError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          return { type: "created", subdomain: input.subdomain };
        }),
      listEvents: os
        .input(
          z.object({
            tenantId: z.string().min(1),
            includeArchived: z.boolean().default(false),
          }),
        )
        .handler(async ({ input }): Promise<{ events: TenantEvent[] }> => {
          if (listEventsError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          return {
            events: (input.includeArchived
              ? events
              : events.filter((e) => e.status !== "archived")
            ).map((e) => ({
              ...e,
              assigned: !unassignedEventIds.has(e.eventId),
            })),
          };
        }),
      createEvent: os
        .input(eventDetailsInput.extend({ tenantId: z.string().min(1) }))
        .handler(async ({ input }): Promise<TenantEvent> => {
          if (createEventError !== undefined) {
            throw new ORPCError(createEventError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const event: TenantEvent = {
            eventId: (nextEventNumber++).toString(16).padStart(16, "0"),
            status: "draft",
            ...toEventDetails(input),
          };
          events.push(event);
          return event;
        }),
      transitionEventStatus: os
        .input(
          z.object({ eventId: z.string().min(1), to: z.enum(EVENT_STATUSES) }),
        )
        .handler(async ({ input }): Promise<TenantEvent> => {
          if (transitionEventStatusError !== undefined) {
            throw new ORPCError(transitionEventStatusError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const event = events.find((item) => item.eventId === input.eventId);
          if (!event) throw new ORPCError("NOT_FOUND");
          if (!EVENT_STATUS_TRANSITIONS[event.status].includes(input.to)) {
            throw new ORPCError("PRECONDITION_FAILED");
          }
          event.status = input.to;
          return event;
        }),
      updateEvent: os
        .input(eventDetailsInput.extend({ eventId: z.string().min(1) }))
        .handler(async ({ input }): Promise<TenantEvent> => {
          if (updateEventError !== undefined) {
            throw new ORPCError(updateEventError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const event = events.find((item) => item.eventId === input.eventId);
          if (!event) throw new ORPCError("NOT_FOUND");
          if (event.status === "archived") {
            throw new ORPCError("PRECONDITION_FAILED");
          }
          Object.assign(event, toEventDetails(input));
          return event;
        }),
      archiveEvent: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async ({ input }): Promise<TenantEvent> => {
          if (archiveEventError !== undefined) {
            throw new ORPCError(archiveEventError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const event = events.find((e) => e.eventId === input.eventId);
          if (!event) {
            throw new ORPCError("NOT_FOUND");
          }
          if (!ARCHIVABLE_STATUSES.has(event.status)) {
            throw new ORPCError("PRECONDITION_FAILED", {
              message: `event status ${event.status} cannot transition to archived`,
            });
          }
          event.status = "archived";
          return event;
        }),
      restoreEvent: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async ({ input }): Promise<TenantEvent> => {
          if (restoreEventError !== undefined) {
            throw new ORPCError(restoreEventError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const event = events.find((e) => e.eventId === input.eventId);
          if (!event) {
            throw new ORPCError("NOT_FOUND");
          }
          if (!RESTORABLE_STATUSES.has(event.status)) {
            throw new ORPCError("PRECONDITION_FAILED", {
              message: `event status ${event.status} cannot transition to closed`,
            });
          }
          event.status = "closed";
          return event;
        }),
      listMembers: os
        .input(z.object({ tenantId: z.string().min(1) }))
        .handler(async (): Promise<{ members: TenantMember[] }> => {
          if (listMembersError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          return { members: structuredClone(members) };
        }),
      changeMemberRole: os
        .input(
          z.object({
            tenantId: z.string().min(1),
            userId: z.string().min(1),
            role: z.enum(["owner", "staff"]),
          }),
        )
        .handler(async ({ input }): Promise<TenantMember> => {
          const member = findMember(input.userId);
          if (input.role !== "owner") keepAnotherOwner(input.userId);
          member.role = input.role;
          return structuredClone(member);
        }),
      removeMember: os
        .input(
          z.object({ tenantId: z.string().min(1), userId: z.string().min(1) }),
        )
        .handler(async ({ input }): Promise<void> => {
          findMember(input.userId);
          keepAnotherOwner(input.userId);
          members = members.filter((m) => m.userId !== input.userId);
        }),
      grantEventRole: os
        .input(
          z.object({
            eventId: z.string().min(1),
            userId: z.string().min(1),
            role: z.enum(["owner", "staff"]),
          }),
        )
        .handler(async ({ input }): Promise<TenantMember> => {
          if (grantEventRoleError !== undefined) {
            throw new ORPCError(grantEventRoleError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const member = findMember(input.userId);
          const event = events.find((e) => e.eventId === input.eventId);
          if (!event) throw new ORPCError("NOT_FOUND");
          if (event.status === "archived") {
            throw new ORPCError("PRECONDITION_FAILED", {
              message: "event is archived",
            });
          }
          member.eventRoles = [
            ...member.eventRoles.filter((r) => r.eventId !== input.eventId),
            { eventId: input.eventId, role: input.role },
          ];
          return structuredClone(member);
        }),
      assignSelfToEvent: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(async ({ input }): Promise<void> => {
          const event = events.find((e) => e.eventId === input.eventId);
          if (!event) throw new ORPCError("NOT_FOUND");
          if (event.status === "archived") {
            throw new ORPCError("PRECONDITION_FAILED", {
              message: "event is archived",
            });
          }
          unassignedEventIds.delete(input.eventId);
        }),
      revokeEventRole: os
        .input(
          z.object({ eventId: z.string().min(1), userId: z.string().min(1) }),
        )
        .handler(async ({ input }): Promise<void> => {
          const member = findMember(input.userId);
          if (!member.eventRoles.some((r) => r.eventId === input.eventId)) {
            throw new ORPCError("NOT_FOUND");
          }
          member.eventRoles = member.eventRoles.filter(
            (r) => r.eventId !== input.eventId,
          );
        }),
      listInvitations: os
        .input(z.object({ tenantId: z.string().min(1) }))
        .handler(
          async (): Promise<{ invitations: TenantInvitation[] }> => ({
            invitations: structuredClone(invitations),
          }),
        ),
      createInvitation: os
        .input(
          z.object({
            tenantId: z.string().min(1),
            displayName: z.string().trim().min(1).max(64),
          }),
        )
        .handler(async ({ input }): Promise<CreatedInvitation> => {
          if (createInvitationError !== undefined) {
            throw new ORPCError(createInvitationError, {
              message: MOCK_SERVER_MESSAGE,
            });
          }
          const number = nextInvitationNumber++;
          const invitation: TenantInvitation = {
            invitationId: `invitation-${number}`,
            displayName: input.displayName,
            expiresAt: new Date(
              Date.now() + 7 * 24 * 60 * 60 * 1000,
            ).toISOString(),
          };
          invitations.push(invitation);
          return {
            invitation,
            invitationToken: `mock-invitation-token-${number}`,
          };
        }),
      acceptInvitation: os.handler(async (): Promise<{ next: string }> => {
        if (acceptInvitationError !== undefined) {
          throw new ORPCError(acceptInvitationError, {
            message: MOCK_SERVER_MESSAGE,
          });
        }
        return { next: "/management" };
      }),
      revokeInvitation: os
        .input(
          z.object({
            tenantId: z.string().min(1),
            invitationId: z.string().min(1),
          }),
        )
        .handler(async ({ input }): Promise<void> => {
          if (!invitations.some((i) => i.invitationId === input.invitationId)) {
            throw new ORPCError("PRECONDITION_FAILED");
          }
          invitations = invitations.filter(
            (i) => i.invitationId !== input.invitationId,
          );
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
          }> => ({
            eventName: events.find(({ eventId }) => eventId === input.eventId)
              ?.name,
            components:
              (!input.qrLocationId && eventPageComponents.get(input.eventId)) ||
              guestComponents,
          }),
        ),
      getEventPageComponents: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(
          async ({ input }): Promise<{ components: GuestPageComponent[] }> => ({
            components:
              eventPageComponents.get(input.eventId) ?? guestComponents,
          }),
        ),
      updateEventPageComponents: os
        .input(
          z.object({
            eventId: z.string().min(1),
            components: z.array(z.enum(GUEST_PAGE_COMPONENTS)).min(1),
          }),
        )
        .handler(
          async ({
            input: { eventId, components },
          }): Promise<{ components: GuestPageComponent[] }> => {
            if (updateEventPageComponentsError !== undefined) {
              throw new ORPCError(updateEventPageComponentsError, {
                message: MOCK_SERVER_MESSAGE,
              });
            }
            eventPageComponents.set(eventId, components);
            onEventPageComponentsSaved?.(
              Object.fromEntries(eventPageComponents),
            );
            return { components };
          },
        ),
      listIssuedUrls: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(
          async ({
            input: { eventId },
          }): Promise<{
            issuedUrls: { qrLocationId: string; path: string }[];
          }> => {
            if (listIssuedUrlsError) {
              throw new ORPCError("INTERNAL_SERVER_ERROR");
            }
            return {
              issuedUrls: issuedQrLocationIds.map((qrLocationId) => ({
                qrLocationId,
                path: `/event/${eventId}/guest/${qrLocationId}`,
              })),
            };
          },
        ),
      getCrowd: os
        .input(z.object({ eventId: z.string().min(1), language: z.string() }))
        .handler(
          async ({ input }): Promise<GuestCrowdSnapshot> =>
            guestCrowd ?? sampleGuestCrowd(input.language),
        ),
      getGuideMap: os
        .input(
          z.object({
            eventId: z.string().min(1),
            qrLocationId: z.string().optional(),
          }),
        )
        .handler(async ({ input }): Promise<GuestGuideMap> => {
          if (getGuideMapError) {
            throw new ORPCError("INTERNAL_SERVER_ERROR");
          }
          // 案内マップエディタで保存した地図を、ゲスト画面にも出す（スタジオで直して保存し、ゲスト画面で確かめられる）
          return structuredClone(
            guideMap ??
              sampleGuideMap(input.qrLocationId, savedGuideMap.layout),
          );
        }),
      getQueues: os
        .input(z.object({ eventId: z.string().min(1), language: z.string() }))
        .handler(
          async ({ input }): Promise<{ queues: GuestQueue[] }> => ({
            queues: sampleGuestQueues(input.language),
          }),
        ),
      listGuestMessages: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(
          async (): Promise<{ messages: GuestMessage[] }> => ({
            messages: sampleGuestMessages,
          }),
        ),
    },
    signaling: {
      // WebRTC はスコープ外。呼ばれてもエラーにならないよう、ダミーの sessionId を返す。
      requestConnection: os
        .input(
          z.object({ eventId: z.string().min(1), edgeId: z.string().min(1) }),
        )
        .handler(
          async ({ input }): Promise<{ sessionId: string }> => ({
            sessionId: `mock-session_${input.edgeId}`,
          }),
        ),
      requestCameraConnection: os
        .input(
          z.object({
            eventId: z.string().min(1),
            pageEdgeDeviceId: z.string().min(1),
            cameraEdgeId: z.string().min(1),
          }),
        )
        .handler(async ({ input }): Promise<CameraConnection> => {
          if (requestCameraConnectionError) {
            throw new ORPCError("PRECONDITION_FAILED", {
              message: MOCK_SERVER_MESSAGE,
              data: {
                code: "CONNECTION_AUTHORIZATION_REQUIRED",
                viewerType: requestCameraConnectionError.viewerType,
                eventId: requestCameraConnectionError.eventId ?? input.eventId,
                pageEdgeDeviceId:
                  requestCameraConnectionError.pageEdgeDeviceId ??
                  input.pageEdgeDeviceId,
                cameraEdgeDeviceId:
                  requestCameraConnectionError.cameraEdgeDeviceId ??
                  input.cameraEdgeId,
              },
            });
          }
          const page = devices.find(
            (d) => d.edgeDeviceId === input.pageEdgeDeviceId,
          );
          if (page?.kind !== "observation_page") {
            throw new ORPCError(page ? "PRECONDITION_FAILED" : "NOT_FOUND");
          }
          const camera = devices.find(
            (d) => d.edgeDeviceId === input.cameraEdgeId,
          );
          if (camera?.kind !== "camera") {
            throw new ORPCError(camera ? "PRECONDITION_FAILED" : "NOT_FOUND");
          }
          if (
            !page.cameraLinks.some(
              (link) => link.cameraEdgeDeviceId === input.cameraEdgeId,
            )
          ) {
            throw new ORPCError("PRECONDITION_FAILED");
          }
          return {
            sessionId: `mock-session_${input.cameraEdgeId}`,
            firestoreToken: `mock-camera-token_${input.cameraEdgeId}`,
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          };
        }),
      issueConsoleFirestoreToken: os
        .input(z.object({ eventId: z.string().min(1) }))
        .handler(
          async (): Promise<FirestoreToken> => ({
            customToken: "mock-console-token",
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          }),
        ),
      issueEdgeFirestoreToken: os
        .input(
          z.object({
            eventId: z.string().min(1),
            edgeDeviceId: z.string().min(1),
          }),
        )
        .handler(
          async (): Promise<FirestoreToken> => ({
            customToken: "mock-edge-token",
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          }),
        ),
    },
  };
}
