import { create, type MessageInitShape } from "@bufbuild/protobuf";
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { Code, ConnectError } from "@connectrpc/connect";
import { call, ORPCError } from "@orpc/server";
import {
  IssueFirestoreTokenResponseSchema,
  RequestConnectionResponseSchema,
} from "@pj-hoakari/tolo-edge-bridge-client-es/tolo/edgebridge/v1/signaling_pb";
import {
  AddQrLocationResponseSchema,
  ElementKind,
  GetGraphResponseSchema,
  GraphViolationsSchema,
  MapObservationPointResponseSchema,
  type ObservationPointMappingSchema,
  RemoveQrLocationResponseSchema,
  UnmapObservationPointResponseSchema,
  UpdateQrLocationResponseSchema,
  ViolationKind,
} from "@pj-hoakari/tolo-graph-authoring-client-es/tolo/graph/v1/graph_pb";
import {
  CrowdLevel,
  GetCrowdResponseSchema,
  GetGuideMapResponseSchema,
  GetQueuesResponseSchema,
  GuestComponent,
  GuestSettingsSchema,
  ListGuestMessagesResponseSchema,
  ListIssuedUrlsResponseSchema,
  OpenGuestPageResponseSchema,
} from "@pj-hoakari/tolo-guest-client-es/tolo/guest/v1/guest_pb";
import { DirectionAttribute } from "@pj-hoakari/tolo-observation-client-es/tolo/kernel/v1/kernel_pb";
import {
  AddObservationPointResponseSchema,
  CameraLinkSchema,
  EdgeDeviceKind,
  EdgeDeviceSchema,
  EventType,
  FlowDirectionChange,
  FlowFallbackKind,
  FlowHistoryTier,
  FlowJudgement,
  FlowObservationState,
  FlowRestrictionAction,
  FlowRestrictionReason,
  FlowTriggerEvidenceSource,
  FlowVerdict,
  FlowWarningCode,
  GetEventOverviewResponseSchema,
  GetObservationSettingsResponseSchema,
  HeartbeatResponseSchema,
  ListEdgeDeviceObservationPointsResponseSchema,
  ListEdgeDevicesResponseSchema,
  RegisterEdgeDeviceResponseSchema,
  ReportMeasurementsResponseSchema,
  RouteCapacitySource,
  RouteDirection,
  UnregisterEdgeDeviceResponseSchema,
  UpdateObservationSettingsResponseSchema,
} from "@pj-hoakari/tolo-observation-client-es/tolo/observation/v1/observation_pb";
import { Role } from "@pj-hoakari/tolo-tenant-management-connect-es/tolo/relation/v1/relation_pb";
import { EventStatus as ProtoEventStatus } from "@pj-hoakari/tolo-tenant-management-connect-es/tolo/tenant/v1/tenant_pb";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { ObservationPointLink } from "@/features/graph/graphDataSchema";
import { PLACEHOLDER_GRAPH } from "@/features/graph/placeholderGraph";
import type { GraphData } from "@/features/tenant/management/graph/type";
import { observationPointPlacements } from "@/features/tenant/management/graph/utils/observationPoints";
import { sampleObservationDevicesWire } from "@/mocks/fixtures/edges";
import {
  authMockingEnabled,
  getAccessToken,
  getRegistrationToken,
  getViewer,
  prepareOnboarding,
  requestTenantId,
} from "./auth";
import {
  addCameraToConnectionDelegation,
  connectionDelegationCameraIds,
  connectionEventAccess,
  deleteConnectionDelegationsForCamera,
  deleteConnectionDelegationsForEvent,
  withCameraConnectionAuthorization,
} from "./auth/connection";
import { forgetInvitation, pendingInvitationToken } from "./auth/invitation";
import {
  revokeMachineSessionsForEdge,
  revokeMachineSessionsForEvent,
} from "./auth/machineSessionRevocation";
import { graphAuthoringClient } from "./graphAuthoring";
import { toGraphDocument } from "./graphDocument";
import { guestPageClient, guestSettingsClient } from "./guest";
import * as observationModule from "./observation";

import {
  consoleEdgeDeviceClient,
  consoleManualInterventionClient,
  consoleObservationSettingsClient,
  consoleStatusQueryClient,
  edgeEdgeDeviceClient,
  edgeMeasurementIngestClient,
} from "./observation";
import { router } from "./router";
import { connectionSignalingClient } from "./signaling";
import {
  relationAdminClient,
  relationRegistrationClient,
  tenantManagementClient,
  tenantRegistrationClient,
} from "./tenantManagement";

const previousGatewayUrl = process.env.GATEWAY_URL;
vi.hoisted(() => {
  process.env.GATEWAY_URL = "http://127.0.0.1:9";
});
// このファイルは import 時点で GATEWAY_URL が要るので、テスト後に元へ戻す
afterAll(() => {
  if (previousGatewayUrl === undefined) delete process.env.GATEWAY_URL;
  else process.env.GATEWAY_URL = previousGatewayUrl;
});
vi.mock("server-only", () => ({}));
vi.mock(
  "@pj-hoakari/tolo-tenant-management-connect-es/tolo/tenant/v1/tenant_pb",
  () => ({
    EventStatus: { DRAFT: 1, OPEN: 2, LOCKED: 3, CLOSED: 4, ARCHIVED: 5 },
    TenantService: { methods: [] },
  }),
);

vi.mock("./tenantManagement", () => ({
  tenantRegistrationClient: {
    startTenantRegistration: vi.fn(),
    claimTenantOwnership: vi.fn(),
  },
  tenantManagementClient: {
    listEvents: vi.fn(),
    createEvent: vi.fn(),
    updateEvent: vi.fn(),
    transitionEventStatus: vi.fn(),
  },
  relationAdminClient: {
    listMemberships: vi.fn(),
    changeTenantRole: vi.fn(),
    revokeRole: vi.fn(),
    grantEventRole: vi.fn(),
    listTenantInvitations: vi.fn(),
    createTenantInvitation: vi.fn(),
    revokeTenantInvitation: vi.fn(),
  },
  relationRegistrationClient: { acceptTenantInvitation: vi.fn() },
}));
vi.mock("./auth", () => ({
  authMockingEnabled: vi.fn(),
  getAccessToken: vi.fn(),
  getRegistrationToken: vi.fn(),
  getViewer: vi.fn(async () => ({
    type: "staff",
    userId: "user-1",
    tenantId: "0123456789abcdef",
  })),
  prepareOnboarding: vi.fn(),
  requestTenantId: vi.fn(),
}));
vi.mock("./auth/connection", () => ({
  addCameraToConnectionDelegation: vi.fn(),
  CONNECTION_ERROR_CODES: {
    authorizationRequired: "CONNECTION_AUTHORIZATION_REQUIRED",
    cameraNotDelegated: "CAMERA_NOT_DELEGATED",
    notConfigured: "CONNECTION_NOT_CONFIGURED",
    refreshFailed: "CONNECTION_REFRESH_FAILED",
    eventAccessFailed: "CONNECTION_EVENT_ACCESS_FAILED",
  },
  connectionDelegationCameraIds: vi.fn(),
  connectionEventAccess: vi.fn(),
  deleteConnectionDelegationsForCamera: vi.fn(),
  deleteConnectionDelegationsForEvent: vi.fn(),
  deleteConnectionDelegationsForPage: vi.fn(),
  withCameraConnectionAuthorization: vi.fn(),
}));
vi.mock("./auth/eventLifecycle", () => ({
  withEventLifecycle: vi.fn((_eventId: string, task: () => Promise<unknown>) =>
    task(),
  ),
}));
vi.mock("./auth/machineSessionRevocation", () => ({
  revokeMachineSessionsForEvent: vi.fn(),
  revokeMachineSessionsForEdge: vi.fn(),
}));
vi.mock("./auth/invitation", () => ({
  forgetInvitation: vi.fn(),
  pendingInvitationToken: vi.fn(),
}));

const eventId = "fedcba9876543210";
const [device] = sampleObservationDevicesWire;
const transitionEventStatus = vi.mocked(
  tenantManagementClient.transitionEventStatus,
);

beforeEach(() => {
  vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
  vi.mocked(tenantManagementClient.listEvents).mockResolvedValue({
    events: [{ eventId, name: "Event", status: ProtoEventStatus.OPEN }],
  } as never);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(connectionDelegationCameraIds).mockReset();
  vi.mocked(getViewer).mockResolvedValue({
    type: "staff",
    userId: "user-1",
    tenantId: "0123456789abcdef",
  });
  transitionEventStatus.mockReset();
});

describe("tenant.transitionEventStatus", () => {
  it.each([
    ["draft", ProtoEventStatus.DRAFT],
    ["open", ProtoEventStatus.OPEN],
    ["locked", ProtoEventStatus.LOCKED],
    ["closed", ProtoEventStatus.CLOSED],
  ] as const)(
    "maps %s to the backend enum and returns the updated event",
    async (to, protoStatus) => {
      transitionEventStatus.mockResolvedValue({
        event: { eventId, name: "Event A", status: protoStatus },
      } as never);
      const result = await call(router.tenant.transitionEventStatus, {
        eventId,
        to,
      });
      expect(transitionEventStatus).toHaveBeenCalledWith({
        eventId,
        to: protoStatus,
      });
      expect(result).toEqual({ eventId, name: "Event A", status: to });
    },
  );

  it("passes a rejected transition back as a precondition error without the backend message", async () => {
    transitionEventStatus.mockRejectedValue(
      new ConnectError("private backend detail", Code.FailedPrecondition),
    );
    const error = await call(router.tenant.transitionEventStatus, {
      eventId,
      to: "open",
    }).catch((err: unknown) => err);
    expect(error).toMatchObject({ code: "PRECONDITION_FAILED" });
    expect((error as Error).message).not.toContain("private backend detail");
  });

  it("rejects unknown target states before calling the backend", async () => {
    await expect(
      call(router.tenant.transitionEventStatus, {
        eventId,
        to: "unknown" as never,
      }),
    ).rejects.toThrow();
    expect(transitionEventStatus).not.toHaveBeenCalled();
  });
});

describe("tenant.updateEvent", () => {
  const updateEvent = vi.mocked(tenantManagementClient.updateEvent);
  afterEach(() => updateEvent.mockReset());

  it("replaces the name, venue and schedule and returns them as ISO strings", async () => {
    const startsAt = new Date("2026-12-20T01:00:00Z");
    const endsAt = new Date("2026-12-20T09:00:00Z");
    updateEvent.mockResolvedValue({
      event: {
        eventId,
        name: "Event A",
        status: ProtoEventStatus.OPEN,
        venueName: "Hall",
        startsAt: timestampFromDate(startsAt),
        endsAt: timestampFromDate(endsAt),
      },
    } as never);
    const result = await call(router.tenant.updateEvent, {
      eventId,
      name: " Event A ",
      venueName: "Hall",
      startsAt,
      endsAt,
    });
    expect(updateEvent).toHaveBeenCalledWith({
      eventId,
      name: "Event A",
      venueName: "Hall",
      startsAt: timestampFromDate(startsAt),
      endsAt: timestampFromDate(endsAt),
    });
    expect(result).toEqual({
      eventId,
      name: "Event A",
      status: "open",
      venueName: "Hall",
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
    });
  });

  it("sends an empty venue and no times when only the name is given, so the backend unsets them", async () => {
    updateEvent.mockResolvedValue({
      event: { eventId, name: "Event A", status: ProtoEventStatus.OPEN },
    } as never);
    const result = await call(router.tenant.updateEvent, {
      eventId,
      name: "Event A",
    });
    expect(updateEvent).toHaveBeenCalledWith({
      eventId,
      name: "Event A",
      venueName: "",
      startsAt: undefined,
      endsAt: undefined,
    });
    expect(result).toEqual({ eventId, name: "Event A", status: "open" });
  });

  it.each([
    [Code.FailedPrecondition, "PRECONDITION_FAILED"],
    [Code.InvalidArgument, "BAD_REQUEST"],
    [Code.PermissionDenied, "FORBIDDEN"],
  ])("passes backend code %s back as %s", async (code, expected) => {
    updateEvent.mockRejectedValue(new ConnectError("private", code));
    await expect(
      call(router.tenant.updateEvent, { eventId, name: "Event A" }),
    ).rejects.toMatchObject({ code: expected });
  });

  it("rejects a blank name before calling the backend", async () => {
    await expect(
      call(router.tenant.updateEvent, { eventId, name: " " }),
    ).rejects.toThrow();
    expect(updateEvent).not.toHaveBeenCalled();
  });
});

describe("tenant.createEvent", () => {
  it("forwards the venue and start time with the name", async () => {
    const createEvent = vi.mocked(tenantManagementClient.createEvent);
    const startsAt = new Date("2026-12-20T01:00:00Z");
    createEvent.mockResolvedValue({
      event: {
        eventId,
        name: "Event A",
        status: ProtoEventStatus.DRAFT,
        venueName: "Hall",
        startsAt: timestampFromDate(startsAt),
      },
    } as never);
    const result = await call(router.tenant.createEvent, {
      tenantId: "0123456789abcdef",
      name: "Event A",
      venueName: "Hall",
      startsAt,
    });
    expect(createEvent).toHaveBeenCalledWith({
      tenantId: "0123456789abcdef",
      name: "Event A",
      venueName: "Hall",
      startsAt: timestampFromDate(startsAt),
      endsAt: undefined,
    });
    expect(result).toEqual({
      eventId,
      name: "Event A",
      status: "draft",
      venueName: "Hall",
      startsAt: startsAt.toISOString(),
    });
  });
});

