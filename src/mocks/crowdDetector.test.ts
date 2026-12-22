import { describe, expect, it } from "vitest";
import { createMockCrowdDetector } from "./crowdDetector";

const frame = (width: number, height: number, boxes: number[][]) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x1, y1, x2, y2] of boxes) {
    for (let y = y1; y < y2; y++) {
      for (let x = x1; x < x2; x++) {
        data.set([255, 0, 200, 255], (y * width + x) * 4);
      }
    }
  }
  return { data, width, height } as ImageData;
};

describe("createMockCrowdDetector", () => {
  it("合成映像の人の形を 1 人ずつ枠で返し、ほかの色は無視する", async () => {
    const image = frame(120, 120, [
      [10, 10, 22, 40],
      [60, 50, 72, 90],
    ]);
    image.data.set([240, 80, 200, 255], (100 * 120 + 100) * 4);
    const detections = await createMockCrowdDetector().detect(image);
    expect(detections).toHaveLength(2);
    expect(detections[0]).toMatchObject({ x1: 6, y1: 6, x2: 24, y2: 42 });
  });

  it("人の形がなければ何も返さない", async () => {
    await expect(
      createMockCrowdDetector().detect(frame(60, 60, [])),
    ).resolves.toEqual([]);
  });
});
