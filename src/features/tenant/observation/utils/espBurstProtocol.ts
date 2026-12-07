/**
 * M5StampS3 カメラの `control` DataChannel で使うバースト契約。
 *
 * ESP は依頼された枚数だけ撮影して送るため、観測ページは `BURST` を
 * 繰り返し送る。ESP は 20 秒メッセージが届かないと peer を閉じるので、
 * バーストの合間にも `PING` を送る。
 */
export const ESP_BURST_FRAME_COUNT = 20;
export const ESP_BURST_INTERVAL_MS = 200;
export const ESP_BURST_PING_INTERVAL_MS = 3_000;
/**
 * `END` を取りこぼしたときに次のバーストへ進むまでの待ち時間。
 * 観測ページのフレーム停止判定（12 秒）より短くしておく。
 */
export const ESP_BURST_END_TIMEOUT_MS = 10_000;

export type EspBurstEnd = {
  id: number;
  sent: number;
  firstFrameId: number;
  lastFrameId: number;
};

export function formatEspBurstRequest(
  id: number,
  count = ESP_BURST_FRAME_COUNT,
  intervalMs = ESP_BURST_INTERVAL_MS,
): string {
  return `BURST:${id}:${count}:${intervalMs}`;
}

export function formatEspBurstPing(): string {
  return "PING";
}

export function formatEspFrameAck(frameId: number): string {
  return `ACK:${frameId}`;
}

/**
 * `END:<id>:<送った枚数>:<最初のフレーム ID>:<最後のフレーム ID>` を読む。
 * ESP は 32bit の値を符号なしで返す。
 */
export function parseEspBurstEnd(message: string): EspBurstEnd | null {
  const parts = message.trim().split(":");
  if (parts.length !== 5 || parts[0] !== "END") {
    return null;
  }
  const values = parts.slice(1).map((part) => {
    if (!/^\d+$/.test(part)) {
      return Number.NaN;
    }
    return Number(part);
  });
  if (
    values.some(
      (value) =>
        !Number.isSafeInteger(value) || value < 0 || value > 0xffffffff,
    )
  ) {
    return null;
  }
  const [id, sent, firstFrameId, lastFrameId] = values;
  return { id, sent, firstFrameId, lastFrameId };
}
