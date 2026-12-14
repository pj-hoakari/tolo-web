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
      verificationUri?: string;
    }
  | { kind: "manual" }
  | { kind: "confirm"; userCode: string; verificationUri: string }
  | { kind: "reconnect"; message?: string }
  | { kind: "complete"; userCode: string }
  | { kind: "failed"; message: string; userCode?: string };

export const DEFAULT_TIMEOUT_MS = 60_000;
export const CAPABILITIES_TIMEOUT_MS = 5_000;
export const RECONNECT_DELAY_MS = 500;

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
): Promise<Extract<DeviceMessage, { type: K }>> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new ProvisioningTimeoutError();
    const message = await channel.next(remaining);
    if (message.type === "error") throw new DeviceReportedError(message.error);
    if (message.type === type) {
      return message as Extract<DeviceMessage, { type: K }>;
    }
  }
}
