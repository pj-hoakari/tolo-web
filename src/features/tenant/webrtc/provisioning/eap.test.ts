import { describe, expect, it } from "vitest";
import {
  availableEapMethods,
  availableEnterpriseLinks,
  availableServerTrusts,
  createDefaultEapProfile,
  credentialChunks,
  credentialLimits,
  credentialSizeError,
  DEFAULT_CREDENTIAL_LIMITS,
  eapMethodDescriptionKey,
  encodeBase64,
  isEapProfileComplete,
  linkSupportsTrust,
  methodSupportsLink,
  needsCaCertificate,
  normalizeCredentialBytes,
  normalizeEapProfile,
  serverNameSupported,
  usesClientCertificate,
  usesPac,
  usesServerDomain,
  usesUsernameAndPassword,
} from "./eap";
import type { Capabilities, EapProfile } from "./protocol";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytes(text: string): Uint8Array {
  return encoder.encode(text);
}

function privateKeyPem(body: string, eol = "\n"): string {
  return `-----BEGIN ${"PRIVATE"} KEY-----${eol}${body}${eol}-----END ${"PRIVATE"} KEY-----${eol}`;
}

function capabilities(patch: Partial<Capabilities> = {}): Capabilities {
  return {
    eapMethods: ["tls", "peap"],
    links: ["wpa", "wpa2", "wpa3", "suiteb"],
    trusts: ["ca", "bundle", "none"],
    serverName: true,
    credentialPemMax: 4095,
    credentialPacMin: 512,
    credentialPacMax: 4096,
    credentialChunkMax: 512,
    ...patch,
  };
}

function profile(patch: Partial<EapProfile> = {}): EapProfile {
  return {
    ...createDefaultEapProfile(),
    username: "user",
    password: "secret",
    ...patch,
  };
}

describe("EAP profile defaults and validation", () => {
  it("starts with PEAP and the system CA bundle", () => {
    expect(createDefaultEapProfile()).toEqual({
      method: "peap",
      identity: "",
      username: "",
      password: "",
      keyPassword: "",
      enterpriseLink: "wpa2",
      serverTrust: "bundle",
      serverDomain: "",
      checkCertTime: false,
    });
  });

  it("requires the SSID and the method-specific credentials", () => {
    expect(isEapProfileComplete("Corp", profile())).toBe(true);
    expect(isEapProfileComplete("", profile())).toBe(false);
    expect(isEapProfileComplete("Corp", profile({ username: "" }))).toBe(false);
    expect(isEapProfileComplete("Corp", profile({ password: "" }))).toBe(false);
    expect(
      isEapProfileComplete(
        "Corp",
        profile({ method: "tls", identity: "client@example.com" }),
      ),
    ).toBe(true);
    expect(
      isEapProfileComplete("Corp", profile({ method: "tls", identity: "" })),
    ).toBe(false);
  });

  it("describes the method families", () => {
    expect(eapMethodDescriptionKey("tls")).toBe("eapMethodDescriptions.tls");
    expect(eapMethodDescriptionKey("peap")).toBe("eapMethodDescriptions.peap");
    expect(eapMethodDescriptionKey("ttls-pap")).toBe(
      "eapMethodDescriptions.ttls",
    );
    expect(eapMethodDescriptionKey("fast")).toBe("eapMethodDescriptions.fast");
  });

  it("selects which fields and credentials apply", () => {
    expect(usesUsernameAndPassword("peap")).toBe(true);
    expect(usesUsernameAndPassword("tls")).toBe(false);
    expect(usesClientCertificate("tls")).toBe(true);
    expect(usesClientCertificate("peap")).toBe(false);
    expect(usesPac("fast")).toBe(true);
    expect(usesPac("peap")).toBe(false);
    expect(needsCaCertificate(profile({ serverTrust: "ca" }))).toBe(true);
    expect(needsCaCertificate(profile({ serverTrust: "bundle" }))).toBe(false);
    expect(usesServerDomain(profile({ serverTrust: "none" }))).toBe(false);
    expect(usesServerDomain(profile({ serverTrust: "ca" }))).toBe(true);
  });

  it("restricts links per method and validation mode", () => {
    expect(methodSupportsLink("fast", "wpa")).toBe(true);
    expect(methodSupportsLink("fast", "wpa3")).toBe(false);
    expect(methodSupportsLink("peap", "suiteb")).toBe(false);
    expect(methodSupportsLink("tls", "suiteb")).toBe(true);
    expect(linkSupportsTrust("wpa2", "none")).toBe(true);
    expect(linkSupportsTrust("wpa3", "none")).toBe(false);
    expect(linkSupportsTrust("suiteb", "none")).toBe(false);
  });
});

