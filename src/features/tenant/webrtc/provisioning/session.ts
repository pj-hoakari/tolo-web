import { ProvisioningTimeoutError, type SerialMessageChannel } from "./channel";
import type { DeviceMessage } from "./protocol";

export type ProvisioningStep =
  | "selecting"
  | "opening"
  | "checkingCapabilities"
  | "uploadingCredentials"
  | "writing"
  | "waitingConfig"
  | "rebooting"
  | "waitingAuthorization"
  | "reconnecting"
  | "approving"
  | "waitingResult";

export type ProvisioningSessionState =
  | { kind: "idle" }
  | {
      kind: "running";
      step: ProvisioningStep;
      detail?: string;
      userCode?: string;
    }
  | { kind: "manual" }
  | { kind: "confirm"; userCode: string }
  | { kind: "reconnect"; message?: string }
  | { kind: "complete"; userCode: string }
  | { kind: "failed"; message: string; userCode?: string };

export const DEFAULT_TIMEOUT_MS = 60_000;
export const CAPABILITIES_TIMEOUT_MS = 5_000;
export const RECONNECT_DELAY_MS = 500;
export const RECONNECT_TIMEOUT_MS = 10_000;
export const STATUS_RETRY_MS = 1_000;
export const AUTHORIZATION_RETRY_DELAY_MS = 3_000;
export const AUTHORIZATION_START_RETRIES = 3;
export const AUTHORIZATION_POLL_FAILED = "device authorization poll failed";
export const RETRYABLE_AUTHORIZATION_START_ERRORS: readonly string[] = [
  "device authorization start failed",
  "expired_token",
  "authorization_queue_full_or_unavailable",
];

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class DeviceReportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeviceReportedError";
  }
}

export async function waitForMessage<K extends DeviceMessage["type"]>(
  channel: SerialMessageChannel,
  type: K,
  timeoutMs: number,
  ignoredErrors: readonly string[] = [],
): Promise<Extract<DeviceMessage, { type: K }>> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new ProvisioningTimeoutError();
    const message = await channel.next(remaining);
    if (message.type === "error") {
      if (ignoredErrors.includes(message.error)) continue;
      throw new DeviceReportedError(message.error);
    }
    if (message.type === type) {
      return message as Extract<DeviceMessage, { type: K }>;
    }
  }
}
