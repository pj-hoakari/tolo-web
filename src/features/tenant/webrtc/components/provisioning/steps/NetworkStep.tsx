"use client";

import { useTranslations } from "next-intl";
import { FormSelect } from "@/components/ui/form-select";
import { SelectItem } from "@/components/ui/select";
import { FormTextField } from "@/components/ui/textfield";
import { eapMethodDescriptionKey } from "../../../provisioning/eap";
import type { EapMethod } from "../../../provisioning/protocol";
import type { SecurityMode } from "../../../provisioning/types";
import type { ProvisioningForm } from "../../../provisioning/useProvisioningForm";

const SECURITY_OPTIONS: { id: SecurityMode }[] = [
  { id: "personal" },
  { id: "eap" },
];

type Props = {
  form: ProvisioningForm;
};

export function NetworkStep({ form }: Props) {
  const t = useTranslations("Webrtc.cameraProvision");

  return (
    <>
      <FormSelect<{ id: SecurityMode }>
        label={t("securityLabel")}
        description={
          form.securityMode === "eap" ? t("securityModeDescription") : undefined
        }
        items={SECURITY_OPTIONS}
        selectedKey={form.securityMode}
        onSelectionChange={(key) => {
          if (key) form.changeSecurityMode(key as SecurityMode);
        }}
      >
        {({ id }) => (
          <SelectItem id={id} textValue={t(`securityModes.${id}`)}>
            {t(`securityModes.${id}`)}
          </SelectItem>
        )}
      </FormSelect>
      <FormTextField
        label={t("wifiSsidLabel")}
        value={form.wifiSsid}
        onChange={form.setWifiSsid}
        autoComplete="off"
      />
      {form.securityMode === "personal" ? (
        <FormTextField
          label={t("wifiPasswordLabel")}
          description={t("wifiPasswordDescription")}
          value={form.wifiPassword}
          onChange={form.setWifiPassword}
          type="password"
          autoComplete="new-password"
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {t("eapFirmwareNotice")}
          </p>
          <FormSelect<{ id: EapMethod }>
            label={t("eapMethodLabel")}
            description={t(eapMethodDescriptionKey(form.eap.method))}
            items={form.methodOptions}
            selectedKey={form.eap.method}
            onSelectionChange={(key) => {
              if (key) form.changeEapMethod(key as EapMethod);
            }}
          >
            {({ id }) => (
              <SelectItem id={id} textValue={t(`eapMethods.${id}`)}>
                {t(`eapMethods.${id}`)}
              </SelectItem>
            )}
          </FormSelect>
        </>
      )}
    </>
  );
}
