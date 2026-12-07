import { describe, expect, it } from "vitest";
import {
  ESP_BURST_FRAME_COUNT,
  ESP_BURST_INTERVAL_MS,
  formatEspBurstPing,
  formatEspBurstRequest,
  formatEspFrameAck,
  parseEspBurstEnd,
} from "./espBurstProtocol";

describe("ESP burst protocol", () => {
  it("formats a burst request with the defaults", () => {
    expect(formatEspBurstRequest(3)).toBe(
      `BURST:3:${ESP_BURST_FRAME_COUNT}:${ESP_BURST_INTERVAL_MS}`,
    );
  });

  it("formats PING and ACK", () => {
    expect(formatEspBurstPing()).toBe("PING");
    expect(formatEspFrameAck(42)).toBe("ACK:42");
  });

  it("parses END", () => {
    expect(parseEspBurstEnd("END:7:20:100:119")).toEqual({
      id: 7,
      sent: 20,
      firstFrameId: 100,
      lastFrameId: 119,
    });
    expect(parseEspBurstEnd(" END:7:20:100:119\n")).toEqual({
      id: 7,
      sent: 20,
      firstFrameId: 100,
      lastFrameId: 119,
    });
  });

  it.each([
    "",
    "END",
    "END:1:2:3",
    "END:1:2:3:4:5",
    "END:x:2:3:4",
    "END:-1:2:3:4",
    "END:4294967296:2:3:4",
    "END:1:2:3:4.5",
  ])("rejects an invalid END (%s)", (message) => {
    expect(parseEspBurstEnd(message)).toBeNull();
  });
});
