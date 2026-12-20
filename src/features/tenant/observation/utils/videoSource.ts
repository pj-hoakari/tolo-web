export type DeviceBurstFrame = {
  readonly id: number;
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly capturedAt: number;
};

export type DeviceBurstReceived = {
  readonly kind: "completed" | "timedOut" | "disconnected";
  readonly frames: DeviceBurstFrame[];
  readonly requested: number;
  readonly sent: number | null;
  readonly waitMs: number;
};

export type DeviceBurstResult =
  | DeviceBurstReceived
  | {
      readonly kind: "notSent";
      readonly reason: "inactive" | "busy" | "channelClosed" | "sendFailed";
    };

export type DeviceBurst = {
  isReady(): boolean;
  request(count: number, intervalMs: number): Promise<DeviceBurstResult>;
};

export type VideoSourceDescriptor =
  | {
      readonly kind: "stream";
      readonly stream: MediaStream;
      readonly burst?: DeviceBurst;
    }
  | {
      readonly kind: "objectUrl";
      readonly url: string;
      readonly loop: boolean;
    };

/** この時間だけ新しいフレームが届かなければ、映像は止まっているとみなす。 */
export const FRAME_STALE_AFTER_MS = 15_000;

export function isFrameFresh(
  lastFrameAt: number | null,
  now = performance.now(),
  staleAfterMs = FRAME_STALE_AFTER_MS,
): boolean {
  return lastFrameAt !== null && now - lastFrameAt <= staleAfterMs;
}

export interface CrowdVideoSource {
  readonly label: string;
  open(): Promise<VideoSourceDescriptor>;
  close(): void;
  /** 最後にフレームを描画した時刻。まだフレームがなければ null。 */
  lastFrameAt(): number | null;
}

export type CrowdVideoSourceFactory = () => CrowdVideoSource;

export type CameraAccessFailure =
  "permissionDenied" | "notFound" | "unsupported" | "unavailable";

export class CameraAccessError extends Error {
  constructor(
    readonly reason: CameraAccessFailure,
    options?: ErrorOptions,
  ) {
    super(`Failed to access the camera (${reason})`, options);
    this.name = "CameraAccessError";
  }
}

function cameraAccessFailure(cause: unknown): CameraAccessFailure {
  if (!(cause instanceof DOMException)) return "unavailable";
  switch (cause.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "permissionDenied";
    case "NotFoundError":
      return "notFound";
    case "NotSupportedError":
      return "unsupported";
    default:
      return "unavailable";
  }
}

export function createCameraVideoSource(): CrowdVideoSource {
  let stream: MediaStream | null = null;

  return {
    label: "Camera",
    async open() {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new CameraAccessError("unsupported");
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        });
      } catch (cause) {
        throw new CameraAccessError(cameraAccessFailure(cause), { cause });
      }
      return { kind: "stream", stream };
    },
    close() {
      for (const track of stream?.getTracks() ?? []) {
        track.stop();
      }
      stream = null;
    },
    lastFrameAt() {
      const track = stream?.getVideoTracks()[0];
      return track?.readyState === "live" ? performance.now() : null;
    },
  };
}

export type VideoFileSourceOptions = {
  loop?: boolean;
};

export function createVideoFileSource(
  file: File,
  options: VideoFileSourceOptions = {},
): CrowdVideoSource {
  const { loop = true } = options;
  let objectUrl: string | null = null;

  return {
    label: `File: ${file.name}`,
    async open() {
      objectUrl = URL.createObjectURL(file);
      return { kind: "objectUrl", url: objectUrl, loop };
    },
    close() {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
      }
    },
    lastFrameAt() {
      return objectUrl ? performance.now() : null;
    },
  };
}
