import { expect, it, vi } from "vitest";
import {
  type DetectionOverlayFrame,
  drawDetectionOverlay,
} from "./detectionOverlay";

it("未選択ラインは破線、編集中は実線と矢印で描く", () => {
  const strokes: unknown[] = [];
  const lineContext = {
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    setLineDash: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    closePath: vi.fn(),
    strokeStyle: "",
    stroke() {
      strokes.push(this.strokeStyle);
    },
  };
  const lineCanvas = { width: 0, height: 0, getContext: () => lineContext };
  const context = { stroke: vi.fn() };
  const frame: DetectionOverlayFrame = {
    width: 640,
    height: 480,
    detections: [],
    lineCounts: {},
    countingLines: [
      {
        id: "a",
        name: "",
        observationPointId: null,
        p1: { x: 0, y: 0 },
        p2: { x: 100, y: 100 },
        areaWidth: 48,
      },
      {
        id: "b",
        name: "",
        observationPointId: null,
        p1: { x: 10, y: 0 },
        p2: { x: 110, y: 100 },
        areaWidth: 48,
      },
    ],
  };
  drawDetectionOverlay(context as unknown as CanvasRenderingContext2D, frame, {
    lineCanvas: lineCanvas as unknown as HTMLCanvasElement,
    highlightedLineId: "b",
  });
  expect(lineCanvas.width).toBe(640);
  expect(lineCanvas.height).toBe(480);
  expect(lineContext.clearRect).toHaveBeenCalledWith(0, 0, 640, 480);
  expect(strokes).toEqual(["#22d3ee", "#fbbf24", "#fbbf24"]);
  expect(lineContext.setLineDash.mock.calls).toEqual([
    [[12, 10]],
    [[]],
    [[]],
    [[]],
  ]);
  expect(context.stroke).not.toHaveBeenCalled();
});

it.each([
  ["上に余白があるラインでは矢印の上", 240, (y: number) => y < 240 - 16],
  ["上端に近いラインでは矢印の下", 10, (y: number) => y > 10 + 16],
])("編集中のラインの名前は矢印に重ねず、%sに描く", (_, lineY, clearsArrow) => {
  const fillText = vi.fn();
  const context = new Proxy(
    { fillText, measureText: () => ({ width: 40 }) },
    { get: (target, key) => Reflect.get(target, key) ?? vi.fn() },
  );
  drawDetectionOverlay(
    context as unknown as CanvasRenderingContext2D,
    {
      width: 640,
      height: 480,
      detections: [],
      lineCounts: {},
      countingLines: [
        {
          id: "a",
          name: "入口",
          observationPointId: null,
          p1: { x: 0, y: lineY },
          p2: { x: 640, y: lineY },
          areaWidth: 48,
        },
      ],
    },
    { highlightedLineId: "a" },
  );
  expect(fillText).toHaveBeenCalledOnce();
  expect(clearsArrow(fillText.mock.calls[0][2])).toBe(true);
});
