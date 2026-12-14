// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Capabilities } from "./protocol";
import { useProvisioningForm } from "./useProvisioningForm";

const baseCapabilities: Capabilities = {
  eapMethods: ["tls", "peap", "ttls-eap", "fast"],
  links: ["wpa", "wpa2", "wpa3", "suiteb"],
  trusts: ["ca", "bundle", "none"],
  serverName: true,
  credentialPemMax: 4095,
  credentialPacMin: 512,
  credentialPacMax: 4096,
  credentialChunkMax: 512,
};

describe("useProvisioningForm", () => {
  it("starts in the personal mode on a single network step", () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    expect(result.current.securityMode).toBe("personal");
    expect(result.current.step).toBe("network");
    expect(result.current.steps).toEqual(["network"]);
    expect(result.current.isLast).toBe(true);
    expect(result.current.canStart).toBe(false);
    expect(result.current.request).toEqual({
      security: "personal",
      wifiSsid: "",
      wifiPassword: "",
    });
  });

  it("enables start when the personal fields are filled", () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    act(() => {
      result.current.setWifiSsid("CorpWiFi");
      result.current.setWifiPassword("secret");
    });
    expect(result.current.canStart).toBe(true);
    expect(result.current.request).toEqual({
      security: "personal",
      wifiSsid: "CorpWiFi",
      wifiPassword: "secret",
    });
  });

  it("clears the personal password and shows the EAP steps when switching modes", () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    act(() => {
      result.current.setWifiPassword("secret");
      result.current.changeSecurityMode("eap");
    });
    expect(result.current.securityMode).toBe("eap");
    expect(result.current.wifiPassword).toBe("");
    expect(result.current.steps).toEqual([
      "network",
      "auth",
      "server",
      "review",
    ]);
  });

  it("walks the EAP steps and validates each step", () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    act(() => result.current.changeSecurityMode("eap"));
    act(() => result.current.setWifiSsid("CorpWiFi"));
    act(() => result.current.goNext());
    expect(result.current.step).toBe("auth");
    expect(result.current.canAdvance).toBe(false);

    act(() =>
      result.current.updateEap({
        username: "user@example.com",
        password: "eap-secret",
      }),
    );
    expect(result.current.canAdvance).toBe(true);
    act(() => result.current.goNext());
    expect(result.current.step).toBe("server");
    act(() => result.current.goNext());
    expect(result.current.step).toBe("review");
    expect(result.current.isLast).toBe(true);
    expect(result.current.canStart).toBe(true);
  });

  it("switches to TLS, requires an identity and adds certificate fields", () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    act(() => {
      result.current.setWifiSsid("CorpWiFi");
      result.current.changeSecurityMode("eap");
      result.current.changeEapMethod("tls");
    });
    expect(result.current.eap.username).toBe("");
    expect(result.current.eap.password).toBe("");
    expect(result.current.requiredKinds).toEqual(["client", "key"]);
    expect(result.current.steps).toContain("credentials");
    expect(result.current.canStart).toBe(false);
    act(() => result.current.updateEap({ identity: "client@example.com" }));
    expect(result.current.canStart).toBe(true);
  });

  it("adds the CA field for a custom CA and normalises FAST", () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    act(() => result.current.changeSecurityMode("eap"));
    act(() => result.current.updateEap({ serverTrust: "ca" }));
    expect(result.current.requiredKinds).toContain("ca");
    expect(result.current.steps).toContain("credentials");

    act(() => result.current.changeEapMethod("fast"));
    expect(result.current.eap.enterpriseLink).toBe("wpa2");
    expect(result.current.eap.serverTrust).toBe("ca");
    expect(result.current.requiredKinds).toEqual(["pac"]);
    expect(result.current.steps).toEqual([
      "network",
      "auth",
      "credentials",
      "review",
    ]);
  });

  it("normalises links and trusts when device capabilities arrive", () => {
    const { result, rerender } = renderHook(
      ({ capabilities }: { capabilities: Capabilities | null }) =>
        useProvisioningForm(capabilities),
      { initialProps: { capabilities: null as Capabilities | null } },
    );
    act(() => result.current.changeSecurityMode("eap"));
    act(() =>
      result.current.updateEap({
        enterpriseLink: "wpa3",
        serverTrust: "bundle",
        serverDomain: "radius.example.com",
      }),
    );

    rerender({
      capabilities: {
        ...baseCapabilities,
        links: ["wpa2"],
        trusts: ["ca"],
        serverName: false,
      },
    });

    expect(result.current.eap.enterpriseLink).toBe("wpa2");
    expect(result.current.eap.serverTrust).toBe("ca");
    expect(result.current.eap.serverDomain).toBe("");
  });

  it("reads, stores and clears a credential file", async () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    act(() => result.current.changeSecurityMode("eap"));
    act(() => result.current.updateEap({ serverTrust: "ca" }));

    const ca = new File(
      ["-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n"],
      "ca.pem",
      { type: "application/x-pem-file" },
    );
    await act(async () => {
      await result.current.selectCredential("ca", ca);
    });
    expect(result.current.credentialFiles.ca?.name).toBe("ca.pem");
    expect(result.current.credentialErrors.ca).toBeUndefined();

    act(() => result.current.clearCredential("ca"));
    expect(result.current.credentialFiles.ca).toBeUndefined();
  });

  it("records an invalid certificate error", async () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    act(() => result.current.changeSecurityMode("eap"));
    act(() => result.current.updateEap({ serverTrust: "ca" }));

    const invalid = new File(["not a pem"], "ca.pem", {
      type: "application/x-pem-file",
    });
    await act(async () => {
      await result.current.selectCredential("ca", invalid);
    });
    expect(result.current.credentialFiles.ca).toBeUndefined();
    expect(result.current.credentialErrors.ca).toBe("noCertificate");
  });

  it("resets all form state", () => {
    const { result } = renderHook(() => useProvisioningForm(null));
    act(() => {
      result.current.setWifiSsid("CorpWiFi");
      result.current.setWifiPassword("secret");
      result.current.changeSecurityMode("eap");
      result.current.updateEap({ username: "user", password: "secret" });
      result.current.reset();
    });
    expect(result.current.securityMode).toBe("personal");
    expect(result.current.wifiSsid).toBe("");
    expect(result.current.wifiPassword).toBe("");
    expect(result.current.eap.username).toBe("");
    expect(result.current.eap.password).toBe("");
    expect(result.current.step).toBe("network");
    expect(result.current.credentialFiles).toEqual({});
    expect(result.current.credentialErrors).toEqual({});
  });
});
