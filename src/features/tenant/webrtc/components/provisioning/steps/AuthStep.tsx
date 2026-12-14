"use client";

import { useTranslations } from "next-intl";
import { FormTextField } from "@/components/ui/textfield";
import {
  usesClientCertificate,
  usesUsernameAndPassword,
} from "../../../provisioning/eap";
import type { ProvisioningForm } from "../../../provisioning/useProvisioningForm";

type Props = {
  form: ProvisioningForm;
};

export function AuthStep({ form }: Props) {
  const t = useTranslations("Webrtc.cameraProvision");

  return (
    <>
      {usesUsernameAndPassword(form.eap.method) && (
        <>
          <FormTextField
            label={t("usernameLabel")}
            value={form.eap.username}
            onChange={(value) => form.updateEap({ username: value })}
            autoComplete="username"
          />
          <FormTextField
            label={t("eapPasswordLabel")}
            description={t("eapPasswordDescription")}
            value={form.eap.password}
            onChange={(value) => form.updateEap({ password: value })}
            type="password"
            autoComplete="new-password"
          />
        </>
      )}
      <FormTextField
        label={t("identityLabel")}
        description={
          usesClientCertificate(form.eap.method)
            ? t("identityDescriptionTls")
            : t("identityDescription")
        }
        value={form.eap.identity}
        onChange={(value) => form.updateEap({ identity: value })}
        autoComplete="off"
      />
      {usesClientCertificate(form.eap.method) && (
        <FormTextField
          label={t("keyPasswordLabel")}
          description={t("keyPasswordDescription")}
          value={form.eap.keyPassword}
          onChange={(value) => form.updateEap({ keyPassword: value })}
          type="password"
          autoComplete="new-password"
        />
      )}
    </>
  );
}
