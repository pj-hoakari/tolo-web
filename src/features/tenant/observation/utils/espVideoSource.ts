import { type Auth, signInWithCustomToken } from "firebase/auth";
import type { DocumentReference, Firestore } from "firebase/firestore";
import { cameraConnectionError } from "@/features/tenant/webrtc/utils/cameraConnection";
import { ICE_SERVERS } from "@/features/tenant/webrtc/utils/config";
import {
  getNamedAuth,
  getNamedDb,
} from "@/features/tenant/webrtc/utils/firebase";
import type { FirebaseConfig } from "@/features/tenant/webrtc/utils/firebaseConfig";
import {
  type AssembledJpeg,
  JpegAssembler,
} from "@/features/tenant/webrtc/utils/jpegAssembler";
import { PeerSignalingAdapter } from "@/features/tenant/webrtc/utils/peerSignaling";
import {
  sessionDoc,
  signalsCollection,
} from "@/features/tenant/webrtc/utils/refs";
import {
  clearSession,
  createFirestoreSignalingChannel,
} from "@/features/tenant/webrtc/utils/signalingChannel";
import type { CameraConnection } from "@/server/router";
import {
  ESP_BURST_END_TIMEOUT_MS,
  ESP_BURST_PING_INTERVAL_MS,
  type EspBurstEnd,
  formatEspBurstPing,
  formatEspBurstRequest,
  formatEspFrameAck,
  parseEspBurstEnd,
} from "./espBurstProtocol";
import type {
  CrowdVideoSource,
  DeviceBurst,
  DeviceBurstReceived,
  DeviceBurstResult,
  VideoSourceDescriptor,
} from "./videoSource";

export type EspCameraSourceOptions = {
  tenantId: string;
  eventId: string;
  edgeDeviceId: string;
  firebaseConfig: FirebaseConfig;
  /**
   * セッションを作り、そのセッションに束縛された Firebase カスタムトークンを
   * 返す。トークンはセッションより先に取得できない。
   */
  requestConnection: () => Promise<CameraConnection>;
  label?: string;
  onError?: (cause: unknown) => void;
};

const APP_NAME_PREFIX = "esp-camera-console";
const RECONNECT_BASE_MS = 2_000;
const RECONNECT_MAX_MS = 15_000;
const ANSWER_TIMEOUT_MS = 20_000;
const CONNECT_TIMEOUT_MS = 25_000;
const CHANNEL_STALL_MS = 12_000;
const DISCONNECT_GRACE_MS = 5_000;
const OVERSIZED_FRAME_WARN_INTERVAL_MS = 5_000;

type PendingBurst = {
  after: number | null;
  requested: number;
  frames: AssembledJpeg[];
  end: EspBurstEnd | null;
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: DeviceBurstResult) => void;
};

function isAfter(id: number, previous: number): boolean {
  return ((id - previous) | 0) > 0;
}

function framesInBurst(burst: PendingBurst): AssembledJpeg[] {
  const { end } = burst;
  if (!end) {
    return burst.frames;
  }
  return burst.frames.filter(
    (frame) =>
      !isAfter(end.firstFrameId, frame.id) &&
      !isAfter(frame.id, end.lastFrameId),
  );
}

function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs: number,
): Promise<void> {
  if (pc.iceGatheringState === "complete") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", onChange);
      resolve();
    };
    const onChange = () => {
      if (pc.iceGatheringState === "complete") {
        finish();
      }
    };
    const timer = setTimeout(finish, timeoutMs);
    pc.addEventListener("icegatheringstatechange", onChange);
  });
}

/**
 * 観測ページを ESP セッションの console 役にして、ESP の `jpeg`
 * DataChannel を MediaStream として取り出す。
 *
 * 管理 UI ↔ 観測ページの経路（onSnapshot）とは別の Firebase アプリを使い、
 * 観測ページ自身の edge サインインと共存させる。シグナリングの受信には
 * Firestore のリスナーを使う。
 *
 * ESP は ACK が 10 秒途絶えると peer を閉じ、こちらも接続が切れたら
 * 新しいセッションを作り直す。canvas / MediaStream は再接続をまたいで
 * 維持するので、観測ページの映像要素と管理UI向け配信はそのまま復帰する。
 */