describe("graph.saveGraph", () => {
  const save = () =>
    call(router.graph.saveGraph, { eventId, graph: PLACEHOLDER_GRAPH });

  it("passes the violations in the error details to the browser as plain values without the server message", async () => {
    vi.spyOn(graphAuthoringClient, "saveGraph").mockRejectedValue(
      new ConnectError("invalid graph document", Code.InvalidArgument, {}, [
        {
          desc: GraphViolationsSchema,
          value: {
            violations: [
              {
                kind: ViolationKind.NODE_WITHOUT_ROUTE,
                elementKind: ElementKind.NODE,
                elementId: "p1",
              },
              {
                kind: ViolationKind.MISSING_PARENT_GROUP,
                elementKind: ElementKind.GROUP,
                elementId: "g1",
                relatedIds: ["g0"],
              },
              {
                kind: ViolationKind.MISSING_NODE,
                elementKind: ElementKind.EDGE,
                elementId: "e1",
                relatedIds: ["a", "b"],
              },
              {
                kind: ViolationKind.DUPLICATE_GATE,
                elementKind: ElementKind.GATE,
                elementId: "p2",
              },
              {
                kind: 99 as ViolationKind,
                elementKind: 99 as ElementKind,
                elementId: "",
              },
            ],
          },
        },
      ]),
    );

    const error = await save().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ORPCError);
    expect((error as ORPCError<string, unknown>).message).not.toContain(
      "invalid graph document",
    );
    expect(error).toMatchObject({
      code: "BAD_REQUEST",
      data: {
        violations: [
          {
            kind: "NODE_WITHOUT_ROUTE",
            elementKind: "node",
            elementId: "p1",
            relatedIds: [],
          },
          {
            kind: "MISSING_PARENT_GROUP",
            elementKind: "group",
            elementId: "g1",
            relatedIds: ["g0"],
          },
          {
            kind: "MISSING_NODE",
            elementKind: "edge",
            elementId: "e1",
            relatedIds: ["a", "b"],
          },
          {
            kind: "DUPLICATE_GATE",
            elementKind: "gate",
            elementId: "p2",
            relatedIds: [],
          },
          {
            kind: "UNSPECIFIED",
            elementKind: null,
            elementId: "",
            relatedIds: [],
          },
        ],
      },
    });
  });

  it("sends the gate designations in the graph to the backend", async () => {
    const saveGraph = vi
      .spyOn(graphAuthoringClient, "saveGraph")
      .mockResolvedValue({} as never);
    const graph: GraphData = {
      nodes: [
        {
          id: "p1",
          type: "graph",
          position: { x: 0, y: 0 },
          data: { labels: {}, nodeType: "GOAL", gate: true },
        },
        {
          id: "p2",
          type: "graph",
          position: { x: 0, y: 0 },
          data: { labels: {}, nodeType: "GOAL" },
        },
      ],
      edges: [],
    };

    await call(router.graph.saveGraph, { eventId, graph });

    expect(
      saveGraph.mock.calls[0][0].document?.gates?.map((g) => g.nodeId),
    ).toEqual(["p1"]);
  });

  it("sends the direction changeability and the capacity hint of routes to the backend", async () => {
    const saveGraph = vi
      .spyOn(graphAuthoringClient, "saveGraph")
      .mockResolvedValue({} as never);
    const point = (id: string): GraphData["nodes"][number] => ({
      id,
      type: "graph",
      position: { x: 0, y: 0 },
      data: { labels: {}, nodeType: "GOAL" },
    });
    const graph: GraphData = {
      nodes: [point("p1"), point("p2")],
      edges: [
        {
          id: "e1",
          source: "p1",
          target: "p2",
          type: "graph",
          data: {
            direction: "both",
            directionChangeable: true,
            capacityHint: 40,
          },
        },
        {
          id: "e2",
          source: "p2",
          target: "p1",
          type: "graph",
          data: { direction: "both" },
        },
      ],
    };

    await call(router.graph.saveGraph, { eventId, graph });

    expect(
      saveGraph.mock.calls[0][0].document?.edges?.map((e) => [
        e.edgeId,
        e.directionChangeable,
        e.capacityHint,
      ]),
    ).toEqual([
      ["e1", true, 40],
      ["e2", false, undefined],
    ]);
  });

  it("passes no violations when the error has no details", async () => {
    vi.spyOn(graphAuthoringClient, "saveGraph").mockRejectedValue(
      new ConnectError("invalid graph document", Code.InvalidArgument),
    );

    await expect(save()).rejects.toMatchObject({
      code: "BAD_REQUEST",
      data: { violations: [] },
    });
  });

  it("passes a rejected precondition to the browser as its code without the server message", async () => {
    vi.spyOn(graphAuthoringClient, "saveGraph").mockRejectedValue(
      new ConnectError("event is archived", Code.FailedPrecondition),
    );

    const error = await save().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ORPCError);
    expect(error).toMatchObject({ code: "PRECONDITION_FAILED" });
    expect((error as ORPCError<string, unknown>).message).not.toContain(
      "event is archived",
    );
  });
});

describe("graph.saveGraph with a removed element", () => {
  it("names the removed points that still hold an observation point or a QR location", async () => {
    vi.spyOn(graphAuthoringClient, "saveGraph").mockRejectedValue(
      new ConnectError("rejected", Code.FailedPrecondition),
    );
    vi.spyOn(graphAuthoringClient, "getGraph").mockResolvedValue(
      create(GetGraphResponseSchema, {
        observationPointMappings: [
          {
            observationPointId: "cam-1",
            anchor: { target: { case: "pointId", value: "ph_booth" } },
          },
          {
            observationPointId: "cam-2",
            anchor: { target: { case: "pointId", value: "ph_wall" } },
          },
        ],
        qrLocations: [
          {
            qrLocationId: "qr-1",
            anchor: { target: { case: "pointId", value: "gone" } },
          },
        ],
      }),
    );
    const graph = {
      ...PLACEHOLDER_GRAPH,
      nodes: PLACEHOLDER_GRAPH.nodes.filter((n) => n.id !== "ph_booth"),
    };

    await expect(
      call(router.graph.saveGraph, { eventId, graph }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      data: {
        reason: "linkedElementRemoved",
        elements: [
          { kind: "node", id: "ph_booth" },
          { kind: "node", id: "gone" },
        ],
      },
    });
  });
});

