import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type CrowdDetectionState,
  captureCrowdFrame,
  createCrowdDetectionState,
  detectCapturedCrowdFrame,
  resetCrowdLineCount,
  resetCrowdTracking,
  type TrackedDetection,
} from "./detectCrowd";

const detect = vi.hoisted(() => vi.fn(async (): Promise<never[]> => []));
vi.mock("@pj-hoakari/web-crowd-detection-utils/yolo", () => ({
  createYoloDetector: vi.fn(async () => ({
    detect,
  })),
}));
vi.mock("@pj-hoakari/web-crowd-detection-utils/onnx", () => ({
  isWebGpuAvailable: () => false,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const capturedFrame = {
  imageData: {
    width: 640,
    height: 640,
    data: new Uint8ClampedArray(640 * 640 * 4),
    colorSpace: "srgb",
  } as ImageData,
  params: {
    inputSize: 640,
    sourceWidth: 1280,
    sourceHeight: 720,
    scale: 0.5,
    padX: 0,
    padY: 140,
    contentWidth: 640,
    contentHeight: 360,
  },
};

function installFakeCapturer(
  state: CrowdDetectionState,
): ReturnType<typeof vi.fn> {
  const capture = vi.fn(() => capturedFrame);
  state.capturer = {
    inputSize: 640,
    canvas: {} as HTMLCanvasElement,
    capture,
  };
  return capture;
}

describe("per-camera crowd detection state", () => {
  it("creates independent tracker, line counter and background state", () => {
    const first = createCrowdDetectionState();
    const second = createCrowdDetectionState();

    expect(first.tracker).not.toBe(second.tracker);
    expect(first.lineCrossingCounter).not.toBe(second.lineCrossingCounter);
    expect(first.backgroundSubtractor).not.toBe(second.backgroundSubtractor);
    expect(first.capturer).toBeNull();
    expect(second.capturer).toBeNull();
  }, 30_000);

  it("resets only the state passed in", () => {
    const first = createCrowdDetectionState();
    const second = createCrowdDetectionState();
    const firstTrackerReset = vi.spyOn(first.tracker, "reset");
    const secondTrackerReset = vi.spyOn(second.tracker, "reset");
    const firstLineReset = vi.spyOn(first.lineCrossingCounter, "reset");
    const secondLineReset = vi.spyOn(second.lineCrossingCounter, "reset");
    const firstBackgroundReset = vi.spyOn(first.backgroundSubtractor, "reset");
    const secondBackgroundReset = vi.spyOn(
      second.backgroundSubtractor,
      "reset",
    );

    resetCrowdTracking(first);

    expect(firstTrackerReset).toHaveBeenCalledOnce();
    expect(firstLineReset).toHaveBeenCalledOnce();
    expect(firstBackgroundReset).toHaveBeenCalledOnce();
    expect(secondTrackerReset).not.toHaveBeenCalled();
    expect(secondLineReset).not.toHaveBeenCalled();
    expect(secondBackgroundReset).not.toHaveBeenCalled();

    resetCrowdLineCount(second);

    expect(secondLineReset).toHaveBeenCalledOnce();
    expect(firstLineReset).toHaveBeenCalledOnce();
  });

  it("captures through the capturer owned by the given state", () => {
    const first = createCrowdDetectionState();
    const second = createCrowdDetectionState();
    const firstCapture = installFakeCapturer(first);
    const secondCapture = installFakeCapturer(second);
    const firstVideo = { id: "first" } as unknown as HTMLVideoElement;
    const secondVideo = { id: "second" } as unknown as HTMLVideoElement;

    expect(captureCrowdFrame(firstVideo, first)).toBe(capturedFrame);
    expect(captureCrowdFrame(secondVideo, second)).toBe(capturedFrame);
    expect(firstCapture).toHaveBeenCalledOnce();
    expect(firstCapture.mock.calls[0][0]).toBe(firstVideo);
    expect(secondCapture).toHaveBeenCalledOnce();
    expect(secondCapture.mock.calls[0][0]).toBe(secondVideo);
  });
});

describe("detectCapturedCrowdFrame", () => {
  it("counts a person and their head once across separate crossings and track loss", async () => {
    vi.stubEnv("NEXT_PUBLIC_CROWD_DETECTION_MOCKING", undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("model")),
    );
    const state = createCrowdDetectionState();
    const update = vi.spyOn(state.tracker, "update");
    const line = {
      id: "door",
      p1: { x: 200, y: 0 },
      p2: { x: 200, y: 720 },
    };
    const options = {
      confidenceThreshold: 0.15,
      trackingDistanceThreshold: 0.8,
      countingLines: [line],
    };

    const person = (x: number, trackId = 1): TrackedDetection => ({
      trackId,
      classId: 0,
      score: 0.9,
      x1: x - 25,
      x2: x + 25,
      y1: 100,
      y2: 240,
    });
    const head = (x: number, trackId = 2): TrackedDetection => ({
      trackId,
      classId: 1,
      score: 0.9,
      x1: x - 8,
      x2: x + 8,
      y1: 100,
      y2: 120,
    });
    function frame(...boxes: TrackedDetection[]) {
      update.mockReturnValueOnce(boxes);
      return detectCapturedCrowdFrame(capturedFrame, options, state);
    }

    expect((await frame(person(180), head(168))).detections).toHaveLength(1);
    const bodyCrossing = await frame(person(205), head(193));
    expect(bodyCrossing.lineCounts.door).toEqual({ forward: 1, backward: 0 });

    for (let i = 0; i < 11; i += 1) {
      const headOnly = await frame(head(193));
      expect(headOnly.detections.map(({ trackId }) => trackId)).toEqual([1]);
    }
    const headCrossing = await frame(person(227, 3), head(215));
    expect(headCrossing.detections.map(({ trackId }) => trackId)).toEqual([1]);
    expect(headCrossing.lineCounts.door).toEqual({ forward: 1, backward: 0 });

    await frame(person(227, 3), head(215), head(180, 4));
    const anotherPersonCrossing = await frame(
      person(227, 3),
      head(215),
      head(210, 4),
    );
    expect(anotherPersonCrossing.detections).toHaveLength(2);
    expect(anotherPersonCrossing.lineCounts.door).toEqual({
      forward: 2,
      backward: 0,
    });
  });

  it("直前の推論が終わるまで次の推論を開始せず、停止済みの追跡状態を更新しない", async () => {
    detect.mockClear();
    vi.stubEnv("NEXT_PUBLIC_CROWD_DETECTION_MOCKING", undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("model")),
    );
    let finishFirst!: (value: never[]) => void;
    detect.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    );
    const first = createCrowdDetectionState();
    const second = createCrowdDetectionState();
    const update = vi.spyOn(first.tracker, "update");
    let cancelled = false;
    const options = {
      confidenceThreshold: 0.15,
      trackingDistanceThreshold: 0.8,
      countingLines: [],
    };
    const firstResult = detectCapturedCrowdFrame(
      capturedFrame,
      options,
      first,
      () => cancelled,
    );
    const failure = expect(firstResult).rejects.toThrow("Detection cancelled");
    await vi.waitFor(() => expect(finishFirst).toBeDefined());
    const secondResult = detectCapturedCrowdFrame(
      capturedFrame,
      options,
      second,
    );
    await Promise.resolve();
    expect(detect).toHaveBeenCalledTimes(1);
    cancelled = true;
    finishFirst([]);
    await failure;
    await secondResult;
    expect(detect).toHaveBeenCalledTimes(2);
    expect(update).not.toHaveBeenCalled();
  });
  it("updates only the tracker, line counter and background of the given state", async () => {
    vi.stubEnv("NEXT_PUBLIC_CROWD_DETECTION_MOCKING", undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("model")),
    );
    const first = createCrowdDetectionState();
    const second = createCrowdDetectionState();
    const firstBackground = vi.spyOn(first.backgroundSubtractor, "update");
    const secondBackground = vi.spyOn(second.backgroundSubtractor, "update");
    const firstTracker = vi.spyOn(first.tracker, "update");
    const secondTracker = vi.spyOn(second.tracker, "update");
    const firstCounter = vi.spyOn(first.lineCrossingCounter, "update");
    const secondCounter = vi.spyOn(second.lineCrossingCounter, "update");

    const frame = await detectCapturedCrowdFrame(
      capturedFrame,
      {
        confidenceThreshold: 0.15,
        trackingDistanceThreshold: 0.8,
        countingLines: [],
      },
      first,
    );

    expect(frame.detections).toEqual([]);
    expect(firstBackground).toHaveBeenCalledOnce();
    expect(firstTracker).toHaveBeenCalledOnce();
    expect(firstCounter).toHaveBeenCalledOnce();
    expect(secondBackground).not.toHaveBeenCalled();
    expect(secondTracker).not.toHaveBeenCalled();
    expect(secondCounter).not.toHaveBeenCalled();
  });
});
