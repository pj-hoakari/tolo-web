"use client";

import { useTranslations } from "next-intl";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { FormSelect } from "@/components/ui/form-select";
import { SelectItem } from "@/components/ui/select";
import { FormTextField } from "@/components/ui/textfield";
import { usesServerDomain } from "../../../provisioning/eap";
import type {
  EnterpriseLink,
  ServerTrust,
} from "../../../provisioning/protocol";
import type { ProvisioningForm } from "../../../provisioning/useProvisioningForm";

type Props = {
  form: ProvisioningForm;
};

export function ServerStep({ form }: Props) {
  const t = useTranslations("Webrtc.cameraProvision");

  return (
    <>
      <FormSelect<{ id: EnterpriseLink }>
        label={t("enterpriseLinkLabel")}
        items={form.linkOptions}
        selectedKey={form.eap.enterpriseLink}
        onSelectionChange={(key) => {
          if (key) form.updateEap({ enterpriseLink: key as EnterpriseLink });
        }}
      >
        {({ id }) => (
          <SelectItem id={id} textValue={t(`enterpriseLinks.${id}`)}>
            {t(`enterpriseLinks.${id}`)}
          </SelectItem>
        )}
      </FormSelect>
      <FormSelect<{ id: ServerTrust }>
        label={t("serverTrustLabel")}
        items={form.trustOptions}
        selectedKey={form.eap.serverTrust}
        onSelectionChange={(key) => {
          if (key) form.updateEap({ serverTrust: key as ServerTrust });
        }}
      >
        {({ id }) => (
          <SelectItem id={id} textValue={t(`serverTrusts.${id}`)}>
            {t(`serverTrusts.${id}`)}
          </SelectItem>
        )}
      </FormSelect>
      {!form.serverNameSupported && form.eap.serverTrust !== "none" && (
        <p className="text-xs text-muted-foreground">
          {t("serverNameUnsupported")}
        </p>
      )}
      {usesServerDomain(form.eap) && form.serverNameSupported && (
        <FormTextField
          label={t("serverDomainLabel")}
          description={t("serverDomainDescription")}
          value={form.eap.serverDomain}
          onChange={(value) => form.updateEap({ serverDomain: value })}
          autoComplete="off"
        />
      )}
      {form.eap.serverTrust !== "none" && (
        <>
          <CheckboxField
            isSelected={form.eap.checkCertTime}
            onChange={(selected) => form.updateEap({ checkCertTime: selected })}
          >
            {t("checkCertTimeLabel")}
          </CheckboxField>
          <p className="text-xs text-muted-foreground">
            {t("checkCertTimeDescription")}
          </p>
          {form.eap.checkCertTime && (
            <p className="text-xs text-destructive">
              {t("checkCertTimeWarning")}
            </p>
          )}
        </>
      )}
      {form.eap.serverTrust === "none" && (
        <p className="text-xs text-destructive">
          {t("serverTrustNoneWarning")}
        </p>
      )}
    </>
  );
}