class EspCameraLink {
  private readonly options: EspCameraSourceOptions;
  private readonly appName: string;

  private auth!: Auth;
  private db!: Firestore;
  private canvas!: HTMLCanvasElement;
  private context!: CanvasRenderingContext2D;
  private stream!: MediaStream;
  private track!: CanvasCaptureMediaStreamTrack;
  private pendingConnection: CameraConnection | null = null;

  private closed = false;
  private generation = 0;
  private lastDecodedFrameAt: number | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = RECONNECT_BASE_MS;
  private closeCurrent: (() => void) | null = null;
  private oversizedFrameCount = 0;
  private lastOversizedFrameWarnAt: number | null = null;
  private burstCurrent: DeviceBurst | null = null;

  constructor(options: EspCameraSourceOptions) {
    this.options = options;
    this.appName = `${APP_NAME_PREFIX}:${options.edgeDeviceId}`;
  }

  async open(): Promise<VideoSourceDescriptor> {
    this.auth = getNamedAuth(this.options.firebaseConfig, this.appName);
    this.db = getNamedDb(this.options.firebaseConfig, this.appName);

    // カスタムトークンはセッションに束縛されるため、セッションを作ってから
    // 取得してサインインする。ここで失敗したら open の失敗として扱い、
    // ほかのカメラの映像には影響させない。
    const connection = await this.options.requestConnection();
    if (this.closed) {
      throw new Error("ESP カメラの接続が中止されました");
    }
    await signInWithCustomToken(this.auth, connection.firestoreToken);
    if (this.closed) {
      throw new Error("ESP カメラの接続が中止されました");
    }
    this.pendingConnection = connection;

    this.lastDecodedFrameAt = null;
    this.canvas = document.createElement("canvas");
    const context = this.canvas.getContext("2d");
    if (!context) {
      throw new Error("ESP カメラ用の canvas を初期化できませんでした");
    }
    this.context = context;

    this.stream = this.canvas.captureStream(0);
    const track = this.stream.getVideoTracks()[0] as
      | CanvasCaptureMediaStreamTrack
      | undefined;
    if (!track || typeof track.requestFrame !== "function") {
      for (const t of this.stream.getTracks()) t.stop();
      throw new Error(
        "このブラウザは canvas の手動フレーム送出に対応していません",
      );
    }
    this.track = track;

    void this.connect();
    return {
      kind: "stream",
      stream: this.stream,
      burst: {
        isReady: () => this.burstCurrent?.isReady() ?? false,
        request: (count, intervalMs) =>
          this.burstCurrent?.request(count, intervalMs) ??
          Promise.resolve({ kind: "notSent", reason: "inactive" }),
      },
    };
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.generation += 1;
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.closeCurrent?.();
    this.closeCurrent = null;
    this.lastDecodedFrameAt = null;
    for (const track of this.stream?.getTracks() ?? []) {
      track.stop();
    }
    this.pendingConnection = null;
  }

  lastFrameAt(): number | null {
    return this.lastDecodedFrameAt;
  }