describe("EAP option filtering and normalisation", () => {
  it("normalises FAST to WPA2 with a PAC and no server validation fields", () => {
    const normalized = normalizeEapProfile(
      profile({
        method: "fast",
        enterpriseLink: "wpa3",
        serverTrust: "none",
        serverDomain: "radius.example.com",
        checkCertTime: true,
      }),
      null,
    );
    expect(normalized).toMatchObject({
      method: "fast",
      enterpriseLink: "wpa2",
      serverTrust: "ca",
      serverDomain: "",
      checkCertTime: false,
    });
  });

  it("drops Suite-B from non-TLS methods and no-verification from WPA3", () => {
    expect(
      normalizeEapProfile(
        profile({ method: "peap", enterpriseLink: "suiteb" }),
        null,
      ).enterpriseLink,
    ).toBe("wpa2");
    expect(
      normalizeEapProfile(
        profile({ enterpriseLink: "wpa3", serverTrust: "none" }),
        null,
      ).serverTrust,
    ).toBe("ca");
  });

  it("uses the device capabilities for links, trusts and server names", () => {
    const caps = capabilities({
      eapMethods: ["peap"],
      links: ["wpa2"],
      trusts: ["ca"],
      serverName: false,
    });
    const normalized = normalizeEapProfile(
      profile({
        enterpriseLink: "wpa3",
        serverTrust: "bundle",
        serverDomain: "radius.example.com",
      }),
      caps,
    );
    expect(normalized.enterpriseLink).toBe("wpa2");
    expect(normalized.serverTrust).toBe("ca");
    expect(normalized.serverDomain).toBe("");
  });

  it("lists only supported options", () => {
    expect(availableEapMethods(capabilities({ eapMethods: ["peap"] }))).toEqual(
      ["peap"],
    );
    expect(availableEnterpriseLinks("fast", "ca", capabilities())).toEqual([
      "wpa",
      "wpa2",
    ]);
    expect(availableEnterpriseLinks("peap", "ca", capabilities())).toEqual([
      "wpa",
      "wpa2",
      "wpa3",
    ]);
    expect(availableServerTrusts("peap", "wpa3", capabilities())).toEqual([
      "ca",
      "bundle",
    ]);
    expect(availableServerTrusts("fast", "wpa2", capabilities())).toEqual([
      "ca",
    ]);
    expect(availableServerTrusts("peap", "wpa2", null)).toEqual([
      "ca",
      "bundle",
      "none",
    ]);
    expect(serverNameSupported(capabilities({ serverName: false }))).toBe(
      false,
    );
    expect(serverNameSupported(null)).toBe(true);
  });

  it("uses device credential limits when available", () => {
    expect(credentialLimits(null)).toEqual(DEFAULT_CREDENTIAL_LIMITS);
    expect(
      credentialLimits(
        capabilities({
          credentialPemMax: 1000,
          credentialPacMin: 600,
          credentialPacMax: 2000,
          credentialChunkMax: 128,
        }),
      ),
    ).toEqual({
      pemMax: 1000,
      pacMin: 600,
      pacMax: 2000,
      chunkMax: 128,
    });
  });
});

