import { describe, expect, it, vi } from "vitest";
import { captureCanvasStream } from "./canvasStream";

function canvasWith(track: object, stream: object = {}) {
  return {
    captureStream: () => ({
      getTracks: () => [track],
      getVideoTracks: () => [track],
      ...stream,
    }),
  } as unknown as HTMLCanvasElement;
}

describe("captureCanvasStream", () => {
  it("requests frames from the track (Chromium, Safari)", () => {
    const requestFrame = vi.fn();
    captureCanvasStream(canvasWith({ requestFrame })).requestFrame();
    expect(requestFrame).toHaveBeenCalledOnce();
  });

  it("requests frames from the stream when the track cannot (Firefox)", () => {
    const requestFrame = vi.fn();
    captureCanvasStream(canvasWith({}, { requestFrame })).requestFrame();
    expect(requestFrame).toHaveBeenCalledOnce();
  });

  it("stops the tracks and reports an unsupported browser when neither can", () => {
    const stop = vi.fn();
    expect(() => captureCanvasStream(canvasWith({ stop }))).toThrow(
      expect.objectContaining({ reason: "browserUnsupported" }),
    );
    expect(stop).toHaveBeenCalledOnce();
  });

  it("reports an unsupported browser when captureStream is missing", () => {
    expect(() => captureCanvasStream({} as HTMLCanvasElement)).toThrow(
      expect.objectContaining({ reason: "browserUnsupported" }),
    );
  });
});
