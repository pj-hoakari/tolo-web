import {
  isEapProfileComplete,
  requiredCredentialKinds,
  usesServerValidation,
} from "./eap";
import type { EapProfile } from "./protocol";
import type { SecurityMode } from "./types";

export type ProvisioningInputStepId =
  | "network"
  | "auth"
  | "server"
  | "credentials"
  | "review";

export const INPUT_STEP_ORDER: readonly ProvisioningInputStepId[] = [
  "network",
  "auth",
  "server",
  "credentials",
  "review",
];

export type WizardFormValues = {
  securityMode: SecurityMode;
  wifiSsid: string;
  wifiPassword: string;
  eap: EapProfile;
};

export function wizardSteps(
  securityMode: SecurityMode,
  eap: EapProfile,
): ProvisioningInputStepId[] {
  if (securityMode === "personal") return ["network"];

  const steps: ProvisioningInputStepId[] = ["network", "auth"];
  if (usesServerValidation(eap.method)) steps.push("server");
  if (requiredCredentialKinds(eap).length > 0) steps.push("credentials");
  steps.push("review");
  return steps;
}

export function nextStep(
  steps: readonly ProvisioningInputStepId[],
  current: ProvisioningInputStepId,
): ProvisioningInputStepId {
  const index = steps.indexOf(current);
  return index >= 0 ? (steps[index + 1] ?? current) : (steps[0] ?? "network");
}

export function previousStep(
  steps: readonly ProvisioningInputStepId[],
  current: ProvisioningInputStepId,
): ProvisioningInputStepId {
  const index = steps.indexOf(current);
  return index > 0 ? steps[index - 1] : (steps[0] ?? "network");
}

/** Keeps the current step valid when a method or trust change removes it. */
export function clampStep(
  steps: readonly ProvisioningInputStepId[],
  current: ProvisioningInputStepId,
): ProvisioningInputStepId {
  if (steps.includes(current)) return current;
  const currentIndex = INPUT_STEP_ORDER.indexOf(current);
  for (let index = currentIndex - 1; index >= 0; index--) {
    const candidate = INPUT_STEP_ORDER[index];
    if (steps.includes(candidate)) return candidate;
  }
  return steps[0] ?? "network";
}

export function isLastStep(
  steps: readonly ProvisioningInputStepId[],
  current: ProvisioningInputStepId,
): boolean {
  return current === steps[steps.length - 1];
}

export function canStartProvisioning(values: WizardFormValues): boolean {
  if (values.securityMode === "personal") {
    return values.wifiSsid.trim() !== "" && values.wifiPassword !== "";
  }
  return isEapProfileComplete(values.wifiSsid, values.eap);
}

export function canAdvanceStep(
  step: ProvisioningInputStepId,
  values: WizardFormValues,
): boolean {
  switch (step) {
    case "network":
      if (!values.wifiSsid.trim()) return false;
      if (values.securityMode === "personal") return values.wifiPassword !== "";
      return true;
    case "auth":
      if (values.securityMode === "personal") return true;
      if (values.eap.method === "tls") return values.eap.identity.trim() !== "";
      return values.eap.username.trim() !== "" && values.eap.password !== "";
    case "server":
    case "credentials":
      return true;
    case "review":
      return canStartProvisioning(values);
  }
}