describe("credential file normalisation", () => {
  it("extracts certificate blocks from PEM metadata", () => {
    const pem = [
      "Certificate:",
      "    Data: ...",
      "-----BEGIN CERTIFICATE-----",
      "AAAA",
      "-----END CERTIFICATE-----",
      "-----BEGIN CERTIFICATE-----",
      "BBBB",
      "-----END CERTIFICATE-----",
    ].join("\n");
    const result = normalizeCredentialBytes("ca", "ca.pem", bytes(pem));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(decoder.decode(result.file.bytes)).toBe(
      [
        "-----BEGIN CERTIFICATE-----",
        "AAAA",
        "-----END CERTIFICATE-----",
        "-----BEGIN CERTIFICATE-----",
        "BBBB",
        "-----END CERTIFICATE-----",
        "",
      ].join("\n"),
    );
  });

  it("rejects a certificate file without a certificate block", () => {
    expect(
      normalizeCredentialBytes("client", "client.pem", bytes("not a pem")),
    ).toEqual({ ok: false, error: "noCertificate" });
  });

  it("rejects binary data in a certificate", () => {
    const binary = new Uint8Array([0x2d, 0x2d, 0x00, 0x41]);
    expect(normalizeCredentialBytes("ca", "ca.pem", binary)).toEqual({
      ok: false,
      error: "notPem",
    });
  });

  it("normalises private keys and keeps the trailing newline", () => {
    const key = privateKeyPem("AAAA", "\r\n");
    const result = normalizeCredentialBytes("key", "client.key", bytes(key));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(decoder.decode(result.file.bytes)).toBe(privateKeyPem("AAAA"));
  });

  it("rejects a non-key PEM", () => {
    expect(
      normalizeCredentialBytes(
        "key",
        "client.key",
        bytes("-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n"),
      ),
    ).toEqual({ ok: false, error: "notPrivateKey" });
  });

  it("enforces PEM and PAC size limits", () => {
    const large = bytes(
      `-----BEGIN CERTIFICATE-----\n${"A".repeat(4096)}\n-----END CERTIFICATE-----\n`,
    );
    expect(normalizeCredentialBytes("ca", "ca.pem", large)).toEqual({
      ok: false,
      error: "tooLarge",
    });
    expect(
      normalizeCredentialBytes("pac", "client.pac", new Uint8Array(511)),
    ).toEqual({ ok: false, error: "pacTooSmall" });
    expect(
      normalizeCredentialBytes("pac", "client.pac", new Uint8Array(512)),
    ).toMatchObject({ ok: true });
    expect(
      normalizeCredentialBytes("pac", "client.pac", new Uint8Array(4097)),
    ).toEqual({ ok: false, error: "pacTooLarge" });
  });

  it("checks credential sizes against custom limits", () => {
    expect(credentialSizeError("key", 4096, DEFAULT_CREDENTIAL_LIMITS)).toBe(
      "tooLarge",
    );
    expect(
      credentialSizeError("key", 4095, DEFAULT_CREDENTIAL_LIMITS),
    ).toBeNull();
    expect(
      credentialSizeError("pac", 511, {
        ...DEFAULT_CREDENTIAL_LIMITS,
        pacMin: 600,
      }),
    ).toBe("pacTooSmall");
    expect(
      credentialSizeError("pac", 2001, {
        ...DEFAULT_CREDENTIAL_LIMITS,
        pacMax: 2000,
      }),
    ).toBe("pacTooLarge");
  });

  it("splits credentials into base64 chunks the device can decode", () => {
    const input = new Uint8Array(1200);
    for (let index = 0; index < input.length; index++)
      input[index] = index % 251;
    const chunks = credentialChunks(input, 512);
    expect(chunks).toHaveLength(3);
    const decoded = chunks.map((chunk) => Buffer.from(chunk, "base64"));
    expect(Buffer.concat(decoded)).toEqual(Buffer.from(input));
    expect(encodeBase64(new Uint8Array([0x41, 0x42, 0x43]))).toBe("QUJD");
  });
});
