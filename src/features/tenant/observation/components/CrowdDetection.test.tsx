// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { onSnapshot } from "firebase/firestore";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { StaffStorageProvider } from "@/components/pwa/staff-storage-provider";
import {
  encodeDetectionControlRequest,
  parseDetectionControlNotice,
} from "@/features/tenant/webrtc/utils/detectionControl";
import { connectAsSender } from "@/features/tenant/webrtc/utils/webrtcSender";
import { createStaffStorageScope } from "@/lib/pwa/staff-storage";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import type { BurstTurn } from "../utils/burstTurn";
import type { VideoSourceDescriptor } from "../utils/videoSource";
import { CrowdDetection } from "./CrowdDetection";

const storageScope = createStaffStorageScope("tenant", {
  type: "machine",
  userId: "observer",
});

function CrowdDetectionTestProvider({ children }: { children: ReactNode }) {
  return (
    <IntlTestProvider>
      <StaffStorageProvider scope={storageScope}>
        {children}
      </StaffStorageProvider>
    </IntlTestProvider>
  );
}

const mocks = vi.hoisted(() => {
  vi.stubEnv("NEXT_PUBLIC_API_MOCKING", "disabled");
  return {
    config: { projectId: "project", apiKey: "key" },
    stream: {} as MediaStream,
    sourceStates: [] as { key: string; status: "error"; error: string }[],
    retryCamera: vi.fn(),
    retryList: vi.fn(),
    listFailed: false,
    refreshedList: false,
    noCameras: false,
    points: null as { observationPointId: string; name: string }[] | null,
    videoSource: null as VideoSourceDescriptor | null,
    burstTurns: {} as Record<string, BurstTurn>,
  };
});
vi.mock("firebase/firestore", () => ({ onSnapshot: vi.fn() }));
vi.mock("@/lib/orpc", () => ({ orpc: {} }));
vi.mock("@/features/tenant/webrtc/components/FirebaseConfigProvider", () => ({
  useFirebaseConfig: () => mocks.config,
}));
vi.mock("@/features/tenant/webrtc/utils/firebase", () => ({
  getDb: vi.fn(),
  getAuth: vi.fn(),
}));
vi.mock("@/features/tenant/webrtc/utils/firestoreSignIn", () => ({
  signInForSignaling: vi.fn(async () => vi.fn()),
}));
vi.mock("@/features/tenant/webrtc/utils/refs", () => ({
  sessionDoc: vi.fn(),
  sessionsCollection: vi.fn(),
  signalsCollection: vi.fn(),
}));
vi.mock("@/features/tenant/webrtc/utils/signalingChannel", () => ({
  createFirestoreSignalingChannel: () => ({
    send: vi.fn(),
    listen: () => vi.fn(),
  }),
}));
vi.mock("@/features/tenant/webrtc/utils/webrtcSender", () => ({
  connectAsSender: vi.fn(),
}));
vi.mock("../hooks/useObservationPageCameras", () => ({
  useObservationPageCameras: () => ({
    cameras:
      mocks.listFailed || mocks.noCameras
        ? []
        : mocks.refreshedList
          ? [...cameras]
          : cameras,
    hasLinkedCameras: !mocks.listFailed && !mocks.noCameras,
    initialCameraId: "one",
    status: mocks.listFailed ? "error" : "ready",
    cameraConnectionError: null,
    retry: mocks.retryList,
  }),
}));
vi.mock("../hooks/useEspCameraAutoStart", () => ({
  useEspCameraAutoStart: vi.fn(),
}));
vi.mock("../hooks/useCrowdVideoSources", async () => {
  const { useState } = await import("react");
  return {
    useCrowdVideoSources: () => {
      const [selectedKey, selectSource] = useState("one");
      return {
        selectedKey,
        selectSource,
        videoSource: mocks.videoSource,
        status: "detecting",
        sourceStates: mocks.sourceStates,
        retryCamera: mocks.retryCamera,
        freshness: new Map(),
        reportSourceError: vi.fn(),
      };
    },
  };
});
vi.mock("../hooks/useMultiCameraDetectionLoop", async () => {
  const { useEffect } = await import("react");
  return {
    useMultiCameraDetectionLoop: ({
      onBroadcastStreamChange,
      onBurstTurn,
    }: {
      onBroadcastStreamChange: (stream: MediaStream) => void;
      onBurstTurn: (key: string, turn: BurstTurn) => void;
    }) => {
      useEffect(
        () => onBroadcastStreamChange(mocks.stream),
        [onBroadcastStreamChange],
      );
      useEffect(() => {
        for (const [key, turn] of Object.entries(mocks.burstTurns)) {
          onBurstTurn(key, turn);
        }
      }, [onBurstTurn]);
    },
  };
});
vi.mock("../hooks/useEdgeDeviceObservationPoints", () => ({
  useEdgeDeviceObservationPoints: () => ({
    points: mocks.points,
    unregistered: false,
    add: vi.fn(),
  }),
}));
vi.mock("../hooks/useObservationReporting", () => ({
  useObservationReporting: () => ({ unregistered: false }),
}));
vi.mock("./ObservationSoftLock", () => ({ ObservationLockButton: () => null }));
vi.mock("./CameraConnectionAuthorizationNotice", () => ({
  CameraConnectionAuthorizationNotice: () => null,
}));
vi.mock("./CrowdDetectionView", () => ({ CrowdDetectionView: () => null }));
vi.mock("@/features/tenant/detection/components/DetectionLineActions", () => ({
  DetectionLineCreationModeToggle: () => null,
}));
vi.mock("@/features/tenant/webrtc/components/BroadcastIndicator", () => ({
  BroadcastIndicator: () => null,
}));
const cameras = [
  { edgeDeviceId: "one", name: "Camera one" },
  { edgeDeviceId: "two", name: "Camera two" },
];

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  mocks.sourceStates = [];
  mocks.listFailed = false;
  mocks.refreshedList = false;
  mocks.noCameras = false;
  mocks.points = null;
  mocks.videoSource = null;
  mocks.burstTurns = {};
});

