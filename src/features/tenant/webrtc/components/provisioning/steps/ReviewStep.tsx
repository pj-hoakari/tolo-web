"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  usesServerDomain,
  usesServerValidation,
} from "../../../provisioning/eap";
import type { ProvisioningForm } from "../../../provisioning/useProvisioningForm";
import type { ProvisioningInputStepId } from "../../../provisioning/wizard";

type Props = {
  form: ProvisioningForm;
};

export function ReviewStep({ form }: Props) {
  const t = useTranslations("Webrtc.cameraProvision");

  function changeButton(step: ProvisioningInputStepId) {
    if (!form.steps.includes(step)) return null;
    return (
      <Button variant="link" size="xs" onPress={() => form.goTo(step)}>
        {t("change")}
      </Button>
    );
  }

  function row(
    label: string,
    value: React.ReactNode,
    step?: ProvisioningInputStepId,
  ) {
    return (
      <div key={label} className="contents">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="flex min-w-0 items-start justify-between gap-2">
          <span className="min-w-0 break-all">{value}</span>
          {step ? changeButton(step) : null}
        </dd>
      </div>
    );
  }

  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
        {row(
          t("securityLabel"),
          t(`securityModes.${form.securityMode}`),
          "network",
        )}
        {row(t("wifiSsidLabel"), form.wifiSsid, "network")}
        {form.securityMode === "eap" ? (
          <>
            {row(
              t("eapMethodLabel"),
              t(`eapMethods.${form.eap.method}`),
              "network",
            )}
            {form.eap.method !== "tls" &&
              row(t("usernameLabel"), form.eap.username, "auth")}
            {row(t("identityLabel"), form.eap.identity || t("notSet"), "auth")}
            {row(
              t("eapPasswordLabel"),
              form.eap.password ? t("reviewConfigured") : t("notSet"),
              "auth",
            )}
            {form.eap.method === "tls" &&
              row(
                t("keyPasswordLabel"),
                form.eap.keyPassword ? t("reviewConfigured") : t("notSet"),
                "auth",
              )}
            {usesServerValidation(form.eap.method) && (
              <>
                {row(
                  t("enterpriseLinkLabel"),
                  t(`enterpriseLinks.${form.eap.enterpriseLink}`),
                  "server",
                )}
                {row(
                  t("serverTrustLabel"),
                  t(`serverTrusts.${form.eap.serverTrust}`),
                  "server",
                )}
                {usesServerDomain(form.eap) &&
                  row(
                    t("serverDomainLabel"),
                    form.eap.serverDomain || t("notSet"),
                    "server",
                  )}
              </>
            )}
            {form.requiredKinds.length > 0 &&
              row(
                t("credentialsTitle"),
                <span className="flex flex-col gap-1">
                  {form.requiredKinds.map((kind) => {
                    const file = form.credentialFiles[kind];
                    return (
                      <span key={kind}>
                        {t(`credentialLabels.${kind}`)}:{" "}
                        {file
                          ? t("credentialFileSelected", {
                              name: file.name,
                              size: file.bytes.length,
                            })
                          : t("reviewStoredCredentials")}
                      </span>
                    );
                  })}
                </span>,
                "credentials",
              )}
          </>
        ) : (
          row(
            t("wifiPasswordLabel"),
            form.wifiPassword ? t("reviewConfigured") : t("notSet"),
            "network",
          )
        )}
      </dl>

      {form.securityMode === "eap" && form.eap.serverTrust === "none" && (
        <p className="text-xs text-destructive">
          {t("serverTrustNoneWarning")}
        </p>
      )}
      {form.securityMode === "eap" && form.eap.checkCertTime && (
        <p className="text-xs text-destructive">{t("checkCertTimeWarning")}</p>
      )}
      {form.securityMode === "eap" &&
        form.requiredKinds.map((kind) =>
          form.credentialFiles[kind] ? null : (
            <p key={kind} className="text-xs text-muted-foreground">
              {t(`credentialMissing.${kind}`)}
            </p>
          ),
        )}
    </>
  );
}
