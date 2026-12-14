"use client";

import { useTranslations } from "next-intl";
import { FormTextField } from "@/components/ui/textfield";
import type { ProvisioningSessionState } from "../../provisioning/session";

type Props = {
  state: ProvisioningSessionState;
  edgeName: string;
  manualCode: string;
  onManualCodeChange: (value: string) => void;
};

export function ProvisioningProgress({
  state,
  edgeName,
  manualCode,
  onManualCodeChange,
}: Props) {
  const t = useTranslations("Webrtc.cameraProvision");

  if (state.kind === "idle") return null;

  const userCode =
    state.kind === "running" ||
    state.kind === "complete" ||
    state.kind === "confirm"
      ? state.userCode
      : state.kind === "failed"
        ? state.userCode
        : undefined;
  const verificationUri =
    state.kind === "running" || state.kind === "confirm"
      ? state.verificationUri
      : undefined;

  return (
    <>
      {state.kind === "running" && (
        <p role="status" className="text-sm text-muted-foreground">
          {state.detail ?? t(`steps.${state.step}`)}
        </p>
      )}

      {userCode && (
        <div className="flex flex-col gap-1 rounded-md border p-3">
          {state.kind === "confirm" && (
            <p className="text-sm">
              {t("confirmAuthorization", { name: edgeName })}
            </p>
          )}
          <span className="text-xs text-muted-foreground">
            {t("userCodeLabel")}
          </span>
          <span className="font-mono text-lg">{userCode}</span>
          {verificationUri && (
            <span className="text-xs break-all text-muted-foreground">
              {t("verificationUri", { uri: verificationUri })}
            </span>
          )}
        </div>
      )}

      {state.kind === "manual" && (
        <div className="flex flex-col gap-2 rounded-md border p-3">
          <p className="text-sm font-medium">{t("manualTitle")}</p>
          <p className="text-sm text-muted-foreground">
            {t("manualDescription")}
          </p>
          <FormTextField
            label={t("manualLabel")}
            value={manualCode}
            onChange={onManualCodeChange}
            autoComplete="off"
          />
        </div>
      )}

      {state.kind === "reconnect" && (
        <div role="alert" className="flex flex-col gap-2 rounded-md border p-3">
          <p className="text-sm font-medium">{t("reconnectTitle")}</p>
          <p className="text-sm text-muted-foreground">
            {state.message ?? t("reconnectDescription")}
          </p>
        </div>
      )}

      {state.kind === "complete" && (
        <p role="status" className="text-sm">
          {t("complete", { name: edgeName, userCode: state.userCode })}
        </p>
      )}
      {state.kind === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
    </>
  );
}
