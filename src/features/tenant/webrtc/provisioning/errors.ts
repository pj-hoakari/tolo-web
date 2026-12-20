const ERROR_KEYS = {
  unsupported_version: "firmwareUnsupported",
  unknown_command: "firmwareUnsupported",
  unsupported_eap_method: "unsupportedEapMethod",
  unsupported_enterprise_link: "unsupportedEnterpriseLink",
  unsupported_trust: "unsupportedServerTrust",
  unsupported_server_name: "unsupportedServerName",
  missing_credential: "missingCredential",
  invalid_key_password: "invalidKeyPassword",
  invalid_eap: "invalidEap",
  invalid_wifi: "invalidWifi",
  invalid_signaling_url: "invalidSignalingUrl",
  invalid_cloud_settings: "invalidCloudSettings",
  missing_or_invalid_field: "invalidConfig",
  invalid_credential: "invalidCredential",
  invalid_kind: "invalidCredential",
  invalid_base64: "credentialUploadFailed",
  credential_too_large: "credentialTooLarge",
  pac_too_small: "credentialFilePacTooSmall",
  pac_too_large: "credentialFilePacTooLarge",
  too_large: "credentialTooLarge",
  save_failed: "saveFailed",
  cancelled: "credentialUploadFailed",
  no_upload: "credentialUploadFailed",
  wrong_size: "invalidCredential",
  invalid_json: "invalidConfig",
  expired_token: "authorizationExpired",
} as const;

export type ProvisioningErrorKey = (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS];

export function provisioningErrorKey(
  code: string,
): ProvisioningErrorKey | null {
  if (!Object.hasOwn(ERROR_KEYS, code)) return null;
  return ERROR_KEYS[code as keyof typeof ERROR_KEYS];
}
