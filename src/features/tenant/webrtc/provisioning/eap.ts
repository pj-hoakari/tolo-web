import {
  type Capabilities,
  CREDENTIAL_CHUNK_BYTES,
  CREDENTIAL_PAC_MAX_BYTES,
  CREDENTIAL_PAC_MIN_BYTES,
  CREDENTIAL_PEM_MAX_BYTES,
  type CredentialKind,
  EAP_METHODS,
  type EapMethod,
  type EapProfile,
  ENTERPRISE_LINKS,
  type EnterpriseLink,
  SERVER_TRUSTS,
  type ServerTrust,
} from "./protocol";

export type CredentialLimits = {
  pemMax: number;
  pacMin: number;
  pacMax: number;
  chunkMax: number;
};

export const DEFAULT_CREDENTIAL_LIMITS: CredentialLimits = {
  pemMax: CREDENTIAL_PEM_MAX_BYTES,
  pacMin: CREDENTIAL_PAC_MIN_BYTES,
  pacMax: CREDENTIAL_PAC_MAX_BYTES,
  chunkMax: CREDENTIAL_CHUNK_BYTES,
};

export type CredentialFile = {
  kind: CredentialKind;
  name: string;
  bytes: Uint8Array;
};

export type CredentialFileError =
  | "readFailed"
  | "notPem"
  | "noCertificate"
  | "notPrivateKey"
  | "tooLarge"
  | "pacTooSmall"
  | "pacTooLarge";

export type CredentialFileResult =
  | { ok: true; file: CredentialFile }
  | { ok: false; error: CredentialFileError };

export type EapMethodDescriptionKey =
  | "eapMethodDescriptions.tls"
  | "eapMethodDescriptions.peap"
  | "eapMethodDescriptions.ttls"
  | "eapMethodDescriptions.fast";

export function credentialLimits(
  capabilities: Capabilities | null,
): CredentialLimits {
  if (!capabilities) return DEFAULT_CREDENTIAL_LIMITS;
  return {
    pemMax: capabilities.credentialPemMax,
    pacMin: capabilities.credentialPacMin,
    pacMax: capabilities.credentialPacMax,
    chunkMax: capabilities.credentialChunkMax,
  };
}

export function createDefaultEapProfile(): EapProfile {
  return {
    method: "peap",
    identity: "",
    username: "",
    password: "",
    keyPassword: "",
    enterpriseLink: "wpa2",
    serverTrust: "bundle",
    serverDomain: "",
    checkCertTime: false,
  };
}

export function usesUsernameAndPassword(method: EapMethod): boolean {
  return method !== "tls";
}

export function usesClientCertificate(method: EapMethod): boolean {
  return method === "tls";
}

export function usesPac(method: EapMethod): boolean {
  return method === "fast";
}

export function usesServerValidation(method: EapMethod): boolean {
  return method !== "fast";
}

export function usesServerDomain(profile: EapProfile): boolean {
  return usesServerValidation(profile.method) && profile.serverTrust !== "none";
}

export function needsCaCertificate(profile: EapProfile): boolean {
  return usesServerValidation(profile.method) && profile.serverTrust === "ca";
}

export function requiredCredentialKinds(profile: EapProfile): CredentialKind[] {
  const kinds: CredentialKind[] = [];
  if (needsCaCertificate(profile)) kinds.push("ca");
  if (usesClientCertificate(profile.method)) kinds.push("client", "key");
  if (usesPac(profile.method)) kinds.push("pac");
  return kinds;
}

export function eapMethodDescriptionKey(
  method: EapMethod,
): EapMethodDescriptionKey {
  switch (method) {
    case "tls":
      return "eapMethodDescriptions.tls";
    case "fast":
      return "eapMethodDescriptions.fast";
    case "peap":
      return "eapMethodDescriptions.peap";
    default:
      return "eapMethodDescriptions.ttls";
  }
}

export function isEapProfileComplete(
  ssid: string,
  profile: EapProfile,
): boolean {
  if (!ssid.trim()) return false;
  if (profile.method === "tls") return profile.identity.trim() !== "";
  return profile.username.trim() !== "" && profile.password !== "";
}

export function methodSupportsLink(
  method: EapMethod,
  link: EnterpriseLink,
): boolean {
  if (method === "fast") return link === "wpa" || link === "wpa2";
  if (method !== "tls" && link === "suiteb") return false;
  return true;
}

export function linkSupportsTrust(
  link: EnterpriseLink,
  trust: ServerTrust,
): boolean {
  if (link === "wpa3" || link === "suiteb") return trust !== "none";
  return true;
}

export function availableEapMethods(
  capabilities: Capabilities | null,
): readonly EapMethod[] {
  return capabilities?.eapMethods ?? EAP_METHODS;
}

export function availableEnterpriseLinks(
  method: EapMethod,
  trust: ServerTrust,
  capabilities: Capabilities | null,
): readonly EnterpriseLink[] {
  const base = capabilities?.links ?? ENTERPRISE_LINKS;
  const links = base.filter(
    (link) =>
      methodSupportsLink(method, link) && linkSupportsTrust(link, trust),
  );
  return links.length > 0 ? links : ["wpa2"];
}

