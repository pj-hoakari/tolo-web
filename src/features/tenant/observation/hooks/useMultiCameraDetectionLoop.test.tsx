// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDetectionStores } from "@/features/tenant/detection/stores/detectionStore";
import { createBroadcastStream } from "../utils/broadcastStream";
import {
  captureCrowdFrame,
  detectCapturedCrowdFrame,
  resetCrowdTracking,
} from "../utils/detectCrowd";
import type { DeviceBurstResult } from "../utils/videoSource";
import {
  type MultiCameraDetectionLoopParams,
  useMultiCameraDetectionLoop,
} from "./useMultiCameraDetectionLoop";

vi.mock("../utils/detectCrowd", () => ({
  createCrowdDetectionState: vi.fn(() => ({})),
  captureCrowdFrame: vi.fn(() => ({
    params: { sourceWidth: 1280, sourceHeight: 720 },
  })),
  detectCapturedCrowdFrame: vi.fn(async () => ({
    detections: [],
    lineCounts: {},
  })),
  resetCrowdLineCount: vi.fn(),
  resetCrowdTracking: vi.fn(),
}));
vi.mock("../utils/broadcastStream", () => ({
  createBroadcastStream: vi.fn(() => null),
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("useMultiCameraDetectionLoop", () => {
  it.each(["waiting", "stale"] as const)(
    "yields to rendering, recovery and stop timers at interval zero when %s",
    async (phase) => {
      const stores = createDetectionStores();
      stores.settingsStore.setState({ detectionInterval: 0 });
      let recovered = false;
      let checks = 0;
      // Bound the pre-fix microtask loop so a regression fails instead of hanging Vitest.
      const ready = () => recovered || ++checks > 100 || phase === "stale";
      vi.spyOn(
        HTMLMediaElement.prototype,
        "readyState",
        "get",
      ).mockImplementation(() =>
        ready() ? HTMLMediaElement.HAVE_CURRENT_DATA : 0,
      );
      vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(
        640,
      );
      vi.spyOn(
        HTMLVideoElement.prototype,
        "videoHeight",
        "get",
      ).mockReturnValue(480);
      const onCameraPhase = vi.fn();
      const params: MultiCameraDetectionLoopParams = {
        ...stores,
        sources: new Map([
          ["camera", { kind: "objectUrl", url: "blob:camera", loop: false }],
        ]),
        selectedKey: "camera",
        isFresh: () => recovered || checks > 100,
        overlayCanvasRef: { current: null },
        status: "detecting",
        cameraSettingsStores: new Map(),
        cameraViewStateStores: new Map(),
        cameraResultStores: new Map(),
        onCameraPhase,
        onBurstTurn: vi.fn(),
        onBroadcastStreamChange: vi.fn(),
        onDetectionFrame: vi.fn(),
      };
      const { rerender } = renderHook(
        (props) => useMultiCameraDetectionLoop(props),
        { initialProps: params },
      );
      await act(async () => {});
      expect(onCameraPhase.mock.calls).toEqual([["camera", phase, undefined]]);
      expect(captureCrowdFrame).not.toHaveBeenCalled();

      const recoveryTimer = vi.fn(() => {
        recovered = true;
      });
      setTimeout(recoveryTimer, 8);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(16);
      });
      expect(recoveryTimer).toHaveBeenCalledOnce();
      expect(captureCrowdFrame).toHaveBeenCalled();
      expect(createBroadcastStream).toHaveBeenCalled();

      const stopTimer = vi.fn(() => rerender({ ...params, status: "idle" }));
      setTimeout(stopTimer, 1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(stopTimer).toHaveBeenCalledOnce();
      expect(document.querySelector("video")).toBeNull();
      expect(resetCrowdTracking).toHaveBeenCalledOnce();
      const phasesAtStop = onCameraPhase.mock.calls.length;
      const capturesAtStop = vi.mocked(captureCrowdFrame).mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(onCameraPhase).toHaveBeenCalledTimes(phasesAtStop);
      expect(captureCrowdFrame).toHaveBeenCalledTimes(capturesAtStop);
    },
  );
});

it("keeps the working camera video, tracking state and cumulative results when another source recovers", async () => {
  const stores = createDetectionStores();
  const camera = createDetectionStores();
  const good = { kind: "objectUrl", url: "blob:good", loop: false } as const;
  const params: MultiCameraDetectionLoopParams = {
    ...stores,
    sources: new Map([["good", good]]),
    selectedKey: "good",
    isFresh: () => false,
    overlayCanvasRef: { current: null },
    status: "detecting",
    cameraSettingsStores: new Map([["good", camera.settingsStore]]),
    cameraViewStateStores: new Map(),
    cameraResultStores: new Map([["good", camera.resultStore]]),
    onCameraPhase: vi.fn(),
    onBurstTurn: vi.fn(),
    onBroadcastStreamChange: vi.fn(),
    onDetectionFrame: vi.fn(),
  };
  const { rerender } = renderHook(
    (props) => useMultiCameraDetectionLoop(props),
    { initialProps: params },
  );
  const video = document.querySelector("video");
  camera.resultStore.setState({
    lineCounts: { "line-1": { forward: 12, backward: 7 } },
    detectedPeople: { all: { frames: 10, people: 25 } },
  });
  const counts = camera.resultStore.getState();
  rerender({
    ...params,
    sources: new Map([
      ["good", good],
      ["recovered", { kind: "objectUrl", url: "blob:recovered", loop: false }],
    ]),
  });
  await act(async () => {});
  expect(document.querySelector("video")).toBe(video);
  expect(camera.resultStore.getState()).toEqual(counts);
  expect(resetCrowdTracking).not.toHaveBeenCalled();
  expect(document.querySelectorAll("video")).toHaveLength(2);
});

function burstCameraParams(
  request: () => Promise<DeviceBurstResult>,
): MultiCameraDetectionLoopParams {
  const stores = createDetectionStores();
  const camera = createDetectionStores();
  return {
    ...stores,
    sources: new Map([
      [
        "esp",
        {
          kind: "stream",
          stream: new EventTarget() as MediaStream,
          burst: { isReady: () => true, request },
        },
      ],
    ]),
    selectedKey: "esp",
    isFresh: () => false,
    overlayCanvasRef: { current: null },
    status: "detecting",
    cameraSettingsStores: new Map([["esp", camera.settingsStore]]),
    cameraViewStateStores: new Map(),
    cameraResultStores: new Map([["esp", camera.resultStore]]),
    onCameraPhase: vi.fn(),
    onBurstTurn: vi.fn(),
    onBroadcastStreamChange: vi.fn(),
    onDetectionFrame: vi.fn(),
  };
}

it("requests a burst from a burst camera, infers its frames and reports the turn", async () => {
  const bitmaps = [{ close: vi.fn() }, { close: vi.fn() }];
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValueOnce(bitmaps[0]).mockResolvedValueOnce(bitmaps[1]),
  );
  vi.mocked(detectCapturedCrowdFrame)
    .mockResolvedValueOnce({ detections: [{}, {}], lineCounts: {} } as never)
    .mockResolvedValueOnce({ detections: [{}], lineCounts: {} } as never);
  const bytes = new Uint8Array([255, 216, 255, 217]);
  const request = vi.fn(
    async (): Promise<DeviceBurstResult> => ({
      kind: "timedOut",
      frames: [
        { id: 1, bytes, capturedAt: 1_000 },
        { id: 2, bytes, capturedAt: 1_230 },
      ],
      requested: 5,
      sent: null,
      waitMs: 5_000,
    }),
  );
  const params = burstCameraParams(request);
  renderHook((props) => useMultiCameraDetectionLoop(props), {
    initialProps: params,
  });
  await act(async () => {});

  expect(request).toHaveBeenCalledWith(5, 200);
  expect(
    vi.mocked(captureCrowdFrame).mock.calls.map(([source]) => source),
  ).toEqual(bitmaps);
  for (const bitmap of bitmaps) expect(bitmap.close).toHaveBeenCalledOnce();
  expect(detectCapturedCrowdFrame).toHaveBeenCalledTimes(2);
  expect(params.onCameraPhase).toHaveBeenCalledWith("esp", "ready", undefined);
  expect(params.onBurstTurn).toHaveBeenCalledExactlyOnceWith(
    "esp",
    expect.objectContaining({
      outcome: "partial",
      requested: 5,
      people: [2, 1],
      meanPeople: 1.5,
      captureIntervalMs: { min: 230, max: 230 },
      waitMs: 5_000,
      roundMs: null,
    }),
  );
  vi.unstubAllGlobals();
});

it("reports an empty turn when a burst brings no frames", async () => {
  const request = vi.fn(
    async (): Promise<DeviceBurstResult> => ({
      kind: "timedOut",
      frames: [],
      requested: 5,
      sent: null,
      waitMs: 5_000,
    }),
  );
  const params = burstCameraParams(request);
  renderHook((props) => useMultiCameraDetectionLoop(props), {
    initialProps: params,
  });
  await act(async () => {});

  expect(detectCapturedCrowdFrame).not.toHaveBeenCalled();
  expect(params.onCameraPhase).toHaveBeenCalledWith("esp", "stale", undefined);
  expect(params.onBurstTurn).toHaveBeenCalledExactlyOnceWith(
    "esp",
    expect.objectContaining({ outcome: "empty", people: [] }),
  );
});

it("keeps the previous turn when a burst could not be sent", async () => {
  const params = burstCameraParams(async () => ({
    kind: "notSent",
    reason: "channelClosed",
  }));
  renderHook((props) => useMultiCameraDetectionLoop(props), {
    initialProps: params,
  });
  await act(async () => {});

  expect(params.onCameraPhase).toHaveBeenCalledWith("esp", "stale", undefined);
  expect(params.onBurstTurn).not.toHaveBeenCalled();
});
