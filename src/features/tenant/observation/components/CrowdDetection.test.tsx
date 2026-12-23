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
import type { CameraCyclePhase } from "../utils/cameraScheduler";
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
    burstPeople: {} as Record<string, number | null>,
    phases: [] as [string, CameraCyclePhase][],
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
      onBurstPeople,
      onCameraPhase,
    }: {
      onBroadcastStreamChange: (stream: MediaStream) => void;
      onBurstPeople: (key: string, meanPeople: number | null) => void;
      onCameraPhase: (key: string, phase: CameraCyclePhase) => void;
    }) => {
      useEffect(
        () => onBroadcastStreamChange(mocks.stream),
        [onBroadcastStreamChange],
      );
      useEffect(() => {
        for (const [key, people] of Object.entries(mocks.burstPeople)) {
          onBurstPeople(key, people);
        }
        for (const [key, phase] of mocks.phases) onCameraPhase(key, phase);
      }, [onBurstPeople, onCameraPhase]);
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
vi.mock("./CrowdDetectionView", () => ({
  CrowdDetectionView: ({
    notices,
    people,
  }: {
    notices: ReactNode;
    people?: number | null;
  }) => (
    <>
      <output aria-label="people">{String(people)}</output>
      {notices}
    </>
  ),
}));
vi.mock("@/features/tenant/detection/components/DetectionLineActions", () => ({
  DetectionLineCreationModeToggle: () => null,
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
  mocks.burstPeople = {};
  mocks.phases = [];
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

it("ESP カメラが紐づくページでは、カメラの種類の説明を出さない", () => {
  render(
    <CrowdDetection
      canReport={false}
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  expect(screen.getAllByRole("tab")).toHaveLength(2);
  expect(screen.queryByText(/使うカメラ/)).toBeNull();
  expect(screen.queryByRole("button", { name: "カメラを起動" })).toBeNull();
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
  expect(screen.getByText("使うカメラ: この PC のカメラ")).toBeDefined();
  expect(screen.getByText("ESP カメラが紐づいていません")).toBeDefined();
});

it("shows each camera's rounded people count in its tab and passes the selected one to the view", () => {
  mocks.videoSource = {
    kind: "stream",
    stream: mocks.stream,
    burst: {
      isReady: () => true,
      request: async () => ({ kind: "notSent", reason: "inactive" }),
    },
  };
  mocks.burstPeople = { one: 8 / 3, two: null };
  mocks.phases = [
    ["one", "ready"],
    ["two", "stale"],
  ];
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
    screen.getByRole("tab", { name: "Camera one: 観測中、3 人" }),
  ).toBeDefined();
  expect(screen.getByLabelText("people").textContent).toBe("3");

  fireEvent.click(screen.getByRole("tab", { name: "Camera two: 映像なし" }));
  expect(screen.getByLabelText("people").textContent).toBe("null");
});

it("映像が途切れたカメラやエラーのカメラでは、古い人数を出さない", () => {
  mocks.burstPeople = { one: 3, two: 2 };
  mocks.phases = [
    ["one", "ready"],
    ["one", "stale"],
    ["two", "error"],
    ["two", "inferring"],
  ];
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
    screen.getByRole("tab", { name: "Camera one: 映像なし" }),
  ).toBeDefined();
  expect(screen.getByRole("tab", { name: "Camera two: エラー" })).toBeDefined();
  expect(screen.getByLabelText("people").textContent).toBe("null");
});

it("keeps each camera's last status while the next capture is in progress", () => {
  mocks.phases = [
    ["one", "ready"],
    ["one", "capturing"],
    ["two", "stale"],
    ["two", "capturing"],
  ];
  render(
    <CrowdDetection
      canReport={false}
      tenantId="tenant"
      eventId="event"
      edgeDeviceId="page"
    />,
    { wrapper: CrowdDetectionTestProvider },
  );
  expect(screen.getByRole("tab", { name: "Camera one: 観測中" })).toBeDefined();
  expect(
    screen.getByRole("tab", { name: "Camera two: 映像なし" }),
  ).toBeDefined();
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
  const warning = screen
    .getAllByRole("status")
    .find((status) => status.textContent?.includes("観測点に紐づかないため"));
  expect(warning?.textContent).toContain("計測値を送りません: ライン 1");
  expect(warning?.textContent).toContain("「観測点を追加」を押してください");
});