export function availableServerTrusts(
  method: EapMethod,
  link: EnterpriseLink,
  capabilities: Capabilities | null,
): readonly ServerTrust[] {
  if (method === "fast") return ["ca"];
  const base = capabilities?.trusts ?? SERVER_TRUSTS;
  const trusts = base.filter(
    (trust) =>
      linkSupportsTrust(link, trust) &&
      (trust !== "bundle" || capabilities?.serverName !== false),
  );
  return trusts.length > 0 ? trusts : ["ca"];
}

export function serverNameSupported(
  capabilities: Capabilities | null,
): boolean {
  return capabilities?.serverName ?? true;
}

function firstOr<T>(values: readonly T[], fallback: T): T {
  return values[0] ?? fallback;
}

/**
 * Keeps the form in a combination the device can accept. It does not change
 * the selected EAP method: an unsupported method is reported by the device so
 * the user can see which method was requested.
 */
export function normalizeEapProfile(
  profile: EapProfile,
  capabilities: Capabilities | null,
): EapProfile {
  let next = profile;

  if (next.method === "fast") {
    next = {
      ...next,
      enterpriseLink: "wpa2",
      serverTrust: "ca",
      serverDomain: "",
      checkCertTime: false,
    };
  } else {
    if (next.method !== "tls" && next.enterpriseLink === "suiteb") {
      next = { ...next, enterpriseLink: "wpa2" };
    }
    if (!linkSupportsTrust(next.enterpriseLink, next.serverTrust)) {
      const trusts = availableServerTrusts(
        next.method,
        next.enterpriseLink,
        capabilities,
      );
      next = {
        ...next,
        serverTrust: firstOr(
          trusts.filter((trust) => trust !== "none"),
          "ca",
        ),
      };
    }
  }

  if (capabilities) {
    const links = availableEnterpriseLinks(
      next.method,
      next.serverTrust,
      capabilities,
    );
    if (!links.includes(next.enterpriseLink)) {
      next = {
        ...next,
        enterpriseLink: firstOr(links, "wpa2"),
      };
    }
    const trusts = availableServerTrusts(
      next.method,
      next.enterpriseLink,
      capabilities,
    );
    if (!trusts.includes(next.serverTrust)) {
      next = {
        ...next,
        serverTrust: firstOr(trusts, "ca"),
      };
    }
    if (!capabilities.serverName && next.serverDomain) {
      next = { ...next, serverDomain: "" };
    }
  }

  if (!usesServerValidation(next.method) && next.serverDomain) {
    next = { ...next, serverDomain: "", checkCertTime: false };
  }
  if (next.serverTrust === "none" && next.checkCertTime) {
    next = { ...next, checkCertTime: false };
  }
  return next;
}

function decodeText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

export function credentialSizeError(
  kind: CredentialKind,
  size: number,
  limits: CredentialLimits = DEFAULT_CREDENTIAL_LIMITS,
): CredentialFileError | null {
  if (kind === "pac") {
    if (size < limits.pacMin) return "pacTooSmall";
    if (size > limits.pacMax) return "pacTooLarge";
    return null;
  }
  return size > limits.pemMax ? "tooLarge" : null;
}

export function normalizeCredentialBytes(
  kind: CredentialKind,
  name: string,
  bytes: Uint8Array,
  limits: CredentialLimits = DEFAULT_CREDENTIAL_LIMITS,
): CredentialFileResult {
  if (kind === "pac") {
    const error = credentialSizeError(kind, bytes.length, limits);
    if (error) return { ok: false, error };
    return { ok: true, file: { kind, name, bytes } };
  }

  const text = decodeText(bytes);
  if (text.includes("\0")) {
    return { ok: false, error: kind === "key" ? "notPrivateKey" : "notPem" };
  }
  if (kind === "key") {
    const normalized = `${text.replace(/\r\n/g, "\n").trim()}\n`;
    if (
      !/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/.test(
        normalized,
      )
    ) {
      return { ok: false, error: "notPrivateKey" };
    }
    const encoded = new TextEncoder().encode(normalized);
    const error = credentialSizeError(kind, encoded.length, limits);
    if (error) return { ok: false, error };
    return { ok: true, file: { kind, name, bytes: encoded } };
  }

  const certificates = text.match(
    /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g,
  );
  if (!certificates || certificates.length === 0) {
    return { ok: false, error: "noCertificate" };
  }
  const normalized = new TextEncoder().encode(`${certificates.join("\n")}\n`);
  const error = credentialSizeError(kind, normalized.length, limits);
  if (error) return { ok: false, error };
  return { ok: true, file: { kind, name, bytes: normalized } };
}

export async function readCredentialFile(
  kind: CredentialKind,
  file: File,
  limits: CredentialLimits = DEFAULT_CREDENTIAL_LIMITS,
): Promise<CredentialFileResult> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return normalizeCredentialBytes(kind, file.name, bytes, limits);
  } catch {
    return { ok: false, error: "readFailed" };
  }
}

export function encodeBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + chunkSize),
    );
  }
  return btoa(binary);
}

export function credentialChunks(
  bytes: Uint8Array,
  chunkMax: number = CREDENTIAL_CHUNK_BYTES,
): string[] {
  const size = Math.max(1, Math.floor(chunkMax));
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += size) {
    chunks.push(encodeBase64(bytes.subarray(offset, offset + size)));
  }
  return chunks;
}
