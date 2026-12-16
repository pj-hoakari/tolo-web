// @vitest-environment jsdom
import { ORPCError } from "@orpc/client";
import { signInWithCustomToken } from "firebase/auth";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFirestoreSignalingChannel } from "@/features/tenant/webrtc/utils/signalingChannel";
import type { CameraConnection } from "@/server/router";
import { createEspCameraVideoSource } from "./espVideoSource";

vi.mock("firebase/auth", () => ({
  signInWithCustomToken: vi.fn(async () => {}),
}));
vi.mock("@/features/tenant/webrtc/utils/firebase", () => ({
  getNamedAuth: vi.fn(),
  getNamedDb: vi.fn(),
}));
vi.mock("@/features/tenant/webrtc/utils/refs", () => ({
  sessionDoc: vi.fn(() => ({})),
  signalsCollection: vi.fn(),
}));
vi.mock("@/features/tenant/webrtc/utils/signalingChannel", () => ({
  clearSession: vi.fn(async () => {}),
  createFirestoreSignalingChannel: vi.fn(() => ({
    send: vi.fn(),
    listen: () => vi.fn(),
  })),
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(signInWithCustomToken).mockResolvedValue({} as never);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  vi.stubGlobal(
    "RTCPeerConnection",
    class {
      createDataChannel = vi.fn();
      addEventListener = vi.fn();
      close = vi.fn();
      createOffer = vi.fn().mockRejectedValue(new Error("offline"));
    },
  );
  Object.defineProperty(HTMLCanvasElement.prototype, "captureStream", {
    configurable: true,
    value: vi.fn(
      () =>
        ({
          getTracks: () => [{ stop: vi.fn() }],
          getVideoTracks: () => [{ requestFrame: vi.fn() }],
        }) as unknown as MediaStream,
    ),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLCanvasElement.prototype, "captureStream");
});

const connection = {
  sessionId: "session",
  firestoreToken: "token",
} as CameraConnection;
const options = {
  tenantId: "tenant",
  eventId: "event",
  edgeDeviceId: "camera",
  firebaseConfig: { projectId: "project", apiKey: "key" },
};

describe("ESP camera reconnect", () => {
  it("stops listening to signaling after the peer connects", async () => {
    const unsubscribe = vi.fn();
    vi.mocked(createFirestoreSignalingChannel).mockReturnValueOnce({
      send: vi.fn(),
      listen: () => unsubscribe,
    });
    class Peer extends EventTarget {
      connectionState = "new";
      iceGatheringState = "complete";
      localDescription = { type: "offer", sdp: "offer" };
      createDataChannel = vi.fn();
      close = vi.fn();
      createOffer = vi.fn(async () => this.localDescription);
      setLocalDescription = vi.fn(async () => {});
    }
    let peer: Peer | undefined;
    vi.stubGlobal(
      "RTCPeerConnection",
      class extends Peer {
        constructor() {
          super();
          peer = this;
        }
      },
    );
    const source = createEspCameraVideoSource({
      ...options,
      requestConnection: vi.fn().mockResolvedValue(connection),
    });
    await source.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(unsubscribe).not.toHaveBeenCalled();
    if (!peer) throw new Error("peer was not created");
    peer.connectionState = "connected";
    peer.dispatchEvent(new Event("connectionstatechange"));
    expect(unsubscribe).toHaveBeenCalledOnce();
    source.close();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
  it.each(["CONNECTION_AUTHORIZATION_REQUIRED", "CAMERA_NOT_DELEGATED"])(
    "stops retry timers for %s",
    async (code) => {
      const cause = new ORPCError("PRECONDITION_FAILED", { data: { code } });
      const requestConnection = vi
        .fn()
        .mockResolvedValueOnce(connection)
        .mockRejectedValue(cause);
      const onError = vi.fn();
      const source = createEspCameraVideoSource({
        ...options,
        requestConnection,
        onError,
      });
      await source.open();
      await vi.advanceTimersByTimeAsync(2_000);
      expect(onError).toHaveBeenCalledExactlyOnceWith(cause);
      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(requestConnection).toHaveBeenCalledTimes(2);
      source.close();
    },
  );

  it("reports authorization errors from reconnect sign-in", async () => {
    const cause = new ORPCError("PRECONDITION_FAILED", {
      data: { code: "CAMERA_NOT_DELEGATED" },
    });
    vi.mocked(signInWithCustomToken)
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(cause);
    const onError = vi.fn();
    const source = createEspCameraVideoSource({
      ...options,
      requestConnection: vi.fn().mockResolvedValue(connection),
      onError,
    });
    await source.open();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(onError).toHaveBeenCalledExactlyOnceWith(cause);
    expect(vi.getTimerCount()).toBe(0);
    source.close();
  });

  it("backs off after transient connection failures", async () => {
    const requestConnection = vi
      .fn()
      .mockResolvedValueOnce(connection)
      .mockRejectedValue(new Error("offline"));
    const onError = vi.fn();
    const source = createEspCameraVideoSource({
      ...options,
      requestConnection,
      onError,
    });
    await source.open();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(requestConnection).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(3_999);
    expect(requestConnection).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(requestConnection).toHaveBeenCalledTimes(3);
    expect(onError).not.toHaveBeenCalled();
    source.close();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("ESP camera burst requests", () => {
  it("requests a burst after jpeg opens and repeats after END", async () => {
    class FakeChannel extends EventTarget {
      readyState: RTCDataChannelState = "connecting";
      binaryType: BinaryType = "blob";
      readonly sent: string[] = [];
      constructor(readonly label: string) {
        super();
      }
      send = vi.fn((message: string) => {
        this.sent.push(message);
      });
      close = vi.fn(() => {
        this.readyState = "closed";
      });
      open() {
        this.readyState = "open";
        this.dispatchEvent(new Event("open"));
      }
    }
    class Peer extends EventTarget {
      connectionState = "new";
      iceGatheringState = "complete";
      localDescription = { type: "offer", sdp: "offer" };
      control: FakeChannel | null = null;
      createDataChannel = vi.fn((label: string) => {
        this.control = new FakeChannel(label);
        return this.control as unknown as RTCDataChannel;
      });
      close = vi.fn();
      createOffer = vi.fn(async () => this.localDescription);
      setLocalDescription = vi.fn(async () => {});
    }
    let peer: Peer | undefined;
    vi.stubGlobal(
      "RTCPeerConnection",
      class extends Peer {
        constructor() {
          super();
          peer = this;
        }
      },
    );

    const source = createEspCameraVideoSource({
      ...options,
      requestConnection: vi.fn().mockResolvedValue(connection),
    });
    await source.open();
    await vi.advanceTimersByTimeAsync(0);
    if (!peer?.control) throw new Error("control channel was not created");
    const control = peer.control;

    control.open();
    expect(control.send).not.toHaveBeenCalled();

    peer.connectionState = "connected";
    peer.dispatchEvent(new Event("connectionstatechange"));

    const jpeg = new FakeChannel("jpeg");
    peer.dispatchEvent(
      Object.assign(new Event("datachannel"), { channel: jpeg }),
    );
    jpeg.open();
    expect(control.send).toHaveBeenCalledWith("BURST:1:20:200");

    await vi.advanceTimersByTimeAsync(3_000);
    expect(control.send).toHaveBeenCalledWith("PING");

    control.dispatchEvent(
      new MessageEvent("message", { data: "END:1:20:1:20" }),
    );
    expect(control.send).toHaveBeenCalledWith("BURST:2:20:200");

    source.close();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("warns throttled with a running count when oversized JPEG frames are dropped", async () => {
    class Peer extends EventTarget {
      connectionState = "new";
      iceGatheringState = "complete";
      localDescription = { type: "offer", sdp: "offer" };
      createDataChannel = vi.fn();
      close = vi.fn();
      createOffer = vi.fn(async () => this.localDescription);
      setLocalDescription = vi.fn(async () => {});
    }
    let peer: Peer | undefined;
    vi.stubGlobal(
      "RTCPeerConnection",
      class extends Peer {
        constructor() {
          super();
          peer = this;
        }
      },
    );
    class FakeChannel extends EventTarget {
      readyState: RTCDataChannelState = "open";
      binaryType: BinaryType = "blob";
      constructor(readonly label: string) {
        super();
      }
      send = vi.fn();
      close = vi.fn();
    }
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const source = createEspCameraVideoSource({
      ...options,
      requestConnection: vi.fn().mockResolvedValue(connection),
    });
    await source.open();
    await vi.advanceTimersByTimeAsync(0);
    if (!peer) throw new Error("peer was not created");

    const jpeg = new FakeChannel("jpeg");
    peer.dispatchEvent(
      Object.assign(new Event("datachannel"), { channel: jpeg }),
    );
    const totalBytes = 256 * 1024 + 1;
    const packet = (id: number, offset: number): ArrayBuffer => {
      const buffer = new ArrayBuffer(20 + 12_000);
      const view = new DataView(buffer);
      view.setUint32(0, 0x3147504a, true);
      view.setUint32(4, id, true);
      view.setUint32(8, totalBytes, true);
      view.setUint32(12, offset, true);
      return buffer;
    };
    const send = (id: number, offset = 0) => {
      jpeg.dispatchEvent(
        new MessageEvent("message", { data: packet(id, offset) }),
      );
    };

    send(1, 0);
    send(1, 12_000);
    send(2, 0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("frame 1");
    expect(warn.mock.calls[0]?.[0]).toContain(`${totalBytes} bytes`);
    expect(warn.mock.calls[0]?.[0]).toContain(`limit ${256 * 1024} bytes`);
    expect(warn.mock.calls[0]?.[0]).toContain("dropped oversized frames: 1");

    await vi.advanceTimersByTimeAsync(5_000);
    send(3, 0);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[1]?.[0]).toContain("frame 3");
    expect(warn.mock.calls[1]?.[0]).toContain("dropped oversized frames: 3");

    source.close();
    expect(vi.getTimerCount()).toBe(0);
  });
});
