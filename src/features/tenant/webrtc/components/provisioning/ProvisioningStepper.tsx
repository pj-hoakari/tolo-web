"use client";

import { cn } from "cn";
import { useTranslations } from "next-intl";
import type { ProvisioningInputStepId } from "../../provisioning/wizard";

type Props = {
  steps: readonly ProvisioningInputStepId[];
  current: ProvisioningInputStepId;
};

export function ProvisioningStepper({ steps, current }: Props) {
  const t = useTranslations("Webrtc.cameraProvision");

  return (
    <ol
      aria-label={t("wizardProgressLabel")}
      className="flex flex-wrap items-center gap-1.5 text-xs"
    >
      {steps.map((step, index) => {
        const active = step === current;
        return (
          <li
            key={step}
            aria-current={active ? "step" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "text-muted-foreground",
            )}
          >
            <span className="font-mono">{index + 1}</span>
            <span>{t(`wizardSteps.${step}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}
