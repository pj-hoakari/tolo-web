import { describe, expect, it } from "vitest";
import {
  encodeCapabilitiesCommand,
  encodeConfigCommand,
  encodeCredentialBegin,
  encodeCredentialChunk,
  encodeCredentialEnd,
  encodeEapConfigCommand,
  encodeRebootCommand,
  parseDeviceMessage,
} from "./protocol";

describe("encodeConfigCommand", () => {
  it("encodes the config command as one JSON line with the contract fields", () => {
    const line = encodeConfigCommand({
      wifiSsid: "reception",
      wifiPassword: "secret",
      signalingUrl: "https://signaling.example",
      idpUrl: "https://idp.example",
      firebaseProjectId: "project-1",
      firebaseApiKey: "api-key-1",
      firestoreEmulatorHost: "firestore:8080",
      firebaseAuthEmulatorHost: null,
      edgeDeviceId: "0123456789abcdef",
    });

    expect(line).not.toContain("\n");
    expect(JSON.parse(line)).toEqual({
      type: "config",
      version: 1,
      wifi_ssid: "reception",
      wifi_password: "secret",
      signaling_url: "https://signaling.example",
      idp_url: "https://idp.example",
      firebase_project_id: "project-1",
      firebase_api_key: "api-key-1",
      firestore_emulator_host: "firestore:8080",
      firebase_auth_emulator_host: "",
      edge_device_id: "0123456789abcdef",
    });
  });
});

describe("parseDeviceMessage", () => {
  it("parses a successful config result", () => {
    expect(parseDeviceMessage('{"type":"config_result","ok":true}')).toEqual({
      type: "config_result",
      ok: true,
    });
  });

  it("parses a failed config result with its error", () => {
    expect(
      parseDeviceMessage(
        '{"type":"config_result","ok":false,"error":"invalid wifi"}',
      ),
    ).toEqual({
      type: "config_result",
      ok: false,
      error: "invalid wifi",
    });
  });

  it("parses a device authorization", () => {
    expect(
      parseDeviceMessage(
        '{"type":"device_authorization","user_code":"ABCD-EFGH","verification_uri":"https://idp.example/device","expires_in":600}',
      ),
    ).toEqual({
      type: "device_authorization",
      user_code: "ABCD-EFGH",
      verification_uri: "https://idp.example/device",
      expires_in: 600,
    });
  });

  it("parses an authorization result", () => {
    expect(
      parseDeviceMessage('{"type":"authorization_result","ok":true}'),
    ).toEqual({
      type: "authorization_result",
      ok: true,
    });
  });

  it("parses an error message", () => {
    expect(
      parseDeviceMessage('{"type":"error","error":"authorization required"}'),
    ).toEqual({
      type: "error",
      error: "authorization required",
    });
  });

  it("parses a status message", () => {
    expect(
      parseDeviceMessage(
        '{"type":"status","configured":true,"edge_device_id":"0123456789abcdef","authorization":"pending"}',
      ),
    ).toEqual({
      type: "status",
      configured: true,
      edge_device_id: "0123456789abcdef",
      authorization: "pending",
    });
  });

  it("ignores malformed lines and unknown message types", () => {
    expect(parseDeviceMessage("not json")).toBeNull();
    expect(parseDeviceMessage('{"type":"config_result"}')).toBeNull();
    expect(parseDeviceMessage('{"type":"unknown"}')).toBeNull();
    expect(parseDeviceMessage('{"no_type":true}')).toBeNull();
  });
});

