"use client";

import { useTranslations } from "next-intl";
import {
  credentialErrorKey,
  credentialWarningKey,
} from "../../../provisioning/credentialMessages";
import type { CredentialKind } from "../../../provisioning/protocol";
import type { ProvisioningForm } from "../../../provisioning/useProvisioningForm";
import { CredentialFileField } from "../../CredentialFileField";

const CREDENTIAL_ACCEPT: Record<CredentialKind, string[]> = {
  ca: [".pem", ".crt", ".cer"],
  client: [".pem", ".crt", ".cer"],
  key: [".pem", ".key"],
  pac: [".pac"],
};

type Props = {
  form: ProvisioningForm;
};

export function CredentialsStep({ form }: Props) {
  const t = useTranslations("Webrtc.cameraProvision");

  function credentialField(kind: CredentialKind) {
    const file = form.credentialFiles[kind];
    const error = form.credentialErrors[kind];
    const errorInfo = error
      ? credentialErrorKey(error, form.limits)
      : undefined;
    return (
      <CredentialFileField
        key={kind}
        label={t(`credentialLabels.${kind}`)}
        description={t(`credentialDescriptions.${kind}`)}
        accept={CREDENTIAL_ACCEPT[kind]}
        file={file ?? null}
        selectedText={
          file
            ? t("credentialFileSelected", {
                name: file.name,
                size: file.bytes.length,
              })
            : undefined
        }
        warning={
          form.requiredKinds.includes(kind) && !file
            ? t(credentialWarningKey(kind))
            : undefined
        }
        error={errorInfo ? t(errorInfo.key, errorInfo.values) : undefined}
        isDisabled={form.readingFile}
        selectLabel={t("credentialSelect")}
        clearLabel={t("credentialClear")}
        onSelect={(selected) => {
          void form.selectCredential(kind, selected);
        }}
        onClear={() => form.clearCredential(kind)}
      />
    );
  }

  return (
    <>
      <p className="text-xs text-muted-foreground">
        {t("credentialsDescription")}
      </p>
      <div className="flex flex-col gap-3">
        {form.requiredKinds.map((kind) => credentialField(kind))}
      </div>
    </>
  );
}
