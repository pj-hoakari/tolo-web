"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import type { ProvisioningForm } from "../../provisioning/useProvisioningForm";
import { ProvisioningStepper } from "./ProvisioningStepper";
import { AuthStep } from "./steps/AuthStep";
import { CredentialsStep } from "./steps/CredentialsStep";
import { NetworkStep } from "./steps/NetworkStep";
import { ReviewStep } from "./steps/ReviewStep";
import { ServerStep } from "./steps/ServerStep";

type Props = {
  form: ProvisioningForm;
};

export function ProvisioningWizard({ form }: Props) {
  const t = useTranslations("Webrtc.cameraProvision");
  const headingRef = useRef<HTMLHeadingElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: ステップが変わったときだけ見出しへフォーカスする
  useEffect(() => {
    headingRef.current?.focus();
  }, [form.step]);

  return (
    <>
      {form.steps.length > 1 && (
        <ProvisioningStepper steps={form.steps} current={form.step} />
      )}
      <h3 ref={headingRef} tabIndex={-1} className="text-sm font-semibold">
        {t(`wizardSteps.${form.step}`)}
      </h3>
      {form.step === "network" && <NetworkStep form={form} />}
      {form.step === "auth" && <AuthStep form={form} />}
      {form.step === "server" && <ServerStep form={form} />}
      {form.step === "credentials" && <CredentialsStep form={form} />}
      {form.step === "review" && <ReviewStep form={form} />}
    </>
  );
}