it("does not offer the local camera when the camera list fails", () => {
  mocks.listFailed = true;
  render(
    <CrowdDetection
      canReport={false}
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "映像ソースの取得に失敗しました",
  );
  fireEvent.click(screen.getByRole("button", { name: "再接続" }));
  expect(mocks.retryList).toHaveBeenCalledOnce();
  expect(screen.queryByRole("button", { name: "カメラを起動" })).toBeNull();
});

it("ESP カメラが紐づくページでは ESP カメラを使うことと、PC カメラを使えない理由を示す", () => {
  render(
    <CrowdDetection
      canReport={false}
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  expect(screen.getByText("映像ソース: ESP カメラ")).toBeDefined();
  expect(
    screen.getByText(
      "ESP カメラが紐づいているため、この PC のカメラは使えません",
    ),
  ).toBeDefined();
  expect(
    screen.queryByRole("radio", { name: /ESP カメラ|この PC のカメラ/ }),
  ).toBeNull();
});

it("ESP カメラが紐づかないページでは PC カメラを使うことと、その理由を示す", () => {
  mocks.noCameras = true;
  render(
    <CrowdDetection
      canReport={false}
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  expect(screen.getByText("映像ソース: この PC のカメラ")).toBeDefined();
  expect(screen.getByText("ESP カメラが紐づいていません")).toBeDefined();
});

it("shows each camera's latest burst in its tab and the selected camera's burst below the tabs", () => {
  mocks.videoSource = {
    kind: "stream",
    stream: mocks.stream,
    burst: {
      isReady: () => true,
      request: async () => ({ kind: "notSent", reason: "inactive" }),
    },
  };
  const turn = {
    requested: 5,
    sent: 5,
    waitMs: 5_000,
    roundMs: null,
    finishedAt: Date.now(),
  };
  mocks.burstTurns = {
    one: {
      ...turn,
      outcome: "partial",
      people: [2, 3, 3],
      meanPeople: 8 / 3,
      captureIntervalMs: { min: 172, max: 230 },
      inferenceMs: 300,
    },
    two: { ...turn, outcome: "empty", people: [] },
  };
  render(
    <CrowdDetection
      canReport={false}
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  expect(
    screen.getByRole("tab", { name: "Camera one: 待機中、2.7 人" }),
  ).toBeDefined();
  expect(
    screen.getByRole("tab", { name: "Camera two: フレームが届きませんでした" }),
  ).toBeDefined();
  const panel = screen.getByRole("region", { name: "直近のバースト" });
  expect(panel.textContent).toContain(
    "要求した 5 枚のうち 2 枚が届きませんでした",
  );
  expect(panel.textContent).toContain("3/5 枚（カメラが送ったのは 5 枚）");
  expect(panel.textContent).toContain("172〜230 ms");

  fireEvent.click(screen.getByRole("tab", { name: /Camera two/ }));
  expect(
    screen.getByRole("region", { name: "直近のバースト" }).textContent,
  ).toContain("フレームが 1 枚も届きませんでした");
});

it("sends and receives settings for the selected ESP camera across tab switches", async () => {
  const channels: (EventTarget & {
    readyState: string;
    send: ReturnType<typeof vi.fn>;
  })[] = [];
  vi.mocked(connectAsSender).mockImplementation(() => {
    const controlChannel = Object.assign(new EventTarget(), {
      readyState: "open",
      send: vi.fn(),
    });
    channels.push(controlChannel);
    return {
      pc: { close: vi.fn(), getSenders: () => [] },
      dataChannel: new EventTarget(),
      controlChannel,
    } as unknown as ReturnType<typeof connectAsSender>;
  });
  vi.mocked(onSnapshot).mockImplementation(((
    _ref: unknown,
    callback: (snapshot: unknown) => void,
  ) => {
    callback({
      docChanges: () => [
        {
          type: "added",
          doc: { id: "session", data: () => ({ status: "requested" }) },
        },
      ],
    });
    return vi.fn();
  }) as unknown as typeof onSnapshot);
  const { rerender } = render(
    <CrowdDetection
      canReport
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  await waitFor(() => expect(channels).toHaveLength(1));
  const read = (channel: (typeof channels)[number]) => {
    act(() => channel.dispatchEvent(new Event("open")));
    return parseDetectionControlNotice(channel.send.mock.lastCall?.[0])
      ?.settings;
  };
  const first = read(channels[0]);
  expect(first).toBeDefined();
  if (!first) throw new Error("Missing first camera settings");
  act(() =>
    channels[0].dispatchEvent(
      new MessageEvent("message", {
        data: encodeDetectionControlRequest({
          ...first,
          confidenceThreshold: 0.7,
        }),
      }),
    ),
  );
  expect(read(channels[0])?.confidenceThreshold).toBe(0.7);
  mocks.refreshedList = true;
  rerender(
    <CrowdDetection
      canReport
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
  );
  expect(read(channels[0])?.confidenceThreshold).toBe(0.7);
  fireEvent.click(screen.getByRole("tab", { name: /Camera two/ }));
  await waitFor(() => expect(channels).toHaveLength(2));
  const second = read(channels[1]);
  if (!second) throw new Error("Missing second camera settings");
  expect(second?.confidenceThreshold).toBe(first?.confidenceThreshold);
  act(() =>
    channels[1].dispatchEvent(
      new MessageEvent("message", {
        data: encodeDetectionControlRequest({
          ...second,
          confidenceThreshold: 0.4,
        }),
      }),
    ),
  );
  expect(read(channels[1])?.confidenceThreshold).toBe(0.4);
  fireEvent.click(screen.getByRole("tab", { name: /Camera one/ }));
  await waitFor(() => expect(channels).toHaveLength(3));
  expect(read(channels[2])?.confidenceThreshold).toBe(0.7);
});

it("offers a per-camera reconnect button while the other camera is detecting", () => {
  mocks.sourceStates = [{ key: "two", status: "error", error: "offline" }];
  render(
    <CrowdDetection
      canReport={false}
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  fireEvent.click(screen.getByRole("button", { name: "Camera two に再接続" }));
  expect(mocks.retryCamera).toHaveBeenCalledExactlyOnceWith("two");
  expect(
    screen
      .getByRole("tab", { name: /Camera one/ })
      .getAttribute("aria-selected"),
  ).toBe("true");
});

it("warns about counting lines that are not linked to an observation point", () => {
  mocks.points = [{ observationPointId: "point-1", name: "入口" }];
  render(
    <CrowdDetection
      canReport
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  expect(
    screen
      .getAllByRole("status")
      .some((status) => status.textContent?.includes("観測点に紐づかないため")),
  ).toBe(true);
});
