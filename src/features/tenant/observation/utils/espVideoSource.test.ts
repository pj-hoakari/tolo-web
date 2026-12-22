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

class FakeChannel extends EventTarget {
  readyState: RTCDataChannelState = "connecting";
  binaryType: BinaryType = "blob";
  constructor(readonly label: string) {
    super();
  }
  send = vi.fn();
  close = vi.fn(() => {
    this.readyState = "closed";
  });
  open() {
    this.readyState = "open";
    this.dispatchEvent(new Event("open"));
  }
}

function jpegPacket(id: number, capturedAt: number): ArrayBuffer {
  const jpeg = new Uint8Array([255, 216, 0, 255, 217]);
  const buffer = new ArrayBuffer(20 + jpeg.length);
  const view = new DataView(buffer);
  view.setUint32(0, 0x3147504a, true);
  view.setUint32(4, id, true);
  view.setUint32(8, jpeg.length, true);
  view.setUint32(12, 0, true);
  view.setUint32(16, capturedAt, true);
  new Uint8Array(buffer, 20).set(jpeg);
  return buffer;
}

async function openBurstCamera() {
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
  const peers: Peer[] = [];
  vi.stubGlobal(
    "RTCPeerConnection",
    class extends Peer {
      constructor() {
        super();
        peers.push(this);
      }
    },
  );
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() })),
  );
  const source = createEspCameraVideoSource({
    ...options,
    requestConnection: vi.fn().mockResolvedValue(connection),
  });
  const descriptor = await source.open();
  await vi.advanceTimersByTimeAsync(0);
  const peer = peers[0];
  if (!peer?.control || descriptor.kind !== "stream" || !descriptor.burst) {
    throw new Error("burst camera was not opened");
  }
  const control = peer.control;
  const burst = descriptor.burst;
  expect(burst.isReady()).toBe(false);
  control.open();
  peer.connectionState = "connected";
  peer.dispatchEvent(new Event("connectionstatechange"));
  const jpeg = new FakeChannel("jpeg");
  peer.dispatchEvent(
    Object.assign(new Event("datachannel"), { channel: jpeg }),
  );
  jpeg.open();
  const sendFrame = (id: number, capturedAt: number) =>
    jpeg.dispatchEvent(
      new MessageEvent("message", { data: jpegPacket(id, capturedAt) }),
    );
  const sendControl = (data: string) =>
    control.dispatchEvent(new MessageEvent("message", { data }));
  return { source, burst, control, peers, sendFrame, sendControl };
}

describe("ESP camera burst requests", () => {
  it("requests bursts only when asked and keeps sending PING", async () => {
    const { source, burst, control } = await openBurstCamera();
    expect(burst.isReady()).toBe(true);
    expect(control.send).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(3_000);
    expect(control.send).toHaveBeenCalledExactlyOnceWith("PING");

    void burst.request(5, 200);
    expect(control.send).toHaveBeenLastCalledWith("BURST:1:5:200");

    source.close();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("returns the frames in the END range in capture order", async () => {
    const { source, burst, sendFrame, sendControl } = await openBurstCamera();
    sendFrame(10, 900);

    const result = burst.request(3, 200);
    sendFrame(11, 1_000);
    sendFrame(12, 1_230);
    sendControl("END:1:3:11:13");
    sendFrame(13, 1_400);

    await expect(result).resolves.toEqual({
      kind: "completed",
      frames: [
        expect.objectContaining({ id: 11, capturedAt: 1_000 }),
        expect.objectContaining({ id: 12, capturedAt: 1_230 }),
        expect.objectContaining({ id: 13, capturedAt: 1_400 }),
      ],
      requested: 3,
    });
    source.close();
  });

  it("returns the received frames when END is lost", async () => {
    const { source, burst, control, peers, sendFrame } =
      await openBurstCamera();

    const result = burst.request(5, 200);
    sendFrame(1, 500);
    sendFrame(2, 700);
    await vi.advanceTimersByTimeAsync(5_000);

    await expect(result).resolves.toMatchObject({
      kind: "timedOut",
      frames: [{ id: 1 }, { id: 2 }],
      requested: 5,
    });
    expect(peers).toHaveLength(1);

    void burst.request(5, 200);
    expect(control.send).toHaveBeenLastCalledWith("BURST:2:5:200");
    source.close();
  });

  it("reconnects when a burst brings nothing", async () => {
    const { source, burst, peers } = await openBurstCamera();

    const result = burst.request(5, 200);
    await vi.advanceTimersByTimeAsync(5_000);

    await expect(result).resolves.toMatchObject({
      kind: "timedOut",
      frames: [],
    });
    expect(burst.isReady()).toBe(false);
    await expect(burst.request(5, 200)).resolves.toEqual({
      kind: "notSent",
      reason: "inactive",
    });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(peers).toHaveLength(2);
    source.close();
  });

  it("reconnects when END arrives but its frames do not", async () => {
    const { source, burst, peers, sendControl } = await openBurstCamera();

    const result = burst.request(5, 200);
    sendControl("END:1:5:1:5");
    await vi.advanceTimersByTimeAsync(5_000);

    await expect(result).resolves.toMatchObject({
      kind: "timedOut",
      frames: [],
    });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(peers).toHaveLength(2);
    source.close();
  });

  it("does not send a second burst while one is in flight", async () => {
    const { source, burst, control } = await openBurstCamera();

    const first = burst.request(5, 200);
    await expect(burst.request(5, 200)).resolves.toEqual({
      kind: "notSent",
      reason: "busy",
    });
    expect(control.send).toHaveBeenCalledOnce();

    source.close();
    await expect(first).resolves.toMatchObject({
      kind: "disconnected",
      frames: [],
    });
  });

  it("reconnects when jpeg does not open on a connected peer", async () => {
    const peers: EventTarget[] = [];
    class Peer extends EventTarget {
      connectionState = "new";
      iceGatheringState = "complete";
      localDescription = { type: "offer", sdp: "offer" };
      createDataChannel = vi.fn(
        (label: string) => new FakeChannel(label) as unknown as RTCDataChannel,
      );
      close = vi.fn();
      createOffer = vi.fn(async () => this.localDescription);
      setLocalDescription = vi.fn(async () => {});
      constructor() {
        super();
        peers.push(this);
      }
    }
    vi.stubGlobal("RTCPeerConnection", Peer);
    const source = createEspCameraVideoSource({
      ...options,
      requestConnection: vi.fn().mockResolvedValue(connection),
    });
    await source.open();
    await vi.advanceTimersByTimeAsync(0);
    const [peer] = peers as Peer[];
    peer.connectionState = "connected";
    peer.dispatchEvent(new Event("connectionstatechange"));

    await vi.advanceTimersByTimeAsync(12_000);
    expect(peers).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(peers).toHaveLength(2);
    source.close();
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
