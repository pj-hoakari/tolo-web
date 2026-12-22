import { observationSetupPath } from "@/features/tenant/observation/routes";

export const SETUP_STEPS = {
  single: ["equipment", "page", "open", "done"],
  esp: ["equipment", "page", "camera", "wifi", "connect", "open", "done"],
} as const;

export type SetupType = keyof typeof SETUP_STEPS;
export type SetupStep = (typeof SETUP_STEPS)[SetupType][number];

export type DeviceSetup = {
  type: SetupType;
  step: SetupStep;
  pageId: string | null;
  cameraId: string | null;
};

const EDGE_DEVICE_ID = /^[0-9a-f]{16}$/;

function edgeDeviceId(value: string | null): string | null {
  return value && EDGE_DEVICE_ID.test(value) ? value : null;
}

export function readDeviceSetup(params: URLSearchParams): DeviceSetup {
  const type = params.get("type") === "esp" ? "esp" : "single";
  const pageId = edgeDeviceId(params.get("page"));
  const cameraId = edgeDeviceId(params.get("camera"));
  const steps: readonly SetupStep[] = SETUP_STEPS[type];
  let index = Math.max(0, steps.indexOf(params.get("step") as SetupStep));
  if (
    steps[index] === "connect" &&
    params.get("cameraConnection") === "authorized"
  ) {
    index += 1;
  }
  if (!pageId) index = Math.min(index, steps.indexOf("page"));
  else if (type === "esp" && !cameraId) {
    index = Math.min(index, steps.indexOf("camera"));
  }
  return { type, step: steps[index], pageId, cameraId };
}

export function deviceSetupPath(eventId: string, setup: DeviceSetup): string {
  const query = new URLSearchParams({ type: setup.type, step: setup.step });
  if (setup.pageId) query.set("page", setup.pageId);
  if (setup.cameraId) query.set("camera", setup.cameraId);
  return `${observationSetupPath(eventId)}?${query}`;
}
