export const PROVISIONING_PROTOCOL_VERSION = 1;
export const EAP_PROVISIONING_PROTOCOL_VERSION = 2;
export const PROVISIONING_BAUD_RATE = 115_200;

export const EAP_METHODS = [
  "tls",
  "peap",
  "ttls-eap",
  "ttls-mschapv2",
  "ttls-mschap",
  "ttls-pap",
  "ttls-chap",
  "fast",
] as const;
export type EapMethod = (typeof EAP_METHODS)[number];

export const ENTERPRISE_LINKS = ["wpa", "wpa2", "wpa3", "suiteb"] as const;
export type EnterpriseLink = (typeof ENTERPRISE_LINKS)[number];

export const SERVER_TRUSTS = ["ca", "bundle", "none"] as const;
export type ServerTrust = (typeof SERVER_TRUSTS)[number];

export const CREDENTIAL_KINDS = ["ca", "client", "key", "pac"] as const;
export type CredentialKind = (typeof CREDENTIAL_KINDS)[number];

/** PEM payload without the terminating NUL the device appends. */
export const CREDENTIAL_PEM_MAX_BYTES = 4095;
export const CREDENTIAL_PAC_MIN_BYTES = 512;
export const CREDENTIAL_PAC_MAX_BYTES = 4096;
/** Decoded bytes per Web Serial line; the encoded line stays below 1 KiB. */
export const CREDENTIAL_CHUNK_BYTES = 512;

export type CameraConfigInput = {
  wifiSsid: string;
  wifiPassword: string;
  signalingUrl: string;
  idpUrl: string;
  firebaseProjectId: string;
  firebaseApiKey: string;
  firestoreEmulatorHost: string | null;
  firebaseAuthEmulatorHost: string | null;
  edgeDeviceId: string;
};

export type ConfigCommand = {
  type: "config";
  version: typeof PROVISIONING_PROTOCOL_VERSION;
  wifi_ssid: string;
  wifi_password: string;
  signaling_url: string;
  idp_url: string;
  firebase_project_id: string;
  firebase_api_key: string;
  firestore_emulator_host: string;
  firebase_auth_emulator_host: string;
  edge_device_id: string;
};

export type EapProfile = {
  method: EapMethod;
  identity: string;
  username: string;
  password: string;
  keyPassword: string;
  enterpriseLink: EnterpriseLink;
  serverTrust: ServerTrust;
  serverDomain: string;
  checkCertTime: boolean;
};

export type EapConfigInput = Omit<CameraConfigInput, "wifiPassword"> & {
  eap: EapProfile;
};

export type EapConfigCommand = {
  type: "config";
  version: typeof EAP_PROVISIONING_PROTOCOL_VERSION;
  wifi_ssid: string;
  wifi_password: "";
  eap_method: EapMethod;
  identity: string;
  username: string;
  eap_password: string;
  key_password: string;
  enterprise_link: EnterpriseLink;
  server_trust: ServerTrust;
  server_domain: string;
  check_cert_time: boolean;
  signaling_url: string;
  idp_url: string;
  firebase_project_id: string;
  firebase_api_key: string;
  firestore_emulator_host: string;
  firebase_auth_emulator_host: string;
  edge_device_id: string;
};

export type Capabilities = {
  eapMethods: EapMethod[];
  links: EnterpriseLink[];
  trusts: ServerTrust[];
  serverName: boolean;
  credentialPemMax: number;
  credentialPacMin: number;
  credentialPacMax: number;
  credentialChunkMax: number;
};

export type ConfigResultMessage = {
  type: "config_result";
  ok: boolean;
  error?: string;
};

export type CapabilitiesMessage = Capabilities & {
  type: "capabilities";
};

export type CredentialResultMessage = {
  type: "credential_result";
  ok: boolean;
  error?: string;
};

export type RebootMessage = {
  type: "reboot";
  ok: boolean;
};

export type DeviceAuthorizationMessage = {
  type: "device_authorization";
  user_code: string;
  verification_uri: string;
  expires_in: number;
};

export type AuthorizationResultMessage = {
  type: "authorization_result";
  ok: boolean;
};

export type ErrorMessage = {
  type: "error";
  error: string;
};

export type StatusMessage = {
  type: "status";
  configured: boolean;
  edge_device_id?: string;
  authorization?: "approved" | "pending" | "required";
};

export type DeviceMessage =
  | ConfigResultMessage
  | CapabilitiesMessage
  | CredentialResultMessage
  | RebootMessage
  | DeviceAuthorizationMessage
  | AuthorizationResultMessage
  | ErrorMessage
  | StatusMessage;

export function encodeConfigCommand(input: CameraConfigInput): string {
  const command: ConfigCommand = {
    type: "config",
    version: PROVISIONING_PROTOCOL_VERSION,
    wifi_ssid: input.wifiSsid,
    wifi_password: input.wifiPassword,
    signaling_url: input.signalingUrl,
    idp_url: input.idpUrl,
    firebase_project_id: input.firebaseProjectId,
    firebase_api_key: input.firebaseApiKey,
    firestore_emulator_host: input.firestoreEmulatorHost ?? "",
    firebase_auth_emulator_host: input.firebaseAuthEmulatorHost ?? "",
    edge_device_id: input.edgeDeviceId,
  };
  return JSON.stringify(command);
}

