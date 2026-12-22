"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { redactSecrets } from "../provisioning/redact";
import type { SerialTransport } from "../provisioning/transport";
import { useCameraProvisioning } from "../provisioning/useCameraProvisioning";
import { useProvisioningForm } from "../provisioning/useProvisioningForm";
import { ProvisioningProgress } from "./provisioning/ProvisioningProgress";
import { ProvisioningWizard } from "./provisioning/ProvisioningWizard";

type Props = {
  eventId: string;
  edgeDeviceId: string;
  edgeName: string;
  transport?: SerialTransport;
  timeoutMs?: number;
  /** 切断後にポートを開き直すまでの待ち時間（テストで 0 にする） */
  reconnectDelayMs?: number;
  reconnectTimeoutMs?: number;
  authorizationRetryDelayMs?: number;
  triggerLabel?: string;
  triggerAriaLabel?: string;
  triggerVariant?: React.ComponentProps<typeof Button>["variant"];
  triggerSize?: React.ComponentProps<typeof Button>["size"];
  reapproval?: boolean;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
};

export function CameraProvisioningDialog({
  eventId,
  edgeDeviceId,
  edgeName,
  transport: transportProp,
  timeoutMs,
  reconnectDelayMs,
  reconnectTimeoutMs,
  authorizationRetryDelayMs,
  triggerLabel,
  triggerAriaLabel,
  triggerVariant = "outline",
  triggerSize = "sm",
  reapproval = false,
  isOpen,
  onOpenChange,
}: Props) {
  const t = useTranslations("Webrtc.cameraProvision");
  const secretsRef = useRef<string[]>([]);
  const redact = useCallback(
    (message: string) => redactSecrets(message, secretsRef.current),
    [],
  );
  const session = useCameraProvisioning({
    eventId,
    edgeDeviceId,
    reapproval,
    transport: transportProp,
    timeoutMs,
    reconnectDelayMs,
    reconnectTimeoutMs,
    authorizationRetryDelayMs,
    redact,
  });
  const form = useProvisioningForm(session.capabilities);
  const [manualCode, setManualCode] = useState("");

  secretsRef.current = [
    form.wifiPassword,
    form.eap.password,
    form.eap.keyPassword,
  ].filter((secret): secret is string => secret.length > 0);

  const prepare = useCallback(() => {
    session.reset();
    form.reset();
    setManualCode("");
  }, [session.reset, form.reset]);

  useEffect(() => {
    if (isOpen) prepare();
  }, [isOpen, prepare]);

  function handleOpenChange(open: boolean) {
    if (open) {
      prepare();
      return;
    }
    session.stop();
    form.reset();
    setManualCode("");
  }

  function handleStart() {
    if (reapproval) {
      void session.startReapproval();
      return;
    }
    if (!form.canStart || form.readingFile) return;
    void session.start(form.request);
  }

  function handleApprove() {
    const code =
      session.state.kind === "confirm"
        ? session.state.userCode
        : manualCode.trim();
    if (!code) return;
    void session.approve(code);
  }

  function handleRetry() {
    setManualCode("");
    session.retry();
  }

  const unavailable =
    session.availability === "unsupported" ||
    session.availability === "insecure";

  const dialog = (
    <Dialog
      className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-xl"
      isOpen={isOpen}
      onOpenChange={
        isOpen === undefined
          ? undefined
          : (open) => {
              handleOpenChange(open);
              onOpenChange?.(open);
            }
      }
    >
      {({ close }) => (
        <>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>
              {reapproval
                ? t("reapprovalDescription", {
                    name: edgeName,
                    id: edgeDeviceId,
                  })
                : t("description", { name: edgeName, id: edgeDeviceId })}
            </DialogDescription>
          </DialogHeader>

          {reapproval && (
            <p
              role="status"
              className="rounded-md border p-3 text-sm text-muted-foreground"
            >
              {t("reapprovalNotice")}
            </p>
          )}

          {session.availability === "unsupported" && (
            <p role="alert" className="text-sm text-destructive">
              {t("unsupported")}
            </p>
          )}
          {session.availability === "insecure" && (
            <p role="alert" className="text-sm text-destructive">
              {t("insecure")}
            </p>
          )}

          {!unavailable &&
            (reapproval ? (
              session.state.kind !== "idle" && (
                <ProvisioningProgress
                  state={session.state}
                  edgeName={edgeName}
                  manualCode={manualCode}
                  onManualCodeChange={setManualCode}
                />
              )
            ) : session.state.kind === "idle" ? (
              <ProvisioningWizard form={form} />
            ) : (
              <ProvisioningProgress
                state={session.state}
                edgeName={edgeName}
                manualCode={manualCode}
                onManualCodeChange={setManualCode}
              />
            ))}

          <DialogFooter>
            <Button variant="outline" onPress={close}>
              {t("close")}
            </Button>

            {session.state.kind === "idle" && !unavailable && reapproval && (
              <Button onPress={handleStart} isDisabled={session.cleaningUp}>
                {t("reapprovalStart")}
              </Button>
            )}

            {session.state.kind === "idle" && !unavailable && !reapproval && (
              <>
                {form.steps.length > 1 && form.step !== form.steps[0] && (
                  <Button variant="outline" onPress={form.goBack}>
                    {t("back")}
                  </Button>
                )}
                {form.isLast ? (
                  <Button
                    onPress={handleStart}
                    isDisabled={
                      !form.canStart || session.cleaningUp || form.readingFile
                    }
                  >
                    {t("start")}
                  </Button>
                ) : (
                  <Button
                    onPress={form.goNext}
                    isDisabled={!form.canAdvance || form.readingFile}
                  >
                    {t("next")}
                  </Button>
                )}
              </>
            )}

            {session.state.kind === "manual" && (
              <Button onPress={handleApprove} isDisabled={!manualCode.trim()}>
                {t("manualSubmit")}
              </Button>
            )}
            {session.state.kind === "confirm" && (
              <Button onPress={handleApprove}>{t("manualSubmit")}</Button>
            )}
            {session.state.kind === "reconnect" && (
              <Button onPress={session.reconnect}>{t("reconnectPort")}</Button>
            )}
            {session.state.kind === "failed" && (
              <Button onPress={handleRetry}>{t("retry")}</Button>
            )}
          </DialogFooter>
        </>
      )}
    </Dialog>
  );

  if (isOpen !== undefined) return dialog;

  return (
    <DialogTrigger onOpenChange={handleOpenChange}>
      <Button
        variant={triggerVariant}
        size={triggerSize}
        aria-label={triggerAriaLabel}
      >
        {triggerLabel ?? t("trigger")}
      </Button>
      {dialog}
    </DialogTrigger>
  );
}