  private scheduleReconnect(): void {
    if (this.closed) {
      return;
    }
    const delay = this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, RECONNECT_MAX_MS);
    console.info(`[esp-camera] reconnect in ${delay} ms`);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.connect();
    }, delay);
  }

  private async connect(): Promise<void> {
    if (this.closed) {
      return;
    }
    const generation = ++this.generation;

    let sessionRef: DocumentReference | null = null;
    let pc: RTCPeerConnection | null = null;
    let unsubscribe: (() => void) | null = null;
    let jpegChannel: RTCDataChannel | null = null;
    let controlChannel: RTCDataChannel | null = null;
    let answerTimer: ReturnType<typeof setTimeout> | null = null;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let disconnectedTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let channelTimer: ReturnType<typeof setInterval> | null = null;
    let burstId = 0;
    let burst: PendingBurst | null = null;
    let lastFrameId: number | null = null;
    let sessionActive = true;
    let decoding = false;
    let pending: AssembledJpeg | null = null;
    let finished = false;

    const settleBurst = (
      kind: DeviceBurstReceived["kind"],
      frames: AssembledJpeg[],
    ): void => {
      const current = burst;
      if (!current) {
        return;
      }
      burst = null;
      clearTimeout(current.timer);
      current.resolve({
        kind,
        frames: [...frames].sort((a, b) => (a.capturedAt - b.capturedAt) | 0),
        requested: current.requested,
      });
    };

    let cancel: (() => void) | null = null;
    let burstHandle: DeviceBurst | null = null;
    const finish = (retry: boolean) => {
      if (finished) {
        return;
      }
      finished = true;
      sessionActive = false;
      this.lastDecodedFrameAt = null;
      if (answerTimer !== null) clearTimeout(answerTimer);
      if (connectTimer !== null) clearTimeout(connectTimer);
      if (disconnectedTimer !== null) clearTimeout(disconnectedTimer);
      if (pingTimer !== null) clearInterval(pingTimer);
      if (channelTimer !== null) clearInterval(channelTimer);
      answerTimer = null;
      connectTimer = null;
      disconnectedTimer = null;
      pingTimer = null;
      channelTimer = null;
      settleBurst("disconnected", []);
      if (burstHandle && this.burstCurrent === burstHandle) {
        this.burstCurrent = null;
      }
      unsubscribe?.();
      unsubscribe = null;
      controlChannel?.close();
      controlChannel = null;
      jpegChannel?.close();
      jpegChannel = null;
      pc?.close();
      pc = null;
      if (sessionRef) {
        void clearSession(sessionRef).catch((error) =>
          console.error("[esp-camera] セッションの削除に失敗しました", error),
        );
        sessionRef = null;
      }
      if (cancel && this.closeCurrent === cancel) {
        this.closeCurrent = null;
      }
      if (this.closed || generation !== this.generation) {
        return;
      }
      if (retry) {
        this.scheduleReconnect();
      }
    };
    cancel = () => finish(false);
    this.closeCurrent = cancel;

    const sendControl = (message: string): boolean => {
      if (!sessionActive || controlChannel?.readyState !== "open") {
        return false;
      }
      try {
        controlChannel.send(message);
        return true;
      } catch (error) {
        console.warn(
          "[esp-camera] control チャネルへ送信できませんでした",
          error,
        );
        return false;
      }
    };

    const completeBurst = (): void => {
      if (!burst?.end) {
        return;
      }
      const frames = framesInBurst(burst);
      if (frames.length >= burst.end.sent) {
        settleBurst("completed", frames);
      }
    };

    const notSent = (
      reason: Extract<DeviceBurstResult, { kind: "notSent" }>["reason"],
    ): Promise<DeviceBurstResult> =>
      Promise.resolve({ kind: "notSent", reason });

    const requestBurst = (
      count: number,
      intervalMs: number,
    ): Promise<DeviceBurstResult> => {
      if (!sessionActive) {
        return notSent("inactive");
      }
      if (burst) {
        return notSent("busy");
      }
      if (jpegChannel?.readyState !== "open") {
        return notSent("channelClosed");
      }
      const nextBurstId = burstId >= 0xffffffff ? 1 : burstId + 1;
      if (!sendControl(formatEspBurstRequest(nextBurstId, count, intervalMs))) {
        return notSent("sendFailed");
      }
      burstId = nextBurstId;
      return new Promise((resolve) => {
        burst = {
          after: lastFrameId,
          requested: count,
          frames: [],
          end: null,
          resolve,
          timer: setTimeout(() => {
            const current = burst;
            if (!current) {
              return;
            }
            const frames = framesInBurst(current);
            settleBurst("timedOut", frames);
            if (frames.length === 0) {
              console.warn("[esp-camera] no burst frames; reconnecting");
              finish(true);
            }
          }, ESP_BURST_END_TIMEOUT_MS),
        };
      });
    };
    burstHandle = {
      isReady: () =>
        sessionActive &&
        controlChannel?.readyState === "open" &&
        jpegChannel?.readyState === "open",
      request: requestBurst,
    };
    this.burstCurrent = burstHandle;

    const onControlMessage = (message: string): void => {
      const end = parseEspBurstEnd(message);
      if (!end || !burst || end.id !== burstId) {
        return;
      }
      burst.end = end;
      completeBurst();
    };

    const startControlChannel = (channel: RTCDataChannel | null): void => {
      if (!channel) {
        return;
      }
      controlChannel = channel;
      channel.addEventListener("message", (message) => {
        if (typeof message.data === "string") {
          onControlMessage(message.data);
        }
      });
      const startPing = () => {
        if (!sessionActive) {
          return;
        }
        if (pingTimer !== null) {
          clearInterval(pingTimer);
        }
        pingTimer = setInterval(() => {
          sendControl(formatEspBurstPing());
        }, ESP_BURST_PING_INTERVAL_MS);
      };
      if (channel.readyState === "open") {
        startPing();
      } else {
        channel.addEventListener("open", startPing);
      }
    };

    const draw = async (frame: AssembledJpeg): Promise<void> => {
      if (!sessionActive) {
        return;
      }
      decoding = true;
      try {
        const bitmap = await createImageBitmap(
          new Blob([frame.bytes], { type: "image/jpeg" }),
        );
        try {
          if (!sessionActive) {
            return;
          }
          if (
            this.canvas.width !== bitmap.width ||
            this.canvas.height !== bitmap.height
          ) {
            this.canvas.width = bitmap.width;
            this.canvas.height = bitmap.height;
          }
          this.context.drawImage(bitmap, 0, 0);
          this.track.requestFrame();
          this.lastDecodedFrameAt = performance.now();
          if (jpegChannel?.readyState === "open") {
            jpegChannel.send(formatEspFrameAck(frame.id));
          }
        } finally {
          bitmap.close();
        }
      } catch (error) {
        console.error("[esp-camera] JPEG の描画に失敗しました", error);
      } finally {
        decoding = false;
        const next = pending;
        pending = null;
        if (next && sessionActive) {
          void draw(next);
        }
      }
    };

    try {
      const pendingConnection = this.pendingConnection;
      const connection =
        pendingConnection ?? (await this.options.requestConnection());
      this.pendingConnection = null;
      if (this.closed || generation !== this.generation) {
        cancel();
        return;
      }
      if (!pendingConnection) {
        await signInWithCustomToken(this.auth, connection.firestoreToken);
        if (this.closed || generation !== this.generation) {
          cancel();
          return;
        }
      }

      const { sessionId } = connection;
      sessionRef = sessionDoc(
        this.db,
        this.options.tenantId,
        this.options.eventId,
        this.options.edgeDeviceId,
        sessionId,
      );
      const channel = createFirestoreSignalingChannel({
        signalsRef: signalsCollection(sessionRef),
        self: "console",
      });
      const adapter = new PeerSignalingAdapter(channel.send);
      const peer = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pc = peer;
      const assembler = new JpegAssembler({
        onOversizedFrame: (frame) => {
          this.oversizedFrameCount += 1;
          const now = performance.now();
          if (
            this.lastOversizedFrameWarnAt !== null &&
            now - this.lastOversizedFrameWarnAt <
              OVERSIZED_FRAME_WARN_INTERVAL_MS
          ) {
            return;
          }
          this.lastOversizedFrameWarnAt = now;
          console.warn(
            `[esp-camera] oversized JPEG frame ${frame.id} dropped: ${frame.totalBytes} bytes exceeds limit ${frame.maxBytes} bytes (dropped oversized frames: ${this.oversizedFrameCount})`,
          );
        },
      });

      // SCTP を交渉し、バースト依頼を送る `control`。ESP は接続後に `jpeg` を作る。
      startControlChannel(peer.createDataChannel("control"));

      peer.addEventListener("datachannel", (event) => {
        const incoming = event.channel;
        if (incoming.label !== "jpeg") {
          return;
        }
        incoming.binaryType = "arraybuffer";
        jpegChannel = incoming;
        incoming.addEventListener("message", (message) => {
          if (!sessionActive || !(message.data instanceof ArrayBuffer)) {
            return;
          }
          const frame = assembler.push(message.data);
          if (!frame) {
            return;
          }
          lastFrameId = frame.id;
          if (
            burst &&
            (burst.after === null || isAfter(frame.id, burst.after))
          ) {
            burst.frames.push(frame);
            completeBurst();
          }
          if (decoding) {
            pending = frame;
          } else {
            void draw(frame);
          }
        });
      });

      peer.addEventListener("connectionstatechange", () => {
        if (!sessionActive) {
          return;
        }
        switch (peer.connectionState) {
          case "connected":
            unsubscribe?.();
            unsubscribe = null;
            this.retryDelay = RECONNECT_BASE_MS;
            if (answerTimer !== null) {
              clearTimeout(answerTimer);
              answerTimer = null;
            }
            if (connectTimer !== null) {
              clearTimeout(connectTimer);
              connectTimer = null;
            }
            if (disconnectedTimer !== null) {
              clearTimeout(disconnectedTimer);
              disconnectedTimer = null;
            }
            break;
          case "failed":
          case "closed":
            console.warn(
              "[esp-camera] peer connection closed; reconnecting",
              peer.connectionState,
            );
            finish(true);
            break;
          case "disconnected":
            if (disconnectedTimer !== null) {
              clearTimeout(disconnectedTimer);
            }
            disconnectedTimer = setTimeout(() => {
              disconnectedTimer = null;
              if (sessionActive && peer.connectionState !== "connected") {
                finish(true);
              }
            }, DISCONNECT_GRACE_MS);
            break;
          default:
            break;
        }
      });

      unsubscribe = channel.listen((message) => adapter.deliver(message));
      adapter.onDescription(async (description) => {
        if (!sessionActive) {
          return;
        }
        if (
          description.type !== "answer" ||
          peer.signalingState !== "have-local-offer"
        ) {
          return;
        }
        try {
          await peer.setRemoteDescription(description);
          if (answerTimer !== null) {
            clearTimeout(answerTimer);
            answerTimer = null;
          }
        } catch (error) {
          console.error("[esp-camera] SDP answer の適用に失敗しました", error);
          finish(true);
        }
      });

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      // ESP は non-trickle で answer を返すため、候補を集めてから 1 回だけ書く。
      await waitForIceGathering(peer, 15_000);
      if (!sessionActive || this.closed || generation !== this.generation) {
        cancel();
        return;
      }
      if (!peer.localDescription) {
        throw new Error("SDP offer を作成できませんでした");
      }
      channel.send({
        kind: "description",
        description: peer.localDescription,
      });
      answerTimer = setTimeout(() => {
        answerTimer = null;
        if (sessionActive) {
          console.warn("[esp-camera] answer timeout; reconnecting");
          finish(true);
        }
      }, ANSWER_TIMEOUT_MS);
      connectTimer = setTimeout(() => {
        connectTimer = null;
        if (sessionActive && peer.connectionState !== "connected") {
          console.warn("[esp-camera] connection timeout; reconnecting");
          finish(true);
        }
      }, CONNECT_TIMEOUT_MS);
      let readyAt = performance.now();
      channelTimer = setInterval(() => {
        if (
          !sessionActive ||
          peer.connectionState !== "connected" ||
          burstHandle?.isReady()
        ) {
          readyAt = performance.now();
          return;
        }
        if (performance.now() - readyAt > CHANNEL_STALL_MS) {
          console.warn("[esp-camera] data channels not open; reconnecting");
          finish(true);
        }
      }, 2_000);
    } catch (error) {
      console.error("[esp-camera] セッションの確立に失敗しました", error);
      if (this.closed || generation !== this.generation) {
        finish(false);
        return;
      }
      if (cameraConnectionError(error)) {
        finish(false);
        this.options.onError?.(error);
      } else {
        finish(true);
      }
    }
  }
}

export function createEspCameraVideoSource(
  options: EspCameraSourceOptions,
): CrowdVideoSource {
  const link = new EspCameraLink(options);

  return {
    label: options.label ?? `ESP (${options.edgeDeviceId})`,
    open(): Promise<VideoSourceDescriptor> {
      return link.open();
    },
    close() {
      link.close();
    },
    lastFrameAt() {
      return link.lastFrameAt();
    },
  };
}
