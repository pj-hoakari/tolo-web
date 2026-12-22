import { CameraAccessError } from "./videoSource";

type FrameRequester = { requestFrame?: () => void };

export type ManualCanvasStream = {
  stream: MediaStream;
  requestFrame: () => void;
};

export function captureCanvasStream(
  canvas: HTMLCanvasElement,
): ManualCanvasStream {
  if (typeof canvas.captureStream !== "function") {
    throw new CameraAccessError("browserUnsupported");
  }
  const stream = canvas.captureStream(0);
  const requester = [stream.getVideoTracks()[0], stream].find(
    (target) =>
      typeof (target as FrameRequester | undefined)?.requestFrame ===
      "function",
  ) as Required<FrameRequester> | undefined;
  if (!requester) {
    for (const track of stream.getTracks()) track.stop();
    throw new CameraAccessError("browserUnsupported");
  }
  return { stream, requestFrame: () => requester.requestFrame() };
}
