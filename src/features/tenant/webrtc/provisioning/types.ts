import type { CredentialFile, CredentialFileError } from "./eap";
import type { CredentialKind, EapProfile } from "./protocol";

export type SecurityMode = "personal" | "eap";

export type CredentialFiles = Partial<Record<CredentialKind, CredentialFile>>;
export type CredentialErrors = Partial<
  Record<CredentialKind, CredentialFileError>
>;

export type ProvisioningRequest =
  | {
      security: "personal";
      wifiSsid: string;
      wifiPassword: string;
    }
  | {
      security: "eap";
      wifiSsid: string;
      eap: EapProfile;
      credentials: CredentialFiles;
    };
