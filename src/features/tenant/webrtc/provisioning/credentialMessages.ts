import type { CredentialFileError, CredentialLimits } from "./eap";
import type { CredentialKind } from "./protocol";

export type CredentialErrorKey =
  | "credentialFileReadFailed"
  | "credentialFileNotPem"
  | "credentialFileNoCertificate"
  | "credentialFileNotPrivateKey"
  | "credentialFileTooLarge"
  | "credentialFilePacTooSmall"
  | "credentialFilePacTooLarge";

export type CredentialErrorValues = {
  max?: number;
  min?: number;
};

export function credentialErrorKey(
  error: CredentialFileError,
  limits: CredentialLimits,
): { key: CredentialErrorKey; values?: CredentialErrorValues } {
  switch (error) {
    case "readFailed":
      return { key: "credentialFileReadFailed" };
    case "notPem":
      return { key: "credentialFileNotPem" };
    case "noCertificate":
      return { key: "credentialFileNoCertificate" };
    case "notPrivateKey":
      return { key: "credentialFileNotPrivateKey" };
    case "tooLarge":
      return { key: "credentialFileTooLarge", values: { max: limits.pemMax } };
    case "pacTooSmall":
      return {
        key: "credentialFilePacTooSmall",
        values: { min: limits.pacMin },
      };
    case "pacTooLarge":
      return {
        key: "credentialFilePacTooLarge",
        values: { max: limits.pacMax },
      };
  }
}

export function credentialWarningKey(
  kind: CredentialKind,
): `credentialMissing.${CredentialKind}` {
  return `credentialMissing.${kind}`;
}
