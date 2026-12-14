import { describe, expect, it } from "vitest";
import { createDefaultEapProfile } from "./eap";
import type { EapProfile } from "./protocol";
import {
  canAdvanceStep,
  canStartProvisioning,
  clampStep,
  isLastStep,
  nextStep,
  previousStep,
  type WizardFormValues,
  wizardSteps,
} from "./wizard";

function eap(patch: Partial<EapProfile> = {}): EapProfile {
  return { ...createDefaultEapProfile(), ...patch };
}

function values(patch: Partial<WizardFormValues> = {}): WizardFormValues {
  return {
    securityMode: "eap",
    wifiSsid: "CorpWiFi",
    wifiPassword: "",
    eap: eap({ username: "user", password: "secret" }),
    ...patch,
  };
}

describe("wizardSteps", () => {
  it("uses a single network step for a personal password", () => {
    const steps = wizardSteps("personal", eap());
    expect(steps).toEqual(["network"]);
    expect(isLastStep(steps, "network")).toBe(true);
  });

  it("skips credentials when the system CA bundle is used", () => {
    expect(wizardSteps("eap", eap({ serverTrust: "bundle" }))).toEqual([
      "network",
      "auth",
      "server",
      "review",
    ]);
  });

  it("adds credentials for a custom CA, TLS and FAST", () => {
    expect(wizardSteps("eap", eap({ serverTrust: "ca" }))).toEqual([
      "network",
      "auth",
      "server",
      "credentials",
      "review",
    ]);
    expect(wizardSteps("eap", eap({ method: "tls" }))).toEqual([
      "network",
      "auth",
      "server",
      "credentials",
      "review",
    ]);
    expect(wizardSteps("eap", eap({ method: "fast" }))).toEqual([
      "network",
      "auth",
      "credentials",
      "review",
    ]);
  });
});

describe("step navigation", () => {
  const steps = ["network", "auth", "server", "review"] as const;

  it("moves forward and backward", () => {
    expect(nextStep(steps, "network")).toBe("auth");
    expect(nextStep(steps, "review")).toBe("review");
    expect(previousStep(steps, "server")).toBe("auth");
    expect(previousStep(steps, "network")).toBe("network");
  });

  it("clamps a step removed by a method or trust change", () => {
    expect(
      clampStep(["network", "auth", "server", "review"], "credentials"),
    ).toBe("server");
    expect(
      clampStep(["network", "auth", "credentials", "review"], "server"),
    ).toBe("auth");
    expect(clampStep(["network"], "server")).toBe("network");
  });
});

describe("step validation", () => {
  it("requires the network fields for the selected mode", () => {
    expect(
      canAdvanceStep("network", values({ securityMode: "personal" })),
    ).toBe(false);
    expect(
      canAdvanceStep(
        "network",
        values({ securityMode: "personal", wifiPassword: "secret" }),
      ),
    ).toBe(true);
    expect(canAdvanceStep("network", values())).toBe(true);
    expect(canAdvanceStep("network", values({ wifiSsid: "" }))).toBe(false);
  });

  it("requires the method-specific authentication fields", () => {
    expect(canAdvanceStep("auth", values())).toBe(true);
    expect(canAdvanceStep("auth", values({ eap: eap({ username: "" }) }))).toBe(
      false,
    );
    expect(
      canAdvanceStep("auth", values({ eap: eap({ method: "tls" }) })),
    ).toBe(false);
    expect(
      canAdvanceStep(
        "auth",
        values({ eap: eap({ method: "tls", identity: "client" }) }),
      ),
    ).toBe(true);
  });

  it("starts only when the whole form is complete", () => {
    expect(canStartProvisioning(values())).toBe(true);
    expect(canStartProvisioning(values({ wifiSsid: "" }))).toBe(false);
    expect(
      canStartProvisioning(
        values({
          securityMode: "personal",
          wifiSsid: "Corp",
          wifiPassword: "",
        }),
      ),
    ).toBe(false);
    expect(canAdvanceStep("review", values())).toBe(true);
  });
});