describe("EAP provisioning commands", () => {
  it("encodes the v2 EAP config with an empty personal password", () => {
    const line = encodeEapConfigCommand({
      wifiSsid: "CorpWiFi",
      eap: {
        method: "peap",
        identity: "anonymous@example.com",
        username: "user@example.com",
        password: "eap-secret",
        keyPassword: "",
        enterpriseLink: "wpa2",
        serverTrust: "bundle",
        serverDomain: "radius.example.com",
        checkCertTime: false,
      },
      signalingUrl: "https://signaling.example",
      idpUrl: "https://idp.example",
      firebaseProjectId: "project-1",
      firebaseApiKey: "api-key-1",
      firestoreEmulatorHost: null,
      firebaseAuthEmulatorHost: null,
      edgeDeviceId: "0123456789abcdef",
    });

    expect(JSON.parse(line)).toEqual({
      type: "config",
      version: 2,
      wifi_ssid: "CorpWiFi",
      wifi_password: "",
      eap_method: "peap",
      identity: "anonymous@example.com",
      username: "user@example.com",
      eap_password: "eap-secret",
      key_password: "",
      enterprise_link: "wpa2",
      server_trust: "bundle",
      server_domain: "radius.example.com",
      check_cert_time: false,
      signaling_url: "https://signaling.example",
      idp_url: "https://idp.example",
      firebase_project_id: "project-1",
      firebase_api_key: "api-key-1",
      firestore_emulator_host: "",
      firebase_auth_emulator_host: "",
      edge_device_id: "0123456789abcdef",
    });
  });

  it("encodes capabilities, credential chunks and reboot commands", () => {
    expect(JSON.parse(encodeCapabilitiesCommand())).toEqual({
      type: "capabilities",
    });
    expect(JSON.parse(encodeCredentialBegin("ca", 1234))).toEqual({
      type: "credential_begin",
      kind: "ca",
      size: 1234,
    });
    expect(JSON.parse(encodeCredentialBegin("key", 100, "key-secret"))).toEqual(
      {
        type: "credential_begin",
        kind: "key",
        size: 100,
        key_password: "key-secret",
      },
    );
    expect(JSON.parse(encodeCredentialBegin("key", 100))).toEqual({
      type: "credential_begin",
      kind: "key",
      size: 100,
      key_password: "",
    });
    expect(JSON.parse(encodeCredentialChunk("AAAA"))).toEqual({
      type: "credential_chunk",
      data: "AAAA",
    });
    expect(JSON.parse(encodeCredentialEnd())).toEqual({
      type: "credential_end",
    });
    expect(JSON.parse(encodeRebootCommand())).toEqual({ type: "reboot" });
  });
});

describe("parseDeviceMessage for EAP provisioning", () => {
  it("parses capabilities and filters unknown values", () => {
    expect(
      parseDeviceMessage(
        JSON.stringify({
          type: "capabilities",
          eap_methods: ["peap", "tls", "future-method"],
          links: ["wpa2", "wpa3", "future-link"],
          trusts: ["ca", "bundle", "future-trust"],
          server_name: true,
          credential_pem_max: 4095,
          credential_pac_min: 512,
          credential_pac_max: 4096,
          credential_chunk_max: 512,
        }),
      ),
    ).toEqual({
      type: "capabilities",
      eapMethods: ["peap", "tls"],
      links: ["wpa2", "wpa3"],
      trusts: ["ca", "bundle"],
      serverName: true,
      credentialPemMax: 4095,
      credentialPacMin: 512,
      credentialPacMax: 4096,
      credentialChunkMax: 512,
    });
  });

  it("uses defaults for omitted capability limits", () => {
    expect(
      parseDeviceMessage(
        '{"type":"capabilities","eap_methods":["peap"],"links":["wpa2"],"trusts":["bundle"]}',
      ),
    ).toMatchObject({
      type: "capabilities",
      serverName: false,
      credentialPemMax: 4095,
      credentialPacMin: 512,
      credentialPacMax: 4096,
      credentialChunkMax: 512,
    });
  });

  it("parses credential results and reboot results", () => {
    expect(
      parseDeviceMessage('{"type":"credential_result","ok":true}'),
    ).toEqual({ type: "credential_result", ok: true });
    expect(
      parseDeviceMessage(
        '{"type":"credential_result","ok":false,"error":"invalid_credential"}',
      ),
    ).toEqual({
      type: "credential_result",
      ok: false,
      error: "invalid_credential",
    });
    expect(parseDeviceMessage('{"type":"reboot","ok":true}')).toEqual({
      type: "reboot",
      ok: true,
    });
  });

  it("rejects malformed capability messages", () => {
    expect(parseDeviceMessage('{"type":"capabilities"}')).toBeNull();
    expect(
      parseDeviceMessage(
        '{"type":"capabilities","eap_methods":"peap","links":[],"trusts":[]}',
      ),
    ).toBeNull();
    expect(
      parseDeviceMessage(
        '{"type":"capabilities","eap_methods":[],"links":[],"trusts":[]}',
      ),
    ).toEqual({
      type: "capabilities",
      eapMethods: [],
      links: [],
      trusts: [],
      serverName: false,
      credentialPemMax: 4095,
      credentialPacMin: 512,
      credentialPacMax: 4096,
      credentialChunkMax: 512,
    });
  });
});