describe("graph.publishRevision", () => {
  const publish = () => call(router.graph.publishRevision, { eventId });

  it("returns the published revision for the event", async () => {
    const publishRevision = vi
      .spyOn(graphAuthoringClient, "publishRevision")
      .mockResolvedValue({
        eventId,
        revisionId: "r2",
        draftRevisionId: "r2",
      } as never);

    expect(await publish()).toEqual({
      revisionId: "r2",
      draftRevisionId: "r2",
    });
    expect(publishRevision.mock.calls[0][0]).toEqual({ eventId });
  });

  it("passes the violations of an unpublishable graph to the browser as a precondition failure", async () => {
    vi.spyOn(graphAuthoringClient, "publishRevision").mockRejectedValue(
      new ConnectError(
        "graph is not publishable",
        Code.FailedPrecondition,
        {},
        [
          {
            desc: GraphViolationsSchema,
            value: {
              violations: [
                {
                  kind: ViolationKind.POINT_WITHOUT_LABEL,
                  elementKind: ElementKind.NODE,
                  elementId: "p1",
                },
              ],
            },
          },
        ],
      ),
    );

    const error = await publish().catch((e: unknown) => e);

    expect((error as ORPCError<string, unknown>).message).not.toContain(
      "not publishable",
    );
    expect(error).toMatchObject({
      code: "PRECONDITION_FAILED",
      data: {
        violations: [
          {
            kind: "POINT_WITHOUT_LABEL",
            elementKind: "node",
            elementId: "p1",
            relatedIds: [],
          },
        ],
      },
    });
  });

  it("passes a missing draft to the browser as not found", async () => {
    vi.spyOn(graphAuthoringClient, "publishRevision").mockRejectedValue(
      new ConnectError("graph not found", Code.NotFound),
    );

    await expect(publish()).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("graph.getGraph", () => {
  it("puts the stored observation point links on the points and routes", async () => {
    vi.spyOn(graphAuthoringClient, "getGraph").mockResolvedValue(
      create(GetGraphResponseSchema, {
        document: toGraphDocument(PLACEHOLDER_GRAPH),
        observationPointMappings: [
          {
            observationPointId: "cam-1",
            anchor: { target: { case: "pointId", value: "ph_booth" } },
          },
          {
            observationPointId: "cam-2",
            anchor: {
              target: { case: "routeId", value: "ph_e2" },
              routePosition: 0.25,
            },
          },
        ],
      }),
    );

    const graph = await call(router.graph.getGraph, { eventId });

    expect(observationPointPlacements(graph)).toEqual(
      new Map([
        ["cam-1", { kind: "node", id: "ph_booth" }],
        ["cam-2", { kind: "edge", id: "ph_e2" }],
      ]),
    );
  });
});

describe("graph.saveObservationPointLinks", () => {
  function stubAuthoring({
    mappings = [],
    qrPointIds = [],
  }: {
    mappings?: MessageInitShape<typeof ObservationPointMappingSchema>[];
    qrPointIds?: string[];
  } = {}) {
    const stored = new Map(mappings.map((m) => [m.observationPointId, m]));
    let revision = 1;
    const meta = () => ({
      eventId,
      revisionId: "r1",
      draftRevisionId: `r${revision}`,
    });
    vi.spyOn(graphAuthoringClient, "getGraph").mockImplementation(async () =>
      create(GetGraphResponseSchema, {
        meta: meta(),
        document: toGraphDocument(PLACEHOLDER_GRAPH),
        observationPointMappings: [...stored.values()],
        qrLocations: qrPointIds.map((id) => ({
          qrLocationId: `qr-${id}`,
          anchor: { target: { case: "pointId" as const, value: id } },
        })),
      }),
    );
    const mapObservationPoint = vi
      .spyOn(graphAuthoringClient, "mapObservationPoint")
      .mockImplementation(async ({ mapping }) => {
        const target = mapping?.anchor?.target;
        if (
          target?.case === "pointId" &&
          target.value &&
          qrPointIds.includes(target.value)
        ) {
          throw new ConnectError("rejected", Code.FailedPrecondition);
        }
        if (mapping) stored.set(mapping.observationPointId, mapping);
        revision += 1;
        return create(MapObservationPointResponseSchema, { meta: meta() });
      });
    const unmapObservationPoint = vi
      .spyOn(graphAuthoringClient, "unmapObservationPoint")
      .mockImplementation(async ({ observationPointId = "" }) => {
        stored.delete(observationPointId);
        revision += 1;
        return create(UnmapObservationPointResponseSchema, { meta: meta() });
      });
    return { stored, mapObservationPoint, unmapObservationPoint };
  }
  const linkedToBooth = (observationPointId: string) => ({
    observationPointId,
    anchor: { target: { case: "pointId" as const, value: "ph_booth" } },
  });
  const booth = { kind: "node", id: "ph_booth" } as const;
  const wall = { kind: "node", id: "ph_wall" } as const;
  const route = { kind: "edge", id: "ph_e2" } as const;
  const save = (links: ObservationPointLink[]) =>
    call(router.graph.saveObservationPointLinks, { eventId, links });

  it("stores new links and returns the new draft revision", async () => {
    const { mapObservationPoint } = stubAuthoring();

    expect(
      await save([
        { observationPointId: "cam-1", element: booth },
        { observationPointId: "cam-2", element: route },
      ]),
    ).toEqual({ revisionId: "r1", draftRevisionId: "r3" });
    expect(mapObservationPoint.mock.calls.map(([req]) => req)).toEqual([
      {
        eventId,
        mapping: {
          observationPointId: "cam-1",
          anchor: { target: { case: "pointId", value: "ph_booth" } },
        },
      },
      {
        eventId,
        mapping: {
          observationPointId: "cam-2",
          anchor: { target: { case: "routeId", value: "ph_e2" } },
        },
      },
    ]);
  });

  it("does not rewrite a link that is already stored, so its route position survives", async () => {
    const { stored, mapObservationPoint } = stubAuthoring({
      mappings: [
        {
          observationPointId: "cam-1",
          anchor: {
            target: { case: "routeId", value: "ph_e2" },
            routePosition: 0.25,
          },
        },
      ],
    });

    expect(
      await save([{ observationPointId: "cam-1", element: route }]),
    ).toEqual({ revisionId: "r1", draftRevisionId: "r1" });
    expect(mapObservationPoint).not.toHaveBeenCalled();
    expect(stored.get("cam-1")?.anchor?.routePosition).toBe(0.25);
  });

  it("names the element that a QR location already occupies, and converges once that link is changed", async () => {
    const { stored, mapObservationPoint } = stubAuthoring({
      qrPointIds: ["ph_wall"],
    });

    await expect(
      save([
        { observationPointId: "cam-1", element: booth },
        { observationPointId: "cam-2", element: wall },
      ]),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      data: { reason: "qrLocation", elements: [wall] },
    });

    mapObservationPoint.mockClear();
    await save([
      { observationPointId: "cam-1", element: booth },
      { observationPointId: "cam-2", element: booth },
    ]);

    expect(mapObservationPoint).toHaveBeenCalledTimes(1);
    expect([...stored.keys()]).toEqual(["cam-1", "cam-2"]);
  });

  it("names an element that is no longer in the graph", async () => {
    const { mapObservationPoint } = stubAuthoring();
    mapObservationPoint.mockRejectedValue(
      new ConnectError("rejected", Code.FailedPrecondition),
    );
    const gone = { kind: "node", id: "gone" } as const;

    await expect(
      save([{ observationPointId: "cam-1", element: gone }]),
    ).rejects.toMatchObject({
      data: { reason: "notLinkable", elements: [gone] },
    });
  });

  it("passes other precondition failures without a reason", async () => {
    const { mapObservationPoint } = stubAuthoring();
    mapObservationPoint.mockRejectedValue(
      new ConnectError("event is archived", Code.FailedPrecondition),
    );

    const error = await save([
      { observationPointId: "cam-1", element: booth },
    ]).catch((e: unknown) => e);

    expect(error).toMatchObject({ code: "PRECONDITION_FAILED" });
    expect((error as ORPCError<string, unknown>).data).toBeUndefined();
  });

  it("removes only the unlinked observation points and returns the new draft revision", async () => {
    const { stored, unmapObservationPoint } = stubAuthoring({
      mappings: [linkedToBooth("cam-1"), linkedToBooth("cam-2")],
    });

    expect(
      await save([
        { observationPointId: "cam-1", element: null },
        { observationPointId: "never-linked", element: null },
      ]),
    ).toEqual({ revisionId: "r1", draftRevisionId: "r2" });
    expect([...stored.keys()]).toEqual(["cam-2"]);
    expect(unmapObservationPoint.mock.calls.map(([req]) => req)).toEqual([
      { eventId, observationPointId: "cam-1" },
    ]);
  });

  it("treats a link that someone else removed in the meantime as removed", async () => {
    const { unmapObservationPoint } = stubAuthoring({
      mappings: [linkedToBooth("cam-1")],
    });
    unmapObservationPoint.mockRejectedValue(
      new ConnectError("not found", Code.NotFound),
    );

    expect(
      await save([{ observationPointId: "cam-1", element: null }]),
    ).toEqual({ revisionId: "r1", draftRevisionId: "r1" });
  });

  it("finishes the remaining removals when saved again after a failure midway", async () => {
    const { stored, unmapObservationPoint } = stubAuthoring({
      mappings: [linkedToBooth("cam-1"), linkedToBooth("cam-2")],
    });
    const links = [
      { observationPointId: "cam-1", element: null },
      { observationPointId: "cam-2", element: null },
      { observationPointId: "cam-3", element: route },
    ];
    const remove = unmapObservationPoint.getMockImplementation();
    unmapObservationPoint.mockImplementation(async (req) => {
      if (req.observationPointId === "cam-2") {
        throw new ConnectError("unavailable", Code.Unavailable);
      }
      if (!remove) throw new Error("no stub");
      return remove(req);
    });

    await expect(save(links)).rejects.toBeInstanceOf(ConnectError);
    expect([...stored.keys()]).toEqual(["cam-2", "cam-3"]);

    if (remove) unmapObservationPoint.mockReset().mockImplementation(remove);
    await save(links);

    expect([...stored.keys()]).toEqual(["cam-3"]);
    expect(unmapObservationPoint).toHaveBeenCalledTimes(1);
  });
});

describe("graph QR locations", () => {
  const booth = { kind: "node", id: "ph_booth" } as const;
  const wall = { kind: "node", id: "ph_wall" } as const;
  const route = { kind: "edge", id: "ph_e2" } as const;
  const input = { eventId, name: "Entrance sign", kind: "exhibit" };
  const rejected = new ConnectError("rejected", Code.FailedPrecondition);

  beforeEach(() => {
    vi.spyOn(graphAuthoringClient, "getGraph").mockResolvedValue(
      create(GetGraphResponseSchema, {
        meta: { eventId, revisionId: "r1", draftRevisionId: "r2" },
        document: toGraphDocument(PLACEHOLDER_GRAPH),
        observationPointMappings: [
          {
            observationPointId: "cam-1",
            anchor: { target: { case: "pointId", value: "ph_wall" } },
          },
        ],
        qrLocations: [
          {
            qrLocationId: "qr-1",
            name: "Aisle",
            kind: "guide",
            anchor: {
              target: { case: "routeId", value: "ph_e2" },
              routePosition: 0.25,
            },
          },
          { qrLocationId: "qr-broken", name: "Nowhere", kind: "guide" },
        ],
      }),
    );
  });

  it("returns the draft's locations with the graph, its cameras and the revisions from one read", async () => {
    const snapshot = await call(router.graph.getQrLocations, { eventId });

    expect(snapshot.qrLocations).toEqual([
      { qrLocationId: "qr-1", name: "Aisle", kind: "guide", element: route },
    ]);
    expect(snapshot.meta).toEqual({ revisionId: "r1", draftRevisionId: "r2" });
    expect(observationPointPlacements(snapshot.graph)).toEqual(
      new Map([["cam-1", wall]]),
    );
    expect(graphAuthoringClient.getGraph).toHaveBeenCalledTimes(1);
  });

  it("returns an empty snapshot for an event without a saved graph", async () => {
    vi.mocked(graphAuthoringClient.getGraph).mockRejectedValue(
      new ConnectError("graph not found", Code.NotFound),
    );

    expect(await call(router.graph.getQrLocations, { eventId })).toEqual({
      graph: { nodes: [], edges: [] },
      qrLocations: [],
      meta: null,
    });
  });

  it("adds a location with trimmed text on the chosen point", async () => {
    const add = vi
      .spyOn(graphAuthoringClient, "addQrLocation")
      .mockResolvedValue(create(AddQrLocationResponseSchema));

    await call(router.graph.addQrLocation, {
      ...input,
      name: " Entrance sign ",
      element: booth,
    });

    expect(add).toHaveBeenCalledWith({
      eventId,
      qrLocation: {
        name: "Entrance sign",
        kind: "exhibit",
        anchor: { target: { case: "pointId", value: "ph_booth" } },
      },
    });
  });

  it.each([
    { change: "renamed", element: route, routePosition: 0.25 },
    { change: "moved", element: booth, routePosition: undefined },
  ])(
    "sends route position $routePosition when a location is $change",
    async ({ element, routePosition }) => {
      const update = vi
        .spyOn(graphAuthoringClient, "updateQrLocation")
        .mockResolvedValue(create(UpdateQrLocationResponseSchema));

      await call(router.graph.updateQrLocation, {
        ...input,
        qrLocationId: "qr-1",
        element,
      });

      const sent = update.mock.calls[0][0].qrLocation;
      expect(sent).toMatchObject({
        qrLocationId: "qr-1",
        name: "Entrance sign",
        anchor: { target: { value: element.id } },
      });
      expect(sent?.anchor?.routePosition).toBe(routePosition);
    },
  );

  it.each([
    { reason: "observationPoint", element: wall },
    { reason: "notLinkable", element: { kind: "node", id: "gone" } as const },
  ])(
    "names the element when adding or moving is rejected as $reason",
    async ({ reason, element }) => {
      vi.spyOn(graphAuthoringClient, "addQrLocation").mockRejectedValue(
        rejected,
      );
      vi.spyOn(graphAuthoringClient, "updateQrLocation").mockRejectedValue(
        rejected,
      );
      const rejection = {
        code: "PRECONDITION_FAILED",
        data: { reason, elements: [element] },
      };

      await expect(
        call(router.graph.addQrLocation, { ...input, element }),
      ).rejects.toMatchObject(rejection);
      await expect(
        call(router.graph.updateQrLocation, {
          ...input,
          qrLocationId: "qr-1",
          element,
        }),
      ).rejects.toMatchObject(rejection);
    },
  );

  it("passes an archived event as a precondition failure without a reason", async () => {
    vi.spyOn(graphAuthoringClient, "addQrLocation").mockRejectedValue(rejected);

    const error = await call(router.graph.addQrLocation, {
      ...input,
      element: booth,
    }).catch((e: unknown) => e);

    expect(error).toMatchObject({ code: "PRECONDITION_FAILED" });
    expect((error as ORPCError<string, unknown>).data).toBeUndefined();
  });

  it("reports an update of a location that is already gone", async () => {
    vi.spyOn(graphAuthoringClient, "updateQrLocation").mockRejectedValue(
      new ConnectError("not found", Code.NotFound),
    );

    await expect(
      call(router.graph.updateQrLocation, {
        ...input,
        qrLocationId: "gone",
        element: booth,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("removes a location and treats one that is already gone as removed", async () => {
    const remove = vi
      .spyOn(graphAuthoringClient, "removeQrLocation")
      .mockResolvedValueOnce(create(RemoveQrLocationResponseSchema))
      .mockRejectedValueOnce(new ConnectError("not found", Code.NotFound));
    const target = { eventId, qrLocationId: "qr-1" };

    await call(router.graph.removeQrLocation, target);
    await call(router.graph.removeQrLocation, target);

    expect(remove).toHaveBeenCalledWith(target);
  });
});

describe("graph.getGraphMeta", () => {
  it("returns the published and draft revisions of the event", async () => {
    vi.spyOn(graphAuthoringClient, "getGraph").mockResolvedValue({
      meta: { eventId, revisionId: "r1", draftRevisionId: "r2" },
    } as never);

    expect(await call(router.graph.getGraphMeta, { eventId })).toEqual({
      revisionId: "r1",
      draftRevisionId: "r2",
    });
  });

  it("returns null for an event without a saved graph", async () => {
    vi.spyOn(graphAuthoringClient, "getGraph").mockRejectedValue(
      new ConnectError("graph not found", Code.NotFound),
    );

    expect(await call(router.graph.getGraphMeta, { eventId })).toBeNull();
  });
});

describe("graph.getPublishedGraph", () => {
  it("returns an empty graph before the first publish", async () => {
    vi.spyOn(graphAuthoringClient, "getPublishedGraph").mockRejectedValue(
      new ConnectError("graph not found", Code.NotFound),
    );

    expect(await call(router.graph.getPublishedGraph, { eventId })).toEqual({
      nodes: [],
      edges: [],
    });
  });

  it("reads the published revision, not the draft", async () => {
    const getGraph = vi.spyOn(graphAuthoringClient, "getGraph");
    vi.spyOn(graphAuthoringClient, "getPublishedGraph").mockResolvedValue({
      revisionId: "r1",
      document: {
        nodes: [
          {
            nodeId: "p1",
            nodeType: 1,
            labels: { ja: "東口" },
            groupId: "",
          },
        ],
        groups: [],
        edges: [],
        gates: [],
      },
    } as never);

    const graph = await call(router.graph.getPublishedGraph, { eventId });

    expect(graph.nodes.map((n) => [n.id, n.data.labels])).toEqual([
      ["p1", { ja: "東口" }],
    ]);
    expect(getGraph).not.toHaveBeenCalled();
  });
});

describe("tenant.register", () => {
  const tenantId = "0123456789abcdef";
  const expiresAt = new Date("2026-11-04T00:00:00.000Z");
  const register = () =>
    call(router.tenant.register, {
      name: "Acme",
      subdomain: "acme",
      ownerDisplayName: " Owner ",
    });
  const started = () =>
    vi
      .mocked(tenantRegistrationClient.startTenantRegistration)
      .mockResolvedValue({
        tenant: { tenantId },
        ownershipClaimToken: "claim-token",
        expiresAt: timestampFromDate(expiresAt),
      } as never);

  describe("with the real IdP", () => {
    it("keeps the provisional tenant and the owner's input for the registration authorization and sends the browser to start it, without claiming the tenant yet", async () => {
      vi.mocked(authMockingEnabled).mockReturnValue(false);
      const start = started();
      const prepare = vi
        .mocked(prepareOnboarding)
        .mockImplementation(async (_, startRegistration) => {
          await startRegistration();
          return "/onboarding/start";
        });

      await expect(register()).resolves.toEqual({
        type: "authorize",
        next: "/onboarding/start",
      });

      expect(prepare).toHaveBeenCalledWith(
        { name: "Acme", subdomain: "acme", displayName: "Owner" },
        expect.any(Function),
      );
      await expect(prepare.mock.calls[0][1]()).resolves.toEqual({
        tenantId,
        ownershipClaimToken: "claim-token",
        expiresAt,
      });
      expect(start).toHaveBeenCalledWith({
        name: "Acme",
        contractPlan: "standard",
      });
      expect(getRegistrationToken).not.toHaveBeenCalled();
      expect(
        tenantRegistrationClient.claimTenantOwnership,
      ).not.toHaveBeenCalled();
    });
  });

  it("refuses onboarding in single-origin mode before starting a registration", async () => {
    vi.stubEnv("ROOT_DOMAIN", "example.com");
    vi.stubEnv("SINGLE_ORIGIN_TENANT_SUBDOMAIN", "test");
    vi.mocked(tenantRegistrationClient.startTenantRegistration).mockReset();
    vi.mocked(tenantRegistrationClient.claimTenantOwnership).mockReset();
    vi.mocked(prepareOnboarding).mockReset();

    const error = await register().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ORPCError);
    expect(error).toMatchObject({ code: "NOT_FOUND" });
    expect(
      tenantRegistrationClient.startTenantRegistration,
    ).not.toHaveBeenCalled();
    expect(
      tenantRegistrationClient.claimTenantOwnership,
    ).not.toHaveBeenCalled();
    expect(prepareOnboarding).not.toHaveBeenCalled();
  });

  describe("with AUTH_MOCKING", () => {
    it("starts a registration with the standard plan, then claims it at once with the mock user's registration token and the owner's trimmed display name", async () => {
      vi.mocked(authMockingEnabled).mockReturnValue(true);
      const start = started();
      const issue = vi
        .mocked(getRegistrationToken)
        .mockResolvedValue("registration-token");
      const claim = vi
        .mocked(tenantRegistrationClient.claimTenantOwnership)
        .mockResolvedValue({
          tenant: { tenantId, subdomain: "acme" },
        } as never);

      await expect(register()).resolves.toEqual({
        type: "created",
        subdomain: "acme",
      });

      expect(start).toHaveBeenCalledWith({
        name: "Acme",
        contractPlan: "standard",
      });
      expect(claim).toHaveBeenCalledWith(
        {
          tenantId,
          ownershipClaimToken: "claim-token",
          subdomain: "acme",
          displayName: "Owner",
        },
        { headers: { Authorization: "Bearer registration-token" } },
      );
      expect(start.mock.invocationCallOrder[0]).toBeLessThan(
        issue.mock.invocationCallOrder[0],
      );
      expect(prepareOnboarding).not.toHaveBeenCalled();
    });

    it("passes a taken subdomain to the browser as a conflict without the server message", async () => {
      vi.mocked(authMockingEnabled).mockReturnValue(true);
      started();
      vi.mocked(getRegistrationToken).mockResolvedValue("registration-token");
      vi.mocked(
        tenantRegistrationClient.claimTenantOwnership,
      ).mockRejectedValue(
        new ConnectError("subdomain is taken", Code.AlreadyExists),
      );

      const error = await register().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ORPCError);
      expect(error).toMatchObject({ code: "CONFLICT" });
      expect((error as ORPCError<string, unknown>).message).not.toContain(
        "subdomain is taken",
      );
    });
  });
});

describe("tenant members and invitations", () => {
  const tenantId = "0123456789abcdef";
  function setTenantScopes(scope: string) {
    const payload = Buffer.from(JSON.stringify({ scope })).toString(
      "base64url",
    );
    vi.mocked(getAccessToken).mockResolvedValue(`header.${payload}.signature`);
  }
  beforeEach(() => setTenantScopes("tenant.read tenant.write"));

  const owner = {
    userId: "user-owner",
    tenantId,
    tenantRole: Role.OWNER,
    displayName: "山田",
    joinedAt: timestampFromDate(new Date("2026-10-01T00:00:00.000Z")),
    eventRoles: [{ eventId: "0000000000000001", role: Role.OWNER }],
  };

  it("lets tenant.read list members and blocks invitations and role changes before dispatch", async () => {
    setTenantScopes("tenant.read");
    const list = vi
      .mocked(relationAdminClient.listMemberships)
      .mockResolvedValueOnce({ memberships: [] } as never);
    const invite = vi
      .mocked(relationAdminClient.createTenantInvitation)
      .mockClear();
    const change = vi.mocked(relationAdminClient.changeTenantRole).mockClear();
    const grant = vi.mocked(relationAdminClient.grantEventRole).mockClear();

    await expect(
      call(router.tenant.listMembers, { tenantId }),
    ).resolves.toEqual({ members: [] });
    await expect(
      call(router.tenant.createInvitation, { tenantId, displayName: "Staff" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      call(router.tenant.changeMemberRole, {
        tenantId,
        userId: "staff",
        role: "staff",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      call(router.tenant.grantEventRole, {
        eventId,
        userId: "staff",
        role: "staff",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(list).toHaveBeenCalled();
    expect(invite).not.toHaveBeenCalled();
    expect(change).not.toHaveBeenCalled();
    expect(grant).not.toHaveBeenCalled();
  });

  it("blocks member reads and writes without a tenant scope", async () => {
    setTenantScopes("events.read");
    await expect(
      call(router.tenant.listMembers, { tenantId }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      call(router.tenant.removeMember, { tenantId, userId: "staff" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects member requests without a staff session or when the token cannot be renewed", async () => {
    vi.mocked(getViewer).mockResolvedValueOnce({ type: "anonymous" });
    vi.mocked(getAccessToken).mockClear();
    await expect(
      call(router.tenant.listMembers, { tenantId }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(getAccessToken).not.toHaveBeenCalled();

    vi.mocked(getAccessToken).mockRejectedValueOnce(
      new Error("session token expired"),
    );
    await expect(
      call(router.tenant.createInvitation, { tenantId, displayName: "Staff" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects another tenant's IDs in direct list and write requests", async () => {
    const foreignTenant = { tenantId: "fedcba9876543210" };
    vi.mocked(tenantManagementClient.listEvents).mockClear();
    vi.mocked(relationAdminClient.listMemberships).mockClear();
    vi.mocked(relationAdminClient.createTenantInvitation).mockClear();

    await expect(
      call(router.tenant.listEvents, foreignTenant),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      call(router.tenant.listMembers, foreignTenant),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      call(router.tenant.createInvitation, {
        ...foreignTenant,
        displayName: "Staff",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(tenantManagementClient.listEvents).not.toHaveBeenCalled();
    expect(relationAdminClient.listMemberships).not.toHaveBeenCalled();
    expect(relationAdminClient.createTenantInvitation).not.toHaveBeenCalled();
  });

  it("lists the tenant's members with their display name, role, the time they joined, and their event roles", async () => {
    const list = vi
      .mocked(relationAdminClient.listMemberships)
      .mockResolvedValue({
        memberships: [
          owner,
          {
            ...owner,
            userId: "user-staff",
            tenantRole: Role.STAFF,
            displayName: "佐藤",
            joinedAt: undefined,
            eventRoles: [],
          },
        ],
      } as never);

    await expect(
      call(router.tenant.listMembers, { tenantId }),
    ).resolves.toEqual({
      members: [
        {
          userId: "user-owner",
          displayName: "山田",
          role: "owner",
          joinedAt: "2026-10-01T00:00:00.000Z",
          eventRoles: [{ eventId: "0000000000000001", role: "owner" }],
        },
        {
          userId: "user-staff",
          displayName: "佐藤",
          role: "staff",
          joinedAt: null,
          eventRoles: [],
        },
      ],
    });
    expect(list).toHaveBeenCalledWith({
      filter: { case: "tenantId", value: tenantId },
    });
  });

  it("creates every invitation with the staff role and the trimmed display name, and returns the token once", async () => {
    const create = vi
      .mocked(relationAdminClient.createTenantInvitation)
      .mockResolvedValue({
        invitation: {
          invitationId: "inv-1",
          tenantId,
          tenantRole: Role.STAFF,
          displayName: "鈴木",
          expiresAt: timestampFromDate(new Date("2026-11-07T00:00:00.000Z")),
        },
        invitationToken: "invitation-token",
      } as never);

    await expect(
      call(router.tenant.createInvitation, {
        tenantId,
        displayName: " 鈴木 ",
      }),
    ).resolves.toEqual({
      invitation: {
        invitationId: "inv-1",
        displayName: "鈴木",
        expiresAt: "2026-11-07T00:00:00.000Z",
      },
      invitationToken: "invitation-token",
    });
    expect(create).toHaveBeenCalledWith({
      tenantId,
      tenantRole: Role.STAFF,
      displayName: "鈴木",
    });
  });

  it("refuses a display name longer than 64 characters before calling the gateway", async () => {
    const error = await call(router.tenant.createInvitation, {
      tenantId,
      displayName: "a".repeat(65),
    }).catch((e: unknown) => e);

    expect(error).toMatchObject({ code: "BAD_REQUEST" });
    expect(relationAdminClient.createTenantInvitation).not.toHaveBeenCalled();
  });

  it("changes a member's tenant role", async () => {
    const change = vi
      .mocked(relationAdminClient.changeTenantRole)
      .mockResolvedValue({
        membership: { ...owner, userId: "user-staff" },
      } as never);

    await expect(
      call(router.tenant.changeMemberRole, {
        tenantId,
        userId: "user-staff",
        role: "owner",
      }),
    ).resolves.toMatchObject({ userId: "user-staff", role: "owner" });
    expect(change).toHaveBeenCalledWith({
      tenantId,
      userId: "user-staff",
      tenantRole: Role.OWNER,
    });
  });

  it("removes a member by revoking the tenant membership", async () => {
    const revoke = vi
      .mocked(relationAdminClient.revokeRole)
      .mockResolvedValue({} as never);

    await call(router.tenant.removeMember, { tenantId, userId: "user-staff" });

    expect(revoke).toHaveBeenCalledWith({
      userId: "user-staff",
      scope: { case: "tenantId", value: tenantId },
    });
  });

  it.each([
    [
      "demoting",
      () =>
        call(router.tenant.changeMemberRole, {
          tenantId,
          userId: "user-owner",
          role: "staff",
        }),
    ],
    [
      "removing",
      () =>
        call(router.tenant.removeMember, { tenantId, userId: "user-owner" }),
    ],
  ])(
    "passes the refusal of %s the last owner to the browser as a rejected precondition without the server message",
    async (_, run) => {
      const refusal = new ConnectError(
        "the tenant must keep at least one owner",
        Code.FailedPrecondition,
      );
      vi.mocked(relationAdminClient.changeTenantRole).mockRejectedValue(
        refusal,
      );
      vi.mocked(relationAdminClient.revokeRole).mockRejectedValue(refusal);

      const error = await run().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ORPCError);
      expect(error).toMatchObject({ code: "PRECONDITION_FAILED" });
      expect((error as ORPCError<string, unknown>).message).not.toContain(
        "owner",
      );
    },
  );

  it("grants an event role to a member and returns the member with it", async () => {
    const grant = vi
      .mocked(relationAdminClient.grantEventRole)
      .mockResolvedValue({
        membership: {
          ...owner,
          userId: "user-staff",
          tenantRole: Role.STAFF,
          eventRoles: [{ eventId: "0000000000000002", role: Role.STAFF }],
        },
      } as never);

    await expect(
      call(router.tenant.grantEventRole, {
        eventId: "0000000000000002",
        userId: "user-staff",
        role: "staff",
      }),
    ).resolves.toMatchObject({
      userId: "user-staff",
      eventRoles: [{ eventId: "0000000000000002", role: "staff" }],
    });
    expect(grant).toHaveBeenCalledWith({
      eventId: "0000000000000002",
      userId: "user-staff",
      role: Role.STAFF,
    });
  });

  it("revokes only the event role, leaving the tenant membership", async () => {
    const revoke = vi
      .mocked(relationAdminClient.revokeRole)
      .mockResolvedValue({} as never);

    await call(router.tenant.revokeEventRole, {
      eventId: "0000000000000002",
      userId: "user-staff",
    });

    expect(revoke).toHaveBeenCalledWith({
      userId: "user-staff",
      scope: { case: "eventId", value: "0000000000000002" },
    });
  });

  it("lists the unused invitations without their tokens and revokes one by its ID", async () => {
    vi.mocked(relationAdminClient.listTenantInvitations).mockResolvedValue({
      invitations: [
        {
          invitationId: "inv-1",
          tenantId,
          tenantRole: Role.STAFF,
          displayName: "鈴木",
          expiresAt: undefined,
        },
      ],
    } as never);
    const revoke = vi
      .mocked(relationAdminClient.revokeTenantInvitation)
      .mockResolvedValue({} as never);

    await expect(
      call(router.tenant.listInvitations, { tenantId }),
    ).resolves.toEqual({
      invitations: [
        { invitationId: "inv-1", displayName: "鈴木", expiresAt: null },
      ],
    });
    await call(router.tenant.revokeInvitation, {
      tenantId,
      invitationId: "inv-1",
    });
    expect(revoke).toHaveBeenCalledWith({ tenantId, invitationId: "inv-1" });
  });
});

describe("tenant.acceptInvitation", () => {
  const accept = () => call(router.tenant.acceptInvitation, undefined);
  const pending = () => {
    vi.mocked(pendingInvitationToken).mockResolvedValue("invitation-token");
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(getRegistrationToken).mockResolvedValue("registration-token");
    vi.mocked(authMockingEnabled).mockReturnValue(true);
  };

  it("with the real IdP, sends the browser to start the registration authorization on this host without accepting yet", async () => {
    pending();
    vi.mocked(authMockingEnabled).mockReturnValue(false);

    await expect(accept()).resolves.toEqual({ next: "/auth/join" });
    expect(getRegistrationToken).not.toHaveBeenCalled();
    expect(
      relationRegistrationClient.acceptTenantInvitation,
    ).not.toHaveBeenCalled();
    expect(forgetInvitation).not.toHaveBeenCalled();
  });

  it("with AUTH_MOCKING, accepts the kept invitation for the tenant of the host with a registration token, forgets it, and continues on the management page", async () => {
    pending();
    const acceptTenantInvitation = vi
      .mocked(relationRegistrationClient.acceptTenantInvitation)
      .mockResolvedValue({} as never);

    await expect(accept()).resolves.toEqual({ next: "/management" });
    expect(acceptTenantInvitation).toHaveBeenCalledWith(
      { tenantId: "0123456789abcdef", invitationToken: "invitation-token" },
      { headers: { Authorization: "Bearer registration-token" } },
    );
    expect(forgetInvitation).toHaveBeenCalled();
  });

  it.each<[string, string | undefined, string | undefined]>([
    ["no invitation is kept", undefined, "0123456789abcdef"],
    ["the host is not a tenant", "invitation-token", undefined],
  ])(
    "answers not found without calling the gateway when %s",
    async (_, token, tenantId) => {
      vi.mocked(pendingInvitationToken).mockResolvedValue(token);
      vi.mocked(requestTenantId).mockResolvedValue(tenantId);

      await expect(accept()).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(getRegistrationToken).not.toHaveBeenCalled();
      expect(
        relationRegistrationClient.acceptTenantInvitation,
      ).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["an unusable invitation", Code.PermissionDenied, "FORBIDDEN"],
    ["an existing membership", Code.FailedPrecondition, "PRECONDITION_FAILED"],
  ])(
    "passes the refusal of %s to the browser by its code without the server message and keeps the invitation",
    async (_, code, expected) => {
      pending();
      vi.mocked(
        relationRegistrationClient.acceptTenantInvitation,
      ).mockRejectedValue(
        new ConnectError("invitation token is invalid", code),
      );

      const error = await accept().catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ORPCError);
      expect(error).toMatchObject({ code: expected });
      expect((error as ORPCError<string, unknown>).message).not.toContain(
        "invitation token",
      );
      expect(forgetInvitation).not.toHaveBeenCalled();
    },
  );
});

const protoDevice = create(EdgeDeviceSchema, {
  edgeDeviceId: "0123456789abcdef",
  name: "受付カメラ",
  kind: EdgeDeviceKind.OBSERVATION_PAGE,
  online: false,
  lastHeartbeatAt: timestampFromDate(new Date("2026-06-14T10:00:00.000Z")),
  observationPoints: [{ observationPointId: "1111111111111111", name: "受付" }],
});
const wireDevice = {
  edgeDeviceId: "0123456789abcdef",
  name: "受付カメラ",
  kind: "observation_page",
  cameraLinks: [],
  online: false,
  lastHeartbeatAt: "2026-06-14T10:00:00.000Z",
  observationPoints: [{ observationPointId: "1111111111111111", name: "受付" }],
};
const protoCamera = create(EdgeDeviceSchema, {
  edgeDeviceId: "0123456789abcdee",
  name: "ESP32 カメラ",
  kind: EdgeDeviceKind.CAMERA,
  online: true,
  lastHeartbeatAt: timestampFromDate(new Date("2026-06-14T10:00:00.000Z")),
  cameraLinks: [
    {
      cameraEdgeDeviceId: "0123456789abcdee",
      observationPageEdgeDeviceId: "0123456789abcdef",
    },
  ],
});
const wireCamera = {
  edgeDeviceId: "0123456789abcdee",
  name: "ESP32 カメラ",
  kind: "camera",
  cameraLinks: [
    {
      cameraEdgeDeviceId: "0123456789abcdee",
      observationPageEdgeDeviceId: "0123456789abcdef",
    },
  ],
  online: null,
  lastHeartbeatAt: null,
  observationPoints: [],
};

const protoPageWithCamera = create(EdgeDeviceSchema, {
  ...protoDevice,
  cameraLinks: [
    create(CameraLinkSchema, {
      cameraEdgeDeviceId: protoCamera.edgeDeviceId,
      observationPageEdgeDeviceId: protoDevice.edgeDeviceId,
    }),
  ],
});

describe("guest", () => {
  it("opens the guest page with the QR location and session and returns the known components in order", async () => {
    const open = vi.spyOn(guestPageClient, "openGuestPage").mockResolvedValue(
      create(OpenGuestPageResponseSchema, {
        eventName: "Event A",
        components: [
          GuestComponent.STAFF_MESSAGES,
          GuestComponent.UNSPECIFIED,
          GuestComponent.CROWD,
        ],
      }),
    );

    await expect(
      call(router.guest.openGuestPage, {
        eventId,
        qrLocationId: "gate east",
        sessionId: "session-1",
      }),
    ).resolves.toEqual({
      eventName: "Event A",
      components: ["staffMessages", "crowd"],
    });
    expect(open).toHaveBeenCalledWith({
      eventId,
      qrLocationId: "gate east",
      sessionId: "session-1",
    });
  });

  it("returns the event page with the guide map in the order the guest service gives", async () => {
    vi.spyOn(guestPageClient, "openGuestPage").mockResolvedValue(
      create(OpenGuestPageResponseSchema, {
        components: [
          GuestComponent.QUEUES,
          GuestComponent.GUIDE_MAP,
          GuestComponent.CROWD,
        ],
      }),
    );

    await expect(
      call(router.guest.openGuestPage, {
        eventId,
        qrLocationId: "",
        sessionId: "session-1",
      }),
    ).resolves.toEqual({
      eventName: "",
      components: ["queues", "guideMap", "crowd"],
    });
  });

  it("reads the event page components from the guest settings", async () => {
    const get = vi
      .spyOn(guestSettingsClient, "getGuestSettings")
      .mockResolvedValue(
        create(GuestSettingsSchema, {
          eventId,
          eventPageComponents: [
            GuestComponent.STAFF_MESSAGES,
            GuestComponent.GUIDE_MAP,
          ],
        }),
      );

    await expect(
      call(router.guest.getEventPageComponents, { eventId }),
    ).resolves.toEqual({ components: ["staffMessages", "guideMap"] });
    expect(get).toHaveBeenCalledWith({ eventId });
  });

  it("replaces the event page components and sends the QR page compositions back unchanged", async () => {
    const pageCompositions = [
      { kind: "gate", components: [GuestComponent.QUEUES] },
    ];
    vi.spyOn(guestSettingsClient, "getGuestSettings").mockResolvedValue(
      create(GuestSettingsSchema, {
        eventId,
        pageCompositions,
        eventPageComponents: [GuestComponent.GUIDE_MAP],
      }),
    );
    const update = vi
      .spyOn(guestSettingsClient, "updateGuestSettings")
      .mockResolvedValue(
        create(GuestSettingsSchema, {
          eventId,
          pageCompositions,
          eventPageComponents: [GuestComponent.CROWD, GuestComponent.QUEUES],
        }),
      );

    await expect(
      call(router.guest.updateEventPageComponents, {
        eventId,
        components: ["crowd", "queues"],
      }),
    ).resolves.toEqual({ components: ["crowd", "queues"] });
    expect(update).toHaveBeenCalledWith({
      eventId,
      pageCompositions: [
        expect.objectContaining({
          kind: "gate",
          components: [GuestComponent.QUEUES],
        }),
      ],
      eventPageComponents: [GuestComponent.CROWD, GuestComponent.QUEUES],
    });
  });

  it("lists the issued URLs with only their QR location and path", async () => {
    const list = vi
      .spyOn(guestSettingsClient, "listIssuedUrls")
      .mockResolvedValue(
        create(ListIssuedUrlsResponseSchema, {
          issuedUrls: [
            {
              qrLocationId: "qr-1",
              name: "Front gate",
              kind: "gate",
              path: `/event/${eventId}/guest/qr-1`,
            },
          ],
        }),
      );

    await expect(
      call(router.guest.listIssuedUrls, { eventId }),
    ).resolves.toEqual({
      issuedUrls: [
        { qrLocationId: "qr-1", path: `/event/${eventId}/guest/qr-1` },
      ],
    });
    expect(list).toHaveBeenCalledWith({ eventId });
  });

  it.each([
    ["no component", []],
    ["a repeated component", ["crowd", "crowd"]],
    ["an unknown component", ["weather"]],
  ])(
    "rejects an event page with %s before calling the guest service",
    async (_, components) => {
      const update = vi.spyOn(guestSettingsClient, "updateGuestSettings");

      await expect(
        call(router.guest.updateEventPageComponents, {
          eventId,
          components: components as never,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(update).not.toHaveBeenCalled();
    },
  );

  it("returns the crowd with its time as plain values and drops entries without a level or target", async () => {
    const getCrowd = vi.spyOn(guestPageClient, "getCrowd").mockResolvedValue(
      create(GetCrowdResponseSchema, {
        takenAt: timestampFromDate(new Date("2026-06-15T05:28:00Z")),
        crowd: [
          {
            target: { case: "pointId", value: "p1" },
            displayName: "Entrance gate",
            level: CrowdLevel.HIGH,
            danger: true,
          },
          {
            target: { case: "routeId", value: "r1" },
            displayName: "Corridor",
            level: CrowdLevel.LOW,
          },
          {
            target: { case: "pointId", value: "p2" },
            displayName: "Unknown",
            level: CrowdLevel.UNSPECIFIED,
          },
          { displayName: "No target", level: CrowdLevel.MID },
        ],
      }),
    );

    await expect(
      call(router.guest.getCrowd, { eventId, language: "en" }),
    ).resolves.toEqual({
      takenAt: "2026-06-15T05:28:00.000Z",
      crowd: [
        {
          id: "pointId:p1",
          name: "Entrance gate",
          level: "high",
          danger: true,
        },
        { id: "routeId:r1", name: "Corridor", level: "low", danger: false },
      ],
    });
    expect(getCrowd).toHaveBeenCalledWith({ eventId, language: "en" });
  });

  it("asks the guest service for the guide map of the QR location and returns it as the layout of the guest page", async () => {
    const getGuideMap = vi
      .spyOn(guestPageClient, "getGuideMap")
      .mockResolvedValue(
        create(GetGuideMapResponseSchema, {
          graph: {
            points: [{ pointId: "n_6f8f9cc6", labels: { ja: "ラウンジ" } }],
            groups: [{ groupId: "g_c6f20eff", labels: { ja: "4F" } }],
          },
          layout: { groups: [{ groupId: "g_c6f20eff" }] },
          currentPointId: "n_6f8f9cc6",
        }),
      );

    await expect(
      call(router.guest.getGuideMap, {
        eventId,
        qrLocationId: "a84d0e6c2b9f1735",
      }),
    ).resolves.toEqual({
      graph: {
        points: [{ pointId: "n_6f8f9cc6", labels: { ja: "ラウンジ" } }],
        groups: [{ groupId: "g_c6f20eff", labels: { ja: "4F" } }],
      },
      layout: {
        version: 1,
        groups: [{ groupId: "g_c6f20eff" }],
        objects: [],
        north: 0,
        scale: 0,
      },
      currentPointId: "n_6f8f9cc6",
    });
    expect(getGuideMap).toHaveBeenCalledWith({
      eventId,
      qrLocationId: "a84d0e6c2b9f1735",
    });
  });

  it("passes an event without a guide map to the browser as not found", async () => {
    vi.spyOn(guestPageClient, "getGuideMap").mockRejectedValue(
      new ConnectError("guide map not found", Code.NotFound),
    );

    await expect(
      call(router.guest.getGuideMap, { eventId }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("returns the queues with their gates and without the turnaround count", async () => {
    vi.spyOn(guestPageClient, "getQueues").mockResolvedValue(
      create(GetQueuesResponseSchema, {
        queues: [
          {
            queueId: "q1",
            displayName: "Merch",
            waitTimeMinutes: 12.2,
            turnaroundCount: 3,
            gates: [
              { pointId: "g1", displayName: "West gate", recommended: true },
            ],
          },
        ],
      }),
    );

    await expect(
      call(router.guest.getQueues, { eventId, language: "ja" }),
    ).resolves.toEqual({
      queues: [
        {
          queueId: "q1",
          name: "Merch",
          waitTimeMinutes: 12.2,
          gates: [{ pointId: "g1", name: "West gate", recommended: true }],
        },
      ],
    });
  });

  it("returns the guest messages with their sent time as plain values", async () => {
    vi.spyOn(guestPageClient, "listGuestMessages").mockResolvedValue(
      create(ListGuestMessagesResponseSchema, {
        messages: [
          {
            messageId: "m1",
            body: "Hello",
            sentAt: timestampFromDate(new Date("2026-06-15T04:05:00Z")),
          },
          { messageId: "m2", body: "No time" },
        ],
      }),
    );

    await expect(
      call(router.guest.listGuestMessages, { eventId }),
    ).resolves.toEqual({
      messages: [
        { messageId: "m1", body: "Hello", sentAt: "2026-06-15T04:05:00.000Z" },
        { messageId: "m2", body: "No time", sentAt: null },
      ],
    });
  });

  it("passes an argument rejected by the guest service to the browser as its code", async () => {
    vi.spyOn(guestPageClient, "getQueues").mockRejectedValue(
      new ConnectError("event_id is required", Code.InvalidArgument),
    );

    await expect(
      call(router.guest.getQueues, { eventId, language: "ja" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("observation.registerEdgeDevice", () => {
  const register = (input: {
    name: string;
    kind?: "observation_page" | "camera";
    linkedObservationPageEdgeDeviceId?: string;
  }) => call(router.observation.registerEdgeDevice, { eventId, ...input });

  it("registers an observation page by its trimmed name alone with the console credentials and returns the device and its observation page path", async () => {
    const consoleRegister = vi
      .spyOn(consoleEdgeDeviceClient, "registerEdgeDevice")
      .mockResolvedValue(
        create(RegisterEdgeDeviceResponseSchema, {
          device: protoDevice,
          observationPagePath: `/event/${eventId}/observation/0123456789abcdef`,
        }),
      );
    const edgeRegister = vi.spyOn(edgeEdgeDeviceClient, "registerEdgeDevice");

    await expect(
      register({
        name: " 受付カメラ ",
        linkedObservationPageEdgeDeviceId: "",
      } as never),
    ).resolves.toEqual({
      device: wireDevice,
      observationPagePath: `/event/${eventId}/observation/0123456789abcdef`,
    });
    expect(consoleRegister).toHaveBeenCalledWith({
      eventId,
      name: "受付カメラ",
      kind: EdgeDeviceKind.OBSERVATION_PAGE,
      linkedObservationPageEdgeDeviceId: "",
    });
    expect(edgeRegister).not.toHaveBeenCalled();
  });

  it("registers a camera linked to an observation page and adds it to the delegation", async () => {
    vi.mocked(addCameraToConnectionDelegation).mockClear();
    const consoleRegister = vi
      .spyOn(consoleEdgeDeviceClient, "registerEdgeDevice")
      .mockResolvedValue(
        create(RegisterEdgeDeviceResponseSchema, {
          device: protoCamera,
          observationPagePath: "",
        }),
      );

    await expect(
      register({
        name: " ESP32 カメラ ",
        kind: "camera",
        linkedObservationPageEdgeDeviceId: protoDevice.edgeDeviceId,
      }),
    ).resolves.toEqual({ device: wireCamera, observationPagePath: "" });
    expect(consoleRegister).toHaveBeenCalledWith({
      eventId,
      name: "ESP32 カメラ",
      kind: EdgeDeviceKind.CAMERA,
      linkedObservationPageEdgeDeviceId: protoDevice.edgeDeviceId,
    });
    expect(addCameraToConnectionDelegation).toHaveBeenCalledWith(
      eventId,
      protoDevice.edgeDeviceId,
      protoCamera.edgeDeviceId,
    );
  });

  it.each([
    { name: " " },
    {
      name: "ESP32 カメラ",
      kind: "camera",
    },
    {
      name: "受付カメラ",
      kind: "observation_page",
      linkedObservationPageEdgeDeviceId: "1111111111111111",
    },
  ])(
    "rejects %j as a bad request without reaching the gateway",
    async (input) => {
      const consoleRegister = vi.spyOn(
        consoleEdgeDeviceClient,
        "registerEdgeDevice",
      );

      await expect(register(input as never)).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(consoleRegister).not.toHaveBeenCalled();
    },
  );

  it("passes an argument rejected by the gateway to the browser as its code without the server message", async () => {
    vi.spyOn(consoleEdgeDeviceClient, "registerEdgeDevice").mockRejectedValue(
      new ConnectError("edge device name is required", Code.InvalidArgument),
    );

    const error = await register({
      name: "受付カメラ",
    }).catch((e: unknown) => e);

    expect(error).toMatchObject({ code: "BAD_REQUEST" });
    expect((error as ORPCError<string, unknown>).message).not.toContain(
      "edge device name is required",
    );
  });
});

describe("observation.unregisterEdgeDevice", () => {
  const unregister = (edgeDeviceId = "0123456789abcdef") =>
    call(router.observation.unregisterEdgeDevice, {
      eventId,
      edgeDeviceId,
    });

  const stubIdp = () => {
    vi.stubEnv("AUTH_IDP_ISSUER", "https://idp.test");
    vi.stubEnv("AUTH_IDP_CLIENT_ID", "console-ui");
    vi.stubEnv("AUTH_IDP_CLIENT_SECRET", "console-secret");
    vi.mocked(getAccessToken).mockResolvedValue("staff-token");
  };

  it("unregisters an observation page with the console credentials without revoking a device authorization", async () => {
    const consoleList = vi
      .spyOn(consoleEdgeDeviceClient, "listEdgeDevices")
      .mockResolvedValue(
        create(ListEdgeDevicesResponseSchema, { devices: [protoDevice] }),
      );
    const consoleUnregister = vi
      .spyOn(consoleEdgeDeviceClient, "unregisterEdgeDevice")
      .mockResolvedValue(
        create(UnregisterEdgeDeviceResponseSchema, { device: protoDevice }),
      );
    const edgeUnregister = vi.spyOn(
      edgeEdgeDeviceClient,
      "unregisterEdgeDevice",
    );
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(unregister()).resolves.toBeUndefined();
    expect(consoleList).toHaveBeenCalledWith({ eventId });
    expect(consoleUnregister).toHaveBeenCalledWith({
      eventId,
      edgeDeviceId: "0123456789abcdef",
    });
    expect(edgeUnregister).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("revokes the camera device authorization before unregistering it", async () => {
    stubIdp();
    const order: string[] = [];
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockImplementation(
      async () => {
        order.push("list");
        return create(ListEdgeDevicesResponseSchema, {
          devices: [protoCamera],
        });
      },
    );
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => {
        order.push("revoke");
        return new Response(null, { status: 204 });
      });
    const consoleUnregister = vi
      .spyOn(consoleEdgeDeviceClient, "unregisterEdgeDevice")
      .mockImplementation(async () => {
        order.push("unregister");
        return create(UnregisterEdgeDeviceResponseSchema, {
          device: protoCamera,
        });
      });

    await expect(unregister("0123456789abcdee")).resolves.toBeUndefined();
    expect(order).toEqual(["list", "revoke", "unregister"]);
    expect(revokeMachineSessionsForEdge).toHaveBeenCalledWith(
      eventId,
      "0123456789abcdee",
    );
    expect(deleteConnectionDelegationsForCamera).toHaveBeenCalledWith(
      eventId,
      "0123456789abcdee",
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://idp.test/api/device-authorization/revoke",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          event_id: eventId,
          edge_device_id: "0123456789abcdee",
          permanent: true,
        }),
      }),
    );
    expect(consoleUnregister).toHaveBeenCalledOnce();
  });

  it("does not unregister a camera when the device authorization cannot be revoked", async () => {
    stubIdp();
    const order: string[] = [];
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockImplementation(
      async () => {
        order.push("list");
        return create(ListEdgeDevicesResponseSchema, {
          devices: [protoCamera],
        });
      },
    );
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      order.push("revoke");
      return new Response("idp unavailable", { status: 503 });
    });
    const consoleUnregister = vi.spyOn(
      consoleEdgeDeviceClient,
      "unregisterEdgeDevice",
    );

    await expect(unregister("0123456789abcdee")).rejects.toMatchObject({
      code: "BAD_GATEWAY",
    });
    expect(order).toEqual(["list", "revoke"]);
    expect(consoleUnregister).not.toHaveBeenCalled();
  });

  it("passes an already unregistered device to the browser as a rejected precondition", async () => {
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, { devices: [protoDevice] }),
    );
    vi.spyOn(consoleEdgeDeviceClient, "unregisterEdgeDevice").mockRejectedValue(
      new ConnectError("edge device is unregistered", Code.FailedPrecondition),
    );

    await expect(unregister()).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
  });
});

describe("observation settings", () => {
  it.each([
    { eventType: EventType.UNSPECIFIED, expected: null },
    { eventType: EventType.SHORT_TERM, expected: "shortTerm" },
    { eventType: EventType.LONG_TERM, expected: "longTerm" },
  ])(
    "returns the settings with event type $eventType as $expected using the console credentials",
    async ({ eventType, expected }) => {
      const get = vi
        .spyOn(consoleObservationSettingsClient, "getObservationSettings")
        .mockResolvedValue(
          create(GetObservationSettingsResponseSchema, {
            settings: {
              historyWindowDays: 30,
              eventType,
              restrictionProposalsEnabled: true,
            },
          }),
        );

      await expect(
        call(router.observation.getSettings, { eventId }),
      ).resolves.toEqual({
        historyWindowDays: 30,
        eventType: expected,
        restrictionProposalsEnabled: true,
      });
      expect(get).toHaveBeenCalledWith({ eventId });
    },
  );

  it.each([true, false])(
    "replaces every setting at once with restriction proposals %s and returns the stored settings",
    async (restrictionProposalsEnabled) => {
      const update = vi
        .spyOn(consoleObservationSettingsClient, "updateObservationSettings")
        .mockResolvedValue(
          create(UpdateObservationSettingsResponseSchema, {
            settings: {
              historyWindowDays: 14,
              eventType: EventType.LONG_TERM,
              restrictionProposalsEnabled,
            },
          }),
        );

      await expect(
        call(router.observation.updateSettings, {
          eventId,
          historyWindowDays: 14,
          eventType: "longTerm",
          restrictionProposalsEnabled,
        }),
      ).resolves.toEqual({
        historyWindowDays: 14,
        eventType: "longTerm",
        restrictionProposalsEnabled,
      });
      expect(update).toHaveBeenCalledWith({
        eventId,
        settings: {
          historyWindowDays: 14,
          eventType: EventType.LONG_TERM,
          restrictionProposalsEnabled,
        },
      });
    },
  );

  it.each([
    ...[
      { historyWindowDays: 0, eventType: "shortTerm" },
      { historyWindowDays: 1.5, eventType: "shortTerm" },
      { historyWindowDays: 2 ** 31, eventType: "shortTerm" },
      { historyWindowDays: 30, eventType: "unspecified" },
      { historyWindowDays: 30, eventType: null },
    ].map((input) => ({ ...input, restrictionProposalsEnabled: false })),
    { historyWindowDays: 30, eventType: "shortTerm" },
  ])(
    "rejects %j as a bad request without reaching the gateway",
    async (input) => {
      const update = vi.spyOn(
        consoleObservationSettingsClient,
        "updateObservationSettings",
      );

      await expect(
        call(router.observation.updateSettings, {
          eventId,
          ...input,
        } as never),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(update).not.toHaveBeenCalled();
    },
  );

  it("passes settings rejected by the gateway to the browser as a bad request without the server message", async () => {
    vi.spyOn(
      consoleObservationSettingsClient,
      "updateObservationSettings",
    ).mockRejectedValue(
      new ConnectError(
        "history_window_days must be positive",
        Code.InvalidArgument,
      ),
    );

    const error = await call(router.observation.updateSettings, {
      eventId,
      historyWindowDays: 30,
      eventType: "shortTerm",
      restrictionProposalsEnabled: false,
    }).catch((e: unknown) => e);

    expect(error).toMatchObject({ code: "BAD_REQUEST" });
    expect((error as ORPCError<string, unknown>).message).not.toContain(
      "history_window_days",
    );
  });
});

describe("observation.getFlowDiagnostics", () => {
  it("returns the flow element states of the latest cycle by point or route with the axes as names and unspecified values as null", async () => {
    const get = vi
      .spyOn(consoleStatusQueryClient, "getEventOverview")
      .mockResolvedValue(
        create(GetEventOverviewResponseSchema, {
          overview: {
            flowElementStates: [
              {
                target: { case: "pointId", value: "gate" },
                observation: FlowObservationState.HOLD,
                history: FlowHistoryTier.WINDOW_ONLY,
                linePoints: 1,
                skipped: [
                  FlowJudgement.SURGE,
                  FlowJudgement.UNSPECIFIED,
                  FlowJudgement.PUNCTURE,
                ],
              },
              { target: { case: "routeId", value: "hall" } },
              { observation: FlowObservationState.OK },
            ],
          },
        }),
      );

    await expect(
      call(router.observation.getFlowDiagnostics, { eventId }),
    ).resolves.toMatchObject({
      flowElementStates: [
        {
          target: { kind: "point", id: "gate" },
          observation: "hold",
          history: "windowOnly",
          linePoints: 1,
          skipped: ["surge", "puncture"],
        },
        {
          target: { kind: "route", id: "hall" },
          observation: null,
          history: null,
          linePoints: 0,
          skipped: [],
        },
      ],
    });
    expect(get).toHaveBeenCalledWith({ eventId });
  });

  it("returns the warnings and the latest and last optimized cycles with their reasons", async () => {
    vi.spyOn(consoleStatusQueryClient, "getEventOverview").mockResolvedValue(
      create(GetEventOverviewResponseSchema, {
        overview: {
          flowWarnings: [
            {
              code: FlowWarningCode.PARTIAL_COMBINED_TRIGGER,
              context: { edge_id: "hall", held: "SURGE" },
            },
            { code: FlowWarningCode.UNSPECIFIED },
          ],
          latestFlowCycle: {
            verdict: FlowVerdict.SKIPPED_COOLDOWN,
            judgedAt: { seconds: BigInt(1_800_000_060) },
            triggerEvidences: [
              {
                source: FlowTriggerEvidenceSource.SURGE,
                occurredAt: { seconds: BigInt(1_800_000_000) },
                target: { case: "routeId", value: "hall" },
                queued: true,
              },
              { source: FlowTriggerEvidenceSource.UNSPECIFIED },
            ],
          },
          lastOptimizedFlowCycle: {
            verdict: FlowVerdict.OPTIMIZED,
            judgedAt: { seconds: BigInt(1_800_000_000) },
            triggerEvidences: [
              {
                source: FlowTriggerEvidenceSource.SURGE,
                occurredAt: { seconds: BigInt(1_800_000_000) },
                target: { case: "routeId", value: "hall" },
                metricValue: 12.5,
                thresholdValue: 0,
              },
              {
                source: FlowTriggerEvidenceSource.DANGER,
                occurredAt: { seconds: BigInt(1_800_000_000) },
                target: { case: "pointId", value: "gate" },
              },
              {
                source: FlowTriggerEvidenceSource.ONE_WAY_REVIEW,
                occurredAt: { seconds: BigInt(1_800_000_000) },
                target: { case: "routeId", value: "hall" },
              },
            ],
            fallbacks: [
              {
                kind: FlowFallbackKind.INFEASIBLE_LP_RELAXED,
                reason: "raised hall",
                affectedPointIds: ["gate"],
                affectedRouteIds: ["hall"],
              },
              {
                kind: FlowFallbackKind.WARMUP_SHORTENED,
                reason: "short history",
              },
            ],
            reproductionError: 0.77,
          },
        },
      }),
    );

    await expect(
      call(router.observation.getFlowDiagnostics, { eventId }),
    ).resolves.toEqual({
      flowElementStates: [],
      flowWarnings: [
        {
          code: "partialCombinedTrigger",
          context: { edge_id: "hall", held: "SURGE" },
        },
      ],
      latestCycle: {
        verdict: "skippedCooldown",
        judgedAt: "2027-01-15T08:01:00.000Z",
        triggerEvidences: [
          {
            source: "surge",
            occurredAt: "2027-01-15T08:00:00.000Z",
            target: { kind: "route", id: "hall" },
            metricValue: null,
            thresholdValue: null,
            durationMin: null,
            queued: true,
          },
        ],
        fallbacks: [],
        reproductionError: null,
        proposals: null,
      },
      lastOptimizedCycle: {
        verdict: "optimized",
        judgedAt: "2027-01-15T08:00:00.000Z",
        triggerEvidences: [
          {
            source: "surge",
            occurredAt: "2027-01-15T08:00:00.000Z",
            target: { kind: "route", id: "hall" },
            metricValue: 12.5,
            thresholdValue: 0,
            durationMin: null,
            queued: false,
          },
          {
            source: "danger",
            occurredAt: "2027-01-15T08:00:00.000Z",
            target: { kind: "point", id: "gate" },
            metricValue: null,
            thresholdValue: null,
            durationMin: null,
            queued: false,
          },
          {
            source: "oneWayReview",
            occurredAt: "2027-01-15T08:00:00.000Z",
            target: { kind: "route", id: "hall" },
            metricValue: null,
            thresholdValue: null,
            durationMin: null,
            queued: false,
          },
        ],
        fallbacks: [
          {
            kind: "infeasibleLpRelaxed",
            reason: "raised hall",
            affectedTargets: [
              { kind: "point", id: "gate" },
              { kind: "route", id: "hall" },
            ],
          },
          {
            kind: "warmupShortened",
            reason: "short history",
            affectedTargets: [],
          },
        ],
        reproductionError: 0.77,
        proposals: null,
      },
      routeControls: [],
      dangerFlags: [],
    });
  });

  it("returns the proposals of a cycle with their directions relative to the route and drops unknown kinds", async () => {
    vi.spyOn(consoleStatusQueryClient, "getEventOverview").mockResolvedValue(
      create(GetEventOverviewResponseSchema, {
        overview: {
          lastOptimizedFlowCycle: {
            verdict: FlowVerdict.OPTIMIZED,
            proposals: {
              directionProposals: [
                {
                  routeId: "hall",
                  proposedDirection: RouteDirection.TO_FROM,
                  change: FlowDirectionChange.CONVERT_ONE_WAY,
                  confidence: 0.8,
                },
                {
                  routeId: "aisle",
                  proposedDirection: RouteDirection.BOTH_WAYS,
                  change: FlowDirectionChange.RELEASE_ONE_WAY,
                  confidence: 0.6,
                },
                {
                  routeId: "unknown",
                  proposedDirection: RouteDirection.UNSPECIFIED,
                  change: FlowDirectionChange.FLIP_ONE_WAY,
                },
              ],
              restrictionProposals: [
                {
                  routeId: "stairs",
                  action: FlowRestrictionAction.LIMIT,
                  limitValue: 30,
                  limitRatio: 0.5,
                  reason: FlowRestrictionReason.OVERLOAD,
                  confidence: 0.7,
                },
                { routeId: "x", action: FlowRestrictionAction.UNSPECIFIED },
              ],
              detourProposals: [
                {
                  originRouteId: "hall",
                  routeIds: ["aisle", "lobby"],
                  confidence: 0.5,
                },
              ],
            },
          },
        },
      }),
    );

    const result = await call(router.observation.getFlowDiagnostics, {
      eventId,
    });

    expect(result.lastOptimizedCycle?.proposals).toEqual({
      direction: [
        {
          routeId: "hall",
          proposedDirection: "toFrom",
          change: "convertOneWay",
          confidence: 0.8,
        },
        {
          routeId: "aisle",
          proposedDirection: "bothWays",
          change: "releaseOneWay",
          confidence: 0.6,
        },
      ],
      restriction: [
        {
          routeId: "stairs",
          action: "limit",
          limitValue: 30,
          limitRatio: 0.5,
          reason: "overload",
          confidence: 0.7,
        },
      ],
      detour: [
        {
          originRouteId: "hall",
          routeIds: ["aisle", "lobby"],
          confidence: 0.5,
        },
      ],
    });
  });

  it("returns each route's direction, capacity with its source and closure, and only the raised danger flags", async () => {
    vi.spyOn(consoleStatusQueryClient, "getEventOverview").mockResolvedValue(
      create(GetEventOverviewResponseSchema, {
        overview: {
          routeControls: [
            {
              routeId: "hall",
              directionAttribute: DirectionAttribute.BOTH_WAYS,
              directionChangeable: true,
              currentDirection: RouteDirection.FROM_TO,
              capacity: { value: 42, source: RouteCapacitySource.HISTORY },
              restriction: {
                closed: true,
                operatedBy: "staff-1",
                operatedAt: { seconds: BigInt(1_800_000_000) },
              },
            },
            {
              routeId: "aisle",
              directionAttribute: DirectionAttribute.BOTH_WAYS,
              directionChangeable: true,
              currentDirection: RouteDirection.BOTH_WAYS,
              restriction: { closed: false, operatedBy: "staff-2" },
            },
            {
              routeId: "stairs",
              directionAttribute: DirectionAttribute.ONE_WAY,
              currentDirection: RouteDirection.FROM_TO,
            },
          ],
          dangerFlags: [
            {
              target: { case: "routeId", value: "gone" },
              active: true,
              operatedBy: "staff-1",
              operatedAt: { seconds: BigInt(1_800_000_000) },
            },
            { target: { case: "pointId", value: "gate" }, active: false },
          ],
        },
      }),
    );

    const result = await call(router.observation.getFlowDiagnostics, {
      eventId,
    });

    expect(result.routeControls).toEqual([
      {
        routeId: "hall",
        authoredDirection: "bothWays",
        directionChangeable: true,
        currentDirection: "fromTo",
        capacity: { value: 42, source: "history" },
        closure: {
          operatedBy: "staff-1",
          operatedAt: "2027-01-15T08:00:00.000Z",
        },
      },
      {
        routeId: "aisle",
        authoredDirection: "bothWays",
        directionChangeable: true,
        currentDirection: "bothWays",
        capacity: null,
        closure: null,
      },
      {
        routeId: "stairs",
        authoredDirection: "oneWay",
        directionChangeable: false,
        currentDirection: "fromTo",
        capacity: null,
        closure: null,
      },
    ]);
    expect(result.dangerFlags).toEqual([
      {
        target: { kind: "route", id: "gone" },
        operatedBy: "staff-1",
        operatedAt: "2027-01-15T08:00:00.000Z",
      },
    ]);
  });

  it("returns no cycles before the first judgement", async () => {
    vi.spyOn(consoleStatusQueryClient, "getEventOverview").mockResolvedValue(
      create(GetEventOverviewResponseSchema, { overview: {} }),
    );

    await expect(
      call(router.observation.getFlowDiagnostics, { eventId }),
    ).resolves.toMatchObject({ latestCycle: null, lastOptimizedCycle: null });
  });
});

describe("observation credentials by caller", () => {
  it("lists edge devices with the console credentials", async () => {
    const consoleList = vi
      .spyOn(consoleEdgeDeviceClient, "listEdgeDevices")
      .mockResolvedValue(
        create(ListEdgeDevicesResponseSchema, { devices: [protoDevice] }),
      );
    const edgeList = vi.spyOn(edgeEdgeDeviceClient, "listEdgeDevices");

    await expect(
      call(router.observation.listEdgeDevices, { eventId }),
    ).resolves.toEqual({ devices: [wireDevice] });
    expect(consoleList).toHaveBeenCalledOnce();
    expect(edgeList).not.toHaveBeenCalled();
  });

  it("maps camera devices with their kind, camera links, and no online value", async () => {
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, {
        devices: [protoDevice, protoCamera],
      }),
    );

    await expect(
      call(router.observation.listEdgeDevices, { eventId }),
    ).resolves.toEqual({ devices: [wireDevice, wireCamera] });
  });

  it("adds the camera authorization state from the IdP to camera devices", async () => {
    vi.stubEnv("AUTH_IDP_ISSUER", "https://idp.test");
    vi.mocked(authMockingEnabled).mockReturnValue(false);
    vi.mocked(getAccessToken).mockResolvedValue("staff-token");
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, {
        devices: [protoDevice, protoCamera],
      }),
    );
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        devices: [
          { edge_device_id: wireCamera.edgeDeviceId, state: "suspended" },
        ],
      }),
    );

    await expect(
      call(router.observation.listEdgeDevices, { eventId }),
    ).resolves.toEqual({
      devices: [wireDevice, { ...wireCamera, authorizationState: "suspended" }],
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://idp.test/api/device-authorization/status",
      expect.objectContaining({
        body: JSON.stringify({
          event_id: eventId,
          edge_device_ids: [wireCamera.edgeDeviceId],
        }),
      }),
    );
  });

  it("lists camera devices without an authorization state when the IdP cannot report it", async () => {
    vi.stubEnv("AUTH_IDP_ISSUER", "https://idp.test");
    vi.mocked(authMockingEnabled).mockReturnValue(false);
    vi.mocked(getAccessToken).mockResolvedValue("staff-token");
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, {
        devices: [protoDevice, protoCamera],
      }),
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 404 }),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      call(router.observation.listEdgeDevices, { eventId }),
    ).resolves.toEqual({ devices: [wireDevice, wireCamera] });
  });

  it("lists the observation points of the edge device with the edge credentials", async () => {
    const edgeList = vi
      .spyOn(edgeEdgeDeviceClient, "listEdgeDeviceObservationPoints")
      .mockResolvedValue(
        create(ListEdgeDeviceObservationPointsResponseSchema, {
          observationPoints: protoDevice.observationPoints,
        }),
      );
    const consoleList = vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices");

    await expect(
      call(router.observation.listObservationPoints, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
      }),
    ).resolves.toEqual({ observationPoints: wireDevice.observationPoints });
    expect(edgeList).toHaveBeenCalledWith({
      eventId,
      edgeDeviceId: "0123456789abcdef",
    });
    expect(consoleList).not.toHaveBeenCalled();
  });

  it("adds an observation point to the edge device with the edge credentials", async () => {
    const add = vi
      .spyOn(edgeEdgeDeviceClient, "addObservationPoint")
      .mockResolvedValue(
        create(AddObservationPointResponseSchema, {
          point: { observationPointId: "1111111111111111", name: "受付" },
        }),
      );
    const consoleAdd = vi.spyOn(consoleEdgeDeviceClient, "addObservationPoint");

    await expect(
      call(router.observation.addObservationPoint, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
        name: "  受付 ",
      }),
    ).resolves.toEqual({
      point: { observationPointId: "1111111111111111", name: "受付" },
    });
    expect(add).toHaveBeenCalledWith({
      eventId,
      edgeDeviceId: "0123456789abcdef",
      name: "受付",
    });
    expect(consoleAdd).not.toHaveBeenCalled();
  });

  it("passes a duplicate observation point name to the browser as a conflict", async () => {
    vi.spyOn(edgeEdgeDeviceClient, "addObservationPoint").mockRejectedValue(
      new ConnectError("name already exists", Code.AlreadyExists),
    );

    await expect(
      call(router.observation.addObservationPoint, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
        name: "受付",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("refuses a blank observation point name before reaching the gateway", async () => {
    const add = vi.spyOn(edgeEdgeDeviceClient, "addObservationPoint");

    await expect(
      call(router.observation.addObservationPoint, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
        name: "   ",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(add).not.toHaveBeenCalled();
  });

  it("sends heartbeats and measurements with the edge credentials", async () => {
    const edgeHeartbeat = vi
      .spyOn(edgeEdgeDeviceClient, "heartbeat")
      .mockResolvedValue(create(HeartbeatResponseSchema));
    const consoleHeartbeat = vi.spyOn(consoleEdgeDeviceClient, "heartbeat");
    const report = vi
      .spyOn(edgeMeasurementIngestClient, "reportMeasurements")
      .mockResolvedValue(create(ReportMeasurementsResponseSchema));

    await call(router.observation.heartbeat, {
      eventId,
      edgeDeviceId: "0123456789abcdef",
      activeObservationPointIds: [],
    });
    await call(router.observation.reportMeasurements, {
      eventId,
      edgeDeviceId: "0123456789abcdef",
      measurements: [],
    });

    expect(edgeHeartbeat).toHaveBeenCalledOnce();
    expect(consoleHeartbeat).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledOnce();
  });

  it("passes the observation points and heartbeats of an unregistered device to the browser as a rejected precondition", async () => {
    const unregistered = new ConnectError(
      "edge device is unregistered",
      Code.FailedPrecondition,
    );
    vi.spyOn(
      edgeEdgeDeviceClient,
      "listEdgeDeviceObservationPoints",
    ).mockRejectedValue(unregistered);
    vi.spyOn(edgeEdgeDeviceClient, "heartbeat").mockRejectedValue(unregistered);

    await expect(
      call(router.observation.listObservationPoints, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(
      call(router.observation.heartbeat, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
        activeObservationPointIds: [],
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("passes measurements from an unregistered device to the browser as a rejected precondition", async () => {
    vi.spyOn(
      edgeMeasurementIngestClient,
      "reportMeasurements",
    ).mockRejectedValue(
      new ConnectError("edge device is unregistered", Code.FailedPrecondition),
    );

    await expect(
      call(router.observation.reportMeasurements, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
        measurements: [],
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
});

describe("tenant.archiveEvent camera revocation", () => {
  beforeEach(() => {
    vi.mocked(revokeMachineSessionsForEvent).mockClear();
    vi.mocked(tenantManagementClient.listEvents).mockResolvedValue({
      events: [{ eventId, name: "Event", status: ProtoEventStatus.CLOSED }],
    } as never);
  });
  const archiveRoutes = [
    {
      name: "archiveEvent",
      archive: () => call(router.tenant.archiveEvent, { eventId }),
    },
    {
      name: "transitionEventStatus",
      archive: () =>
        call(router.tenant.transitionEventStatus, { eventId, to: "archived" }),
    },
  ];
  const stubIdp = () => {
    vi.stubEnv("AUTH_IDP_ISSUER", "https://idp.test");
    vi.stubEnv("AUTH_IDP_CLIENT_ID", "console-ui");
    vi.stubEnv("AUTH_IDP_CLIENT_SECRET", "console-secret");
    vi.mocked(getAccessToken).mockResolvedValue("staff-token");
  };

  const camera = (edgeDeviceId: string) =>
    create(EdgeDeviceSchema, {
      edgeDeviceId,
      name: "ESP32 カメラ",
      kind: EdgeDeviceKind.CAMERA,
    });

  const transitioned = (status: number) =>
    vi.mocked(tenantManagementClient.transitionEventStatus).mockResolvedValue({
      event: { eventId, name: "Event", status },
    } as never);

  it.each([
    ProtoEventStatus.OPEN,
    ProtoEventStatus.LOCKED,
    ProtoEventStatus.ARCHIVED,
  ])(
    "rejects an invalid transition before revoking anything (status %s)",
    async (status) => {
      vi.mocked(tenantManagementClient.listEvents).mockResolvedValue({
        events: [{ eventId, name: "Event", status }],
      } as never);
      const list = vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices");
      await expect(
        call(router.tenant.archiveEvent, { eventId }),
      ).rejects.toMatchObject({
        code: "PRECONDITION_FAILED",
      });
      expect(list).not.toHaveBeenCalled();
      expect(revokeMachineSessionsForEvent).not.toHaveBeenCalled();
    },
  );

  it.each(archiveRoutes)(
    "revokes every camera grant before archiving via $name",
    async ({ archive }) => {
      stubIdp();
      const order: string[] = [];
      vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockImplementation(
        async () => {
          order.push("list");
          return create(ListEdgeDevicesResponseSchema, {
            devices: [
              protoDevice,
              camera("0123456789abcdee"),
              camera("0123456789abcdff"),
            ],
          });
        },
      );
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
        order.push("revoke");
        return new Response(null, { status: 204 });
      });
      vi.mocked(deleteConnectionDelegationsForEvent).mockImplementation(
        async () => {
          order.push("delete");
        },
      );
      transitionEventStatus.mockImplementation(async () => {
        order.push("transition");
        return {
          event: { eventId, name: "Event", status: ProtoEventStatus.ARCHIVED },
        } as never;
      });

      await expect(archive()).resolves.toEqual({
        eventId,
        name: "Event",
        status: "archived",
      });
      expect(order).toEqual([
        "list",
        "revoke",
        "revoke",
        "delete",
        "transition",
      ]);
      expect(transitionEventStatus).toHaveBeenCalledWith({
        eventId,
        to: ProtoEventStatus.ARCHIVED,
      });
      expect(revokeMachineSessionsForEvent).toHaveBeenCalledWith(eventId);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "https://idp.test/api/device-authorization/revoke",
        expect.objectContaining({
          body: JSON.stringify({
            event_id: eventId,
            edge_device_id: "0123456789abcdee",
            permanent: true,
          }),
        }),
      );
    },
  );

  it.each(archiveRoutes)(
    "does not archive via $name when any camera grant cannot be revoked",
    async ({ archive }) => {
      stubIdp();
      const order: string[] = [];
      vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockImplementation(
        async () => {
          order.push("list");
          return create(ListEdgeDevicesResponseSchema, {
            devices: [camera("0123456789abcdee"), camera("0123456789abcdff")],
          });
        },
      );
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
        order.push("revoke");
        return new Response("idp unavailable", { status: 503 });
      });
      await expect(archive()).rejects.toMatchObject({ code: "BAD_GATEWAY" });
      expect(order).toEqual(["list", "revoke"]);
      expect(transitionEventStatus).not.toHaveBeenCalled();
    },
  );

  it("does not re-authorize cameras when restoring an archived event", async () => {
    const list = vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices");
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    transitioned(4);

    await expect(
      call(router.tenant.restoreEvent, { eventId }),
    ).resolves.toEqual({ eventId, name: "Event", status: "closed" });
    expect(list).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("camera", () => {
  const stubIdp = () => {
    vi.stubEnv("AUTH_IDP_ISSUER", "https://idp.test");
    vi.stubEnv("AUTH_IDP_CLIENT_ID", "console-ui");
    vi.stubEnv("AUTH_IDP_CLIENT_SECRET", "console-secret");
    vi.mocked(getAccessToken).mockResolvedValue("staff-token");
  };

  const approvableEvent = (status = ProtoEventStatus.OPEN) => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(tenantManagementClient.listEvents).mockResolvedValue({
      events: [{ eventId, name: "Event", status }],
    } as never);
  };

  const listCameras = (devices = [protoCamera]) =>
    vi
      .spyOn(consoleEdgeDeviceClient, "listEdgeDevices")
      .mockResolvedValue(create(ListEdgeDevicesResponseSchema, { devices }));

  it("approves a registered camera after checking that it belongs to the event", async () => {
    stubIdp();
    approvableEvent();
    listCameras();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));

    await expect(
      call(router.camera.approveDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdee",
        userCode: "ABCD-EFGH",
      }),
    ).resolves.toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://idp.test/api/device-authorization/approve",
      expect.objectContaining({
        body: JSON.stringify({
          user_code: "ABCD-EFGH",
          event_id: eventId,
          edge_device_id: "0123456789abcdee",
        }),
      }),
    );
  });

  it("approves with an explicit reapproval when the staff asks for it", async () => {
    stubIdp();
    approvableEvent();
    listCameras();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));

    await call(router.camera.approveDeviceAuthorization, {
      eventId,
      edgeDeviceId: "0123456789abcdee",
      userCode: "ABCD-EFGH",
      reapproval: true,
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://idp.test/api/device-authorization/approve",
      expect.objectContaining({
        body: JSON.stringify({
          user_code: "ABCD-EFGH",
          event_id: eventId,
          edge_device_id: "0123456789abcdee",
          reapproval: true,
        }),
      }),
    );
  });

  it.each([
    ["closed", ProtoEventStatus.CLOSED],
    ["archived", ProtoEventStatus.ARCHIVED],
  ])("refuses to approve a camera in a %s event", async (_, status) => {
    stubIdp();
    approvableEvent(status);
    const list = listCameras();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      call(router.camera.approveDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdee",
        userCode: "ABCD-EFGH",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(list).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses to approve when the event state cannot be fetched", async () => {
    stubIdp();
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(tenantManagementClient.listEvents).mockRejectedValue(
      new ConnectError("tenant-management unavailable", Code.Unavailable),
    );
    const list = listCameras();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      call(router.camera.approveDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdee",
        userCode: "ABCD-EFGH",
      }),
    ).rejects.toBeInstanceOf(ConnectError);
    expect(list).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses to approve an observation page device", async () => {
    stubIdp();
    approvableEvent();
    listCameras([protoDevice]);
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      call(router.camera.approveDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
        userCode: "ABCD-EFGH",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("revokes a registered camera permanently", async () => {
    stubIdp();
    listCameras();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));

    await expect(
      call(router.camera.revokeDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdee",
      }),
    ).resolves.toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://idp.test/api/device-authorization/revoke",
      expect.objectContaining({
        body: JSON.stringify({
          event_id: eventId,
          edge_device_id: "0123456789abcdee",
          permanent: true,
        }),
      }),
    );
    expect(deleteConnectionDelegationsForCamera).toHaveBeenCalledWith(
      eventId,
      "0123456789abcdee",
    );
  });

  it("stops a registered camera temporarily without unregistering it", async () => {
    stubIdp();
    listCameras();
    const unregister = vi.spyOn(
      consoleEdgeDeviceClient,
      "unregisterEdgeDevice",
    );
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));

    await expect(
      call(router.camera.stopDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdee",
      }),
    ).resolves.toBeUndefined();
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://idp.test/api/device-authorization/revoke",
      expect.objectContaining({
        body: JSON.stringify({
          event_id: eventId,
          edge_device_id: "0123456789abcdee",
          permanent: false,
        }),
      }),
    );
    expect(unregister).not.toHaveBeenCalled();
    expect(deleteConnectionDelegationsForCamera).toHaveBeenCalledWith(
      eventId,
      "0123456789abcdee",
    );
  });

  it("refuses to revoke a camera that is not registered in the event", async () => {
    stubIdp();
    listCameras([protoDevice]);
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      call(router.camera.revokeDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdee",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses to revoke a device whose kind is not a camera", async () => {
    stubIdp();
    listCameras([protoDevice]);
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      call(router.camera.stopDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdef",
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses to revoke when the staff has no event access", async () => {
    stubIdp();
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockRejectedValue(
      new ConnectError("event role is required", Code.PermissionDenied),
    );
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      call(router.camera.revokeDeviceAuthorization, {
        eventId,
        edgeDeviceId: "0123456789abcdee",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns non-secret provisioning defaults", async () => {
    vi.stubEnv("SIGNALING_PUBLIC_URL", "https://signaling.example");
    vi.stubEnv("FIREBASE_PROJECT_ID", "project-1");
    vi.stubEnv("FIREBASE_API_KEY", "api-key-1");
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "firestore:8080");
    vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", "auth:9099");
    vi.stubEnv("AUTH_IDP_ISSUER", "https://idp.test/");
    vi.stubEnv("AUTH_IDP_CLIENT_SECRET", "must-not-leak");

    await expect(
      call(router.camera.provisioningDefaults, undefined),
    ).resolves.toEqual({
      signalingUrl: "https://signaling.example",
      idpUrl: "https://idp.test",
      firebaseProjectId: "project-1",
      firebaseApiKey: "api-key-1",
      firestoreEmulatorHost: "firestore:8080",
      firebaseAuthEmulatorHost: "auth:9099",
    });
  });
});

describe("signaling.requestCameraConnection", () => {
  const expiresAt = new Date("2026-06-14T10:05:00.000Z");

  const stubs = (devices = [protoPageWithCamera, protoCamera]) => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(connectionEventAccess).mockResolvedValue("connection-token");
    vi.mocked(withCameraConnectionAuthorization).mockImplementation(
      async (_tenantId, _eventId, _pageEdgeDeviceId, _cameraEdgeId, task) =>
        task("connection-token"),
    );
    const list = vi
      .spyOn(consoleEdgeDeviceClient, "listEdgeDevices")
      .mockResolvedValue(create(ListEdgeDevicesResponseSchema, { devices }));
    const request = vi
      .spyOn(connectionSignalingClient, "requestConnection")
      .mockResolvedValue(
        create(RequestConnectionResponseSchema, { sessionId: "session-1" }),
      );
    const issue = vi
      .spyOn(connectionSignalingClient, "issueFirestoreToken")
      .mockResolvedValue(
        create(IssueFirestoreTokenResponseSchema, {
          firebaseCustomToken: "bound-custom-token",
          expiresAt: timestampFromDate(expiresAt),
        }),
      );
    return { list, request, issue };
  };

  it("creates a session for a linked camera and returns only the bound custom token", async () => {
    const { request, issue } = stubs();

    const result = await call(router.signaling.requestCameraConnection, {
      eventId,
      pageEdgeDeviceId: protoDevice.edgeDeviceId,
      cameraEdgeId: protoCamera.edgeDeviceId,
    });

    expect(result).toEqual({
      sessionId: "session-1",
      firestoreToken: "bound-custom-token",
      expiresAt,
    });
    expect(Object.keys(result).sort()).toEqual([
      "expiresAt",
      "firestoreToken",
      "sessionId",
    ]);
    expect(withCameraConnectionAuthorization).toHaveBeenCalledWith(
      "0123456789abcdef",
      eventId,
      protoDevice.edgeDeviceId,
      protoCamera.edgeDeviceId,
      expect.any(Function),
    );
    expect(request).toHaveBeenCalledWith(
      { edgeDeviceId: protoCamera.edgeDeviceId },
      expect.anything(),
    );
    expect(issue).toHaveBeenCalledWith(
      {
        edgeDeviceId: protoCamera.edgeDeviceId,
        sessionId: "session-1",
      },
      expect.anything(),
    );
  });

  it("asks a staff viewer to reauthorize when the stored authorization is missing", async () => {
    const { request, issue } = stubs();
    vi.mocked(withCameraConnectionAuthorization).mockRejectedValue(
      new ORPCError("PRECONDITION_FAILED", {
        data: { code: "CONNECTION_AUTHORIZATION_REQUIRED" },
      }),
    );

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: protoDevice.edgeDeviceId,
        cameraEdgeId: protoCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      data: {
        code: "CONNECTION_AUTHORIZATION_REQUIRED",
        viewerType: "staff",
        eventId,
        pageEdgeDeviceId: protoDevice.edgeDeviceId,
        cameraEdgeDeviceId: protoCamera.edgeDeviceId,
      },
    });
    expect(request).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("asks for reauthorization when a linked camera is missing from the stored delegation", async () => {
    const { request, issue } = stubs();
    vi.mocked(withCameraConnectionAuthorization).mockRejectedValue(
      new ORPCError("PRECONDITION_FAILED", {
        data: { code: "CAMERA_NOT_DELEGATED" },
      }),
    );

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: protoDevice.edgeDeviceId,
        cameraEdgeId: protoCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      data: {
        code: "CONNECTION_AUTHORIZATION_REQUIRED",
        viewerType: "staff",
        eventId,
        pageEdgeDeviceId: protoDevice.edgeDeviceId,
        cameraEdgeDeviceId: protoCamera.edgeDeviceId,
      },
    });
    expect(request).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("asks a machine viewer to have staff reauthorize without starting a connection", async () => {
    const { request, issue } = stubs();
    vi.mocked(getViewer).mockResolvedValue({
      type: "machine",
      userId: "user-1",
      tenantId: "0123456789abcdef",
      eventId,
      edgeDeviceId: protoDevice.edgeDeviceId,
    });
    vi.spyOn(
      observationModule,
      "listEdgeDevicesWithAccessToken",
    ).mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, {
        devices: [protoPageWithCamera, protoCamera],
      }),
    );
    vi.mocked(withCameraConnectionAuthorization).mockRejectedValue(
      new ORPCError("PRECONDITION_FAILED", {
        data: { code: "CONNECTION_AUTHORIZATION_REQUIRED" },
      }),
    );

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: protoDevice.edgeDeviceId,
        cameraEdgeId: protoCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      data: {
        code: "CONNECTION_AUTHORIZATION_REQUIRED",
        viewerType: "machine",
        eventId,
        pageEdgeDeviceId: protoDevice.edgeDeviceId,
        cameraEdgeDeviceId: protoCamera.edgeDeviceId,
      },
    });
    expect(request).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("rejects a camera missing from the event before calling Edge Bridge", async () => {
    const { request, issue } = stubs([protoDevice, protoCamera]);

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: protoDevice.edgeDeviceId,
        cameraEdgeId: "0123456789abcdff",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(request).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("rejects a camera that exists but is not listed in the page's cameraLinks", async () => {
    const otherCamera = create(EdgeDeviceSchema, {
      ...protoCamera,
      edgeDeviceId: "0123456789abcdff",
    });
    const page = create(EdgeDeviceSchema, {
      ...protoDevice,
      cameraLinks: [
        create(CameraLinkSchema, {
          cameraEdgeDeviceId: otherCamera.edgeDeviceId,
          observationPageEdgeDeviceId: protoDevice.edgeDeviceId,
        }),
      ],
    });
    const { request, issue } = stubs([page, protoCamera, otherCamera]);

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: page.edgeDeviceId,
        cameraEdgeId: protoCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      data: {
        code: "CAMERA_NOT_DELEGATED",
        viewerType: "staff",
        eventId,
        pageEdgeDeviceId: page.edgeDeviceId,
        cameraEdgeDeviceId: protoCamera.edgeDeviceId,
      },
    });
    expect(request).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("rejects a page edge device that is missing from the event", async () => {
    const { request, issue } = stubs([protoCamera]);

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: protoDevice.edgeDeviceId,
        cameraEdgeId: protoCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(request).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("rejects a page edge device whose kind is a camera", async () => {
    const { request, issue } = stubs([protoCamera]);

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: protoCamera.edgeDeviceId,
        cameraEdgeId: protoCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(request).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });

  it("rejects a camera edge device whose kind is an observation page", async () => {
    const { request, issue } = stubs([protoPageWithCamera]);

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
        cameraEdgeId: protoPageWithCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(request).not.toHaveBeenCalled();
    expect(issue).not.toHaveBeenCalled();
  });
});

describe("camera.listDelegatedCameras", () => {
  const linkedCamera = protoCamera;
  const unlinkedCamera = create(EdgeDeviceSchema, {
    edgeDeviceId: "0123456789abcdff",
    name: "別のカメラ",
    kind: EdgeDeviceKind.CAMERA,
  });

  it("returns only the page's linked cameras to staff through the console token", async () => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(connectionDelegationCameraIds).mockResolvedValue([
      linkedCamera.edgeDeviceId,
    ]);
    const list = vi
      .spyOn(consoleEdgeDeviceClient, "listEdgeDevices")
      .mockResolvedValue(
        create(ListEdgeDevicesResponseSchema, {
          devices: [protoPageWithCamera, linkedCamera, unlinkedCamera],
        }),
      );

    await expect(
      call(router.camera.listDelegatedCameras, {
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      }),
    ).resolves.toEqual({
      cameras: [
        {
          ...wireCamera,
          connectionAuthorized: true,
        },
      ],
    });
    expect(list).toHaveBeenCalledOnce();
  });

  it("uses the connection authorization's events.read token for a machine session", async () => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(getViewer).mockResolvedValue({
      type: "machine",
      userId: "user-1",
      tenantId: "0123456789abcdef",
      eventId,
      edgeDeviceId: protoPageWithCamera.edgeDeviceId,
    });
    vi.mocked(connectionEventAccess).mockResolvedValue("connection-token");
    vi.mocked(connectionDelegationCameraIds).mockResolvedValue([
      linkedCamera.edgeDeviceId,
    ]);
    const list = vi
      .spyOn(consoleEdgeDeviceClient, "listEdgeDevices")
      .mockResolvedValue(
        create(ListEdgeDevicesResponseSchema, {
          devices: [protoPageWithCamera, linkedCamera, unlinkedCamera],
        }),
      );
    const delegated = vi
      .spyOn(observationModule, "listEdgeDevicesWithAccessToken")
      .mockResolvedValue(
        create(ListEdgeDevicesResponseSchema, {
          devices: [protoPageWithCamera, linkedCamera, unlinkedCamera],
        }),
      );

    await expect(
      call(router.camera.listDelegatedCameras, {
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      }),
    ).resolves.toEqual({
      cameras: [
        {
          ...wireCamera,
          connectionAuthorized: true,
        },
      ],
    });
    expect(delegated).toHaveBeenCalledWith(eventId, "connection-token");
    expect(list).not.toHaveBeenCalled();
  });

  it("refuses a machine session that asks for another page", async () => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(getViewer).mockResolvedValue({
      type: "machine",
      userId: "user-1",
      tenantId: "0123456789abcdef",
      eventId,
      edgeDeviceId: "aaaaaaaaaaaaaaaa",
    });

    await expect(
      call(router.camera.listDelegatedCameras, {
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("passes a missing connection authorization to the caller", async () => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(getViewer).mockResolvedValue({
      type: "machine",
      userId: "user-1",
      tenantId: "0123456789abcdef",
      eventId,
      edgeDeviceId: protoPageWithCamera.edgeDeviceId,
    });
    vi.mocked(connectionEventAccess).mockRejectedValue(
      new ORPCError("PRECONDITION_FAILED", {
        data: { code: "CONNECTION_AUTHORIZATION_REQUIRED" },
      }),
    );

    await expect(
      call(router.camera.listDelegatedCameras, {
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      data: {
        code: "CONNECTION_AUTHORIZATION_REQUIRED",
        viewerType: "machine",
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      },
    });
  });

  it("returns both linked cameras with independent connection authorization", async () => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(connectionDelegationCameraIds).mockResolvedValue([
      linkedCamera.edgeDeviceId,
    ]);
    const page = create(EdgeDeviceSchema, {
      ...protoPageWithCamera,
      cameraLinks: [
        ...protoPageWithCamera.cameraLinks,
        {
          ...protoPageWithCamera.cameraLinks[0],
          cameraEdgeDeviceId: unlinkedCamera.edgeDeviceId,
        },
      ],
    });
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, {
        devices: [page, linkedCamera, unlinkedCamera],
      }),
    );
    const { cameras } = await call(router.camera.listDelegatedCameras, {
      eventId,
      pageEdgeDeviceId: page.edgeDeviceId,
    });
    expect(
      cameras.map(({ edgeDeviceId, connectionAuthorized }) => ({
        edgeDeviceId,
        connectionAuthorized,
      })),
    ).toEqual([
      { edgeDeviceId: linkedCamera.edgeDeviceId, connectionAuthorized: true },
      {
        edgeDeviceId: unlinkedCamera.edgeDeviceId,
        connectionAuthorized: false,
      },
    ]);
  });

  it("marks a missing staff delegation unauthorized without rejecting other cameras", async () => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(connectionDelegationCameraIds).mockResolvedValue([
      unlinkedCamera.edgeDeviceId,
    ]);
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, {
        devices: [protoPageWithCamera, linkedCamera, unlinkedCamera],
      }),
    );

    await expect(
      call(router.camera.listDelegatedCameras, {
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      }),
    ).resolves.toMatchObject({
      cameras: [
        {
          edgeDeviceId: linkedCamera.edgeDeviceId,
          connectionAuthorized: false,
        },
      ],
    });
  });

  it("asks a staff viewer to reauthorize when no connection authorization is stored", async () => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(connectionDelegationCameraIds).mockResolvedValue(null);
    vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices").mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, {
        devices: [protoPageWithCamera, linkedCamera, unlinkedCamera],
      }),
    );

    await expect(
      call(router.camera.listDelegatedCameras, {
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      data: {
        code: "CONNECTION_AUTHORIZATION_REQUIRED",
        viewerType: "staff",
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      },
    });
  });

  it("marks a missing machine delegation unauthorized without rejecting the list", async () => {
    vi.mocked(requestTenantId).mockResolvedValue("0123456789abcdef");
    vi.mocked(getViewer).mockResolvedValue({
      type: "machine",
      userId: "user-1",
      tenantId: "0123456789abcdef",
      eventId,
      edgeDeviceId: protoPageWithCamera.edgeDeviceId,
    });
    vi.mocked(connectionEventAccess).mockResolvedValue("connection-token");
    vi.mocked(connectionDelegationCameraIds).mockResolvedValue([
      unlinkedCamera.edgeDeviceId,
    ]);
    vi.spyOn(
      observationModule,
      "listEdgeDevicesWithAccessToken",
    ).mockResolvedValue(
      create(ListEdgeDevicesResponseSchema, {
        devices: [protoPageWithCamera, linkedCamera, unlinkedCamera],
      }),
    );

    await expect(
      call(router.camera.listDelegatedCameras, {
        eventId,
        pageEdgeDeviceId: protoPageWithCamera.edgeDeviceId,
      }),
    ).resolves.toMatchObject({
      cameras: [
        {
          edgeDeviceId: linkedCamera.edgeDeviceId,
          connectionAuthorized: false,
        },
      ],
    });
  });
});

describe("machine session procedure allowlist", () => {
  const machine = (edgeDeviceId = protoPageWithCamera.edgeDeviceId) =>
    vi.mocked(getViewer).mockResolvedValue({
      type: "machine",
      userId: "user-1",
      tenantId: "0123456789abcdef",
      eventId,
      edgeDeviceId,
    });

  it("uses the machine session identity for observation requests", async () => {
    machine();
    const points = vi
      .spyOn(edgeEdgeDeviceClient, "listEdgeDeviceObservationPoints")
      .mockResolvedValue(create(ListEdgeDeviceObservationPointsResponseSchema));
    const heartbeat = vi
      .spyOn(edgeEdgeDeviceClient, "heartbeat")
      .mockResolvedValue(create(HeartbeatResponseSchema));
    const report = vi
      .spyOn(edgeMeasurementIngestClient, "reportMeasurements")
      .mockResolvedValue(create(ReportMeasurementsResponseSchema));
    const add = vi
      .spyOn(edgeEdgeDeviceClient, "addObservationPoint")
      .mockResolvedValue(
        create(AddObservationPointResponseSchema, {
          point: { observationPointId: "1111111111111111", name: "受付" },
        }),
      );
    const requested = {
      eventId: "aaaaaaaaaaaaaaaa",
      edgeDeviceId: "bbbbbbbbbbbbbbbb",
    };
    const bound = { eventId, edgeDeviceId: protoPageWithCamera.edgeDeviceId };

    await call(router.observation.listObservationPoints, requested);
    await call(router.observation.heartbeat, {
      ...requested,
      activeObservationPointIds: [],
    });
    await call(router.observation.reportMeasurements, {
      ...requested,
      measurements: [],
    });
    await call(router.observation.addObservationPoint, {
      ...requested,
      name: "受付",
    });

    expect(points).toHaveBeenCalledWith(bound);
    expect(heartbeat).toHaveBeenCalledWith({
      ...bound,
      activeObservationPointIds: [],
    });
    expect(report).toHaveBeenCalledWith({ ...bound, measurements: [] });
    expect(add).toHaveBeenCalledWith({ ...bound, name: "受付" });
  });

  it("refuses ListEdgeDevices even though the device is in the session", async () => {
    machine();
    const list = vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices");

    await expect(
      call(router.observation.listEdgeDevices, { eventId }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(list).not.toHaveBeenCalled();
  });

  it("refuses a camera connection for another observation page", async () => {
    machine();
    const list = vi.spyOn(consoleEdgeDeviceClient, "listEdgeDevices");

    await expect(
      call(router.signaling.requestCameraConnection, {
        eventId,
        pageEdgeDeviceId: "aaaaaaaaaaaaaaaa",
        cameraEdgeId: protoCamera.edgeDeviceId,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(list).not.toHaveBeenCalled();
  });
});

describe("observation manual interventions", () => {
  it("saves the adopted direction of a route", async () => {
    const set = vi
      .spyOn(consoleManualInterventionClient, "setRouteDirection")
      .mockResolvedValue({} as never);

    await call(router.observation.setRouteDirection, {
      eventId,
      routeId: "hall",
      direction: "toFrom",
    });
    await call(router.observation.setRouteDirection, {
      eventId,
      routeId: "hall",
      direction: "bothWays",
    });

    expect(set.mock.calls.map(([req]) => req)).toEqual([
      { eventId, routeId: "hall", direction: RouteDirection.TO_FROM },
      { eventId, routeId: "hall", direction: RouteDirection.BOTH_WAYS },
    ]);
  });

  it("closes and reopens a route without naming the operator", async () => {
    const set = vi
      .spyOn(consoleManualInterventionClient, "setRouteRestriction")
      .mockResolvedValue({} as never);

    await call(router.observation.setRouteRestriction, {
      eventId,
      routeId: "hall",
      closed: true,
    });
    await call(router.observation.setRouteRestriction, {
      eventId,
      routeId: "hall",
      closed: false,
    });

    expect(set.mock.calls.map(([req]) => req)).toEqual([
      { eventId, routeId: "hall", closed: true },
      { eventId, routeId: "hall", closed: false },
    ]);
  });

  it("passes closing a route outside the published graph to the browser as not found", async () => {
    vi.spyOn(
      consoleManualInterventionClient,
      "setRouteRestriction",
    ).mockRejectedValue(new ConnectError("route not found", Code.NotFound));

    await expect(
      call(router.observation.setRouteRestriction, {
        eventId,
        routeId: "gone",
        closed: true,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("raises and lowers a danger flag on a route or a point without naming the operator", async () => {
    const toggle = vi
      .spyOn(consoleManualInterventionClient, "toggleDangerFlag")
      .mockResolvedValue({} as never);

    await call(router.observation.toggleDangerFlag, {
      eventId,
      target: { kind: "route", id: "hall" },
      active: true,
    });
    await call(router.observation.toggleDangerFlag, {
      eventId,
      target: { kind: "point", id: "gate" },
      active: false,
    });

    expect(toggle.mock.calls.map(([req]) => req)).toEqual([
      {
        eventId,
        flag: { target: { case: "routeId", value: "hall" }, active: true },
      },
      {
        eventId,
        flag: { target: { case: "pointId", value: "gate" }, active: false },
      },
    ]);
  });

  it("passes a refused operation to the browser as its code", async () => {
    vi.spyOn(
      consoleManualInterventionClient,
      "setRouteDirection",
    ).mockRejectedValue(
      new ConnectError("missing scope", Code.PermissionDenied),
    );

    await expect(
      call(router.observation.setRouteDirection, {
        eventId,
        routeId: "hall",
        direction: "fromTo",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("observation procedures with OBSERVATION_API_MOCKING", () => {
  it("answer with the sample edge devices without reaching the gateway in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("OBSERVATION_API_MOCKING", "enabled");

    await expect(
      call(router.observation.listEdgeDevices, { eventId }),
    ).resolves.toEqual({ devices: sampleObservationDevicesWire });
    await expect(
      call(router.observation.listObservationPoints, {
        eventId,
        edgeDeviceId: device.edgeDeviceId,
      }),
    ).resolves.toEqual({ observationPoints: device.observationPoints });
    await expect(
      call(router.observation.heartbeat, {
        eventId,
        edgeDeviceId: device.edgeDeviceId,
        activeObservationPointIds: [],
      }),
    ).resolves.toBeUndefined();
    await expect(
      call(router.observation.reportMeasurements, {
        eventId,
        edgeDeviceId: device.edgeDeviceId,
        measurements: [],
      }),
    ).resolves.toBeUndefined();
    const { device: registered, observationPagePath } = await call(
      router.observation.registerEdgeDevice,
      { eventId, name: "受付カメラ" },
    );
    expect(registered).toMatchObject({
      name: "受付カメラ",
      online: false,
      observationPoints: [],
    });
    expect(observationPagePath).toBe(
      `/event/${eventId}/observation/${registered.edgeDeviceId}`,
    );
    await expect(
      call(router.observation.unregisterEdgeDevice, {
        eventId,
        edgeDeviceId: registered.edgeDeviceId,
      }),
    ).resolves.toBeUndefined();
  });

  it("add an observation point and refuse a duplicate name without reaching the gateway in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("OBSERVATION_API_MOCKING", "enabled");

    await expect(
      call(router.observation.addObservationPoint, {
        eventId,
        edgeDeviceId: device.edgeDeviceId,
        name: "新しい観測点",
      }),
    ).resolves.toMatchObject({ point: { name: "新しい観測点" } });
    await expect(
      call(router.observation.addObservationPoint, {
        eventId,
        edgeDeviceId: device.edgeDeviceId,
        name: device.observationPoints[0].name,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("answer the settings as unset and echo an update without reaching the gateway in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("OBSERVATION_API_MOCKING", "enabled");

    await expect(
      call(router.observation.getSettings, { eventId }),
    ).resolves.toEqual({
      historyWindowDays: 30,
      eventType: null,
      restrictionProposalsEnabled: false,
    });
    await expect(
      call(router.observation.updateSettings, {
        eventId,
        historyWindowDays: 7,
        eventType: "longTerm",
        restrictionProposalsEnabled: true,
      }),
    ).resolves.toEqual({
      historyWindowDays: 7,
      eventType: "longTerm",
      restrictionProposalsEnabled: true,
    });
  });

  it("answer the console data as empty and accept interventions without reaching the gateway in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("OBSERVATION_API_MOCKING", "enabled");

    await expect(
      call(router.observation.getFlowDiagnostics, { eventId }),
    ).resolves.toMatchObject({ routeControls: [], dangerFlags: [] });
    await expect(
      call(router.observation.setRouteDirection, {
        eventId,
        routeId: "hall",
        direction: "fromTo",
      }),
    ).resolves.toBeUndefined();
    await expect(
      call(router.observation.toggleDangerFlag, {
        eventId,
        target: { kind: "route", id: "hall" },
        active: true,
      }),
    ).resolves.toBeUndefined();
    await expect(
      call(router.observation.setRouteRestriction, {
        eventId,
        routeId: "hall",
        closed: true,
      }),
    ).resolves.toBeUndefined();
  });

  it("reach the gateway in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("OBSERVATION_API_MOCKING", "enabled");

    await expect(
      call(router.observation.listEdgeDevices, { eventId }),
    ).rejects.toThrow();
  });

  it("reach the gateway when not enabled", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("OBSERVATION_API_MOCKING", undefined);

    await expect(
      call(router.observation.listEdgeDevices, { eventId }),
    ).rejects.toThrow();
  });
});
