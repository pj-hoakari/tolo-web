import type { YoloDetector } from "@pj-hoakari/web-crowd-detection-utils/yolo";

const CELL = 6;

function isPersonPixel(data: Uint8ClampedArray, i: number): boolean {
  return data[i] > 200 && data[i + 1] < 70 && data[i + 2] > 140;
}

/** モデルや ONNX Runtime を使わず、合成映像（mockVideoSource）の人の形を人として検出する。 */
export function createMockCrowdDetector(): Pick<YoloDetector, "detect"> {
  return {
    detect: async ({ data, width, height }) => {
      const columns = Math.ceil(width / CELL);
      const rows = Math.ceil(height / CELL);
      const marked = new Uint8Array(columns * rows);
      for (let y = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2) {
          if (isPersonPixel(data, (y * width + x) * 4)) {
            marked[Math.floor(y / CELL) * columns + Math.floor(x / CELL)] = 1;
          }
        }
      }
      const detections = [];
      for (let start = 0; start < marked.length; start++) {
        if (marked[start] !== 1) continue;
        marked[start] = 2;
        const stack = [start];
        let [minX, minY, maxX, maxY, cells] = [columns, rows, 0, 0, 0];
        while (stack.length > 0) {
          const cell = stack.pop() as number;
          const cx = cell % columns;
          const cy = Math.floor(cell / columns);
          cells += 1;
          minX = Math.min(minX, cx);
          minY = Math.min(minY, cy);
          maxX = Math.max(maxX, cx);
          maxY = Math.max(maxY, cy);
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const nx = cx + dx;
            const ny = cy + dy;
            const next = ny * columns + nx;
            if (
              nx >= 0 &&
              ny >= 0 &&
              nx < columns &&
              ny < rows &&
              marked[next] === 1
            ) {
              marked[next] = 2;
              stack.push(next);
            }
          }
        }
        if (cells < 4) continue;
        detections.push({
          x1: minX * CELL,
          y1: minY * CELL,
          x2: (maxX + 1) * CELL,
          y2: (maxY + 1) * CELL,
          score: 0.9,
          classId: 0,
        });
      }
      return detections;
    },
  };
}