export function encodeEapConfigCommand(input: EapConfigInput): string {
  const command: EapConfigCommand = {
    type: "config",
    version: EAP_PROVISIONING_PROTOCOL_VERSION,
    wifi_ssid: input.wifiSsid,
    wifi_password: "",
    eap_method: input.eap.method,
    identity: input.eap.identity,
    username: input.eap.username,
    eap_password: input.eap.password,
    key_password: input.eap.keyPassword,
    enterprise_link: input.eap.enterpriseLink,
    server_trust: input.eap.serverTrust,
    server_domain: input.eap.serverDomain,
    check_cert_time: input.eap.checkCertTime,
    signaling_url: input.signalingUrl,
    idp_url: input.idpUrl,
    firebase_project_id: input.firebaseProjectId,
    firebase_api_key: input.firebaseApiKey,
    firestore_emulator_host: input.firestoreEmulatorHost ?? "",
    firebase_auth_emulator_host: input.firebaseAuthEmulatorHost ?? "",
    edge_device_id: input.edgeDeviceId,
  };
  return JSON.stringify(command);
}

export function encodeDeviceMessage(message: {
  type: "status" | "device_authorization" | "reboot";
}): string {
  return JSON.stringify(message);
}

export function encodeCapabilitiesCommand(): string {
  return JSON.stringify({ type: "capabilities" });
}

export function encodeCredentialBegin(
  kind: CredentialKind,
  size: number,
  keyPassword?: string,
): string {
  return JSON.stringify({
    type: "credential_begin",
    kind,
    size,
    ...(kind === "key" ? { key_password: keyPassword ?? "" } : {}),
  });
}

export function encodeCredentialChunk(data: string): string {
  return JSON.stringify({ type: "credential_chunk", data });
}

export function encodeCredentialEnd(): string {
  return JSON.stringify({ type: "credential_end" });
}

export function encodeRebootCommand(): string {
  return JSON.stringify({ type: "reboot" });
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

function isEapMethod(value: unknown): value is EapMethod {
  return (
    typeof value === "string" &&
    (EAP_METHODS as readonly string[]).includes(value)
  );
}

function isEnterpriseLink(value: unknown): value is EnterpriseLink {
  return (
    typeof value === "string" &&
    (ENTERPRISE_LINKS as readonly string[]).includes(value)
  );
}

function isServerTrust(value: unknown): value is ServerTrust {
  return (
    typeof value === "string" &&
    (SERVER_TRUSTS as readonly string[]).includes(value)
  );
}

function filterArray<T>(
  value: unknown,
  guard: (item: unknown) => item is T,
): T[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter(guard);
}

function numberOrDefault(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

export function parseDeviceMessage(line: string): DeviceMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(value) || typeof value.type !== "string") return null;

  switch (value.type) {
    case "config_result":
      if (typeof value.ok !== "boolean") return null;
      return {
        type: "config_result",
        ok: value.ok,
        ...(typeof value.error === "string" ? { error: value.error } : {}),
      };
    case "capabilities": {
      const eapMethods = filterArray(value.eap_methods, isEapMethod);
      const links = filterArray(value.links, isEnterpriseLink);
      const trusts = filterArray(value.trusts, isServerTrust);
      if (!eapMethods || !links || !trusts) return null;
      return {
        type: "capabilities",
        eapMethods,
        links,
        trusts,
        serverName: value.server_name === true,
        credentialPemMax: numberOrDefault(
          value.credential_pem_max,
          CREDENTIAL_PEM_MAX_BYTES,
        ),
        credentialPacMin: numberOrDefault(
          value.credential_pac_min,
          CREDENTIAL_PAC_MIN_BYTES,
        ),
        credentialPacMax: numberOrDefault(
          value.credential_pac_max,
          CREDENTIAL_PAC_MAX_BYTES,
        ),
        credentialChunkMax: numberOrDefault(
          value.credential_chunk_max,
          CREDENTIAL_CHUNK_BYTES,
        ),
      };
    }
    case "credential_result":
      if (typeof value.ok !== "boolean") return null;
      return {
        type: "credential_result",
        ok: value.ok,
        ...(typeof value.error === "string" ? { error: value.error } : {}),
      };
    case "reboot":
      if (typeof value.ok !== "boolean") return null;
      return { type: "reboot", ok: value.ok };
    case "device_authorization":
      if (typeof value.user_code !== "string") return null;
      return {
        type: "device_authorization",
        user_code: value.user_code,
        verification_uri:
          typeof value.verification_uri === "string"
            ? value.verification_uri
            : "",
        expires_in: typeof value.expires_in === "number" ? value.expires_in : 0,
      };
    case "authorization_result":
      if (typeof value.ok !== "boolean") return null;
      return { type: "authorization_result", ok: value.ok };
    case "error":
      if (typeof value.error !== "string") return null;
      return { type: "error", error: value.error };
    case "status":
      if (typeof value.configured !== "boolean") return null;
      return {
        type: "status",
        configured: value.configured,
        ...(typeof value.edge_device_id === "string"
          ? { edge_device_id: value.edge_device_id }
          : {}),
        ...(value.authorization === "approved" ||
        value.authorization === "pending" ||
        value.authorization === "required"
          ? { authorization: value.authorization }
          : {}),
      };
    default:
      return null;
  }
}
