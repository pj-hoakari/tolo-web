"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormSelect } from "@/components/ui/form-select";
import { SelectItem } from "@/components/ui/select";
import { FormTextField } from "@/components/ui/textfield";
import { orpc } from "@/lib/orpc";
import {
  ProvisioningStoppedError,
  ProvisioningTimeoutError,
  SerialMessageChannel,
} from "../provisioning/channel";
import {
  availableEapMethods,
  availableEnterpriseLinks,
  availableServerTrusts,
  type CredentialFile,
  type CredentialFileError,
  type CredentialLimits,
  createDefaultEapProfile,
  credentialChunks,
  credentialLimits,
  credentialSizeError,
  eapMethodDescriptionKey,
  isEapProfileComplete,
  linkSupportsTrust,
  methodSupportsLink,
  needsCaCertificate,
  normalizeEapProfile,
  readCredentialFile,
  serverNameSupported,
  usesClientCertificate,
  usesPac,
  usesServerDomain,
  usesServerValidation,
  usesUsernameAndPassword,
} from "../provisioning/eap";
import { provisioningErrorKey } from "../provisioning/errors";
import {
  type Capabilities,
  CREDENTIAL_KINDS,
  type CredentialKind,
  type DeviceAuthorizationMessage,
  type DeviceMessage,
  type EapMethod,
  type EapProfile,
  type EnterpriseLink,
  encodeCapabilitiesCommand,
  encodeConfigCommand,
  encodeCredentialBegin,
  encodeCredentialChunk,
  encodeCredentialEnd,
  encodeDeviceMessage,
  encodeEapConfigCommand,
  encodeRebootCommand,
  PROVISIONING_BAUD_RATE,
  type ServerTrust,
} from "../provisioning/protocol";
import {
  detectWebSerialAvailability,
  type SerialAvailability,
  SerialPortClosedError,
  type SerialTransport,
  WebSerialTransport,
} from "../provisioning/transport";
import { CredentialFileField } from "./CredentialFileField";

type ProvisioningStep =
  | "selecting"
  | "opening"
  | "checkingCapabilities"
  | "uploadingCredentials"
  | "writing"
  | "waitingConfig"
  | "rebooting"
  | "waitingAuthorization"
  | "reconnecting"
  | "approving"
  | "waitingResult";

type ProvisioningState =
  | { kind: "idle" }
  | {
      kind: "running";
      step: ProvisioningStep;
      detail?: string;
      userCode?: string;
      verificationUri?: string;
    }
  | { kind: "manual" }
  | { kind: "confirm"; userCode: string; verificationUri: string }
  | { kind: "reconnect"; message?: string }
  | { kind: "complete"; userCode: string }
  | { kind: "failed"; message: string; userCode?: string };

type SecurityMode = "personal" | "eap";
type CredentialFiles = Partial<Record<CredentialKind, CredentialFile>>;
type CredentialErrors = Partial<Record<CredentialKind, CredentialFileError>>;

const DEFAULT_TIMEOUT_MS = 60_000;
const CAPABILITIES_TIMEOUT_MS = 5_000;
const RECONNECT_DELAY_MS = 500;

const SECURITY_OPTIONS: { id: SecurityMode }[] = [
  { id: "personal" },
  { id: "eap" },
];

const CREDENTIAL_ACCEPT: Record<CredentialKind, string[]> = {
  ca: [".pem", ".crt", ".cer"],
  client: [".pem", ".crt", ".cer"],
  key: [".pem", ".key"],
  pac: [".pac"],
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class DeviceReportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeviceReportedError";
  }
}

async function waitForMessage<K extends DeviceMessage["type"]>(
  channel: SerialMessageChannel,
  type: K,
  timeoutMs: number,
): Promise<Extract<DeviceMessage, { type: K }>> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new ProvisioningTimeoutError();
    const message = await channel.next(remaining);
    if (message.type === "error") throw new DeviceReportedError(message.error);
    if (message.type === type) {
      return message as Extract<DeviceMessage, { type: K }>;
    }
  }
}

type Props = {
  eventId: string;
  edgeDeviceId: string;
  edgeName: string;
  transport?: SerialTransport;
  timeoutMs?: number;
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
  timeoutMs = DEFAULT_TIMEOUT_MS,
  triggerLabel,
  triggerAriaLabel,
  triggerVariant = "outline",
  triggerSize = "sm",
  reapproval = false,
  isOpen,
  onOpenChange,
}: Props) {
  const t = useTranslations("Webrtc.cameraProvision");
  const transport = useMemo(
    () => transportProp ?? new WebSerialTransport(),
    [transportProp],
  );
  const [availability, setAvailability] = useState<SerialAvailability | null>(
    null,
  );
  const [securityMode, setSecurityMode] = useState<SecurityMode>("personal");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [eap, setEap] = useState<EapProfile>(createDefaultEapProfile);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [credentialFiles, setCredentialFiles] = useState<CredentialFiles>({});
  const [credentialErrors, setCredentialErrors] = useState<CredentialErrors>(
    {},
  );
  const [readingFile, setReadingFile] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [state, setState] = useState<ProvisioningState>({ kind: "idle" });
  const channelRef = useRef<SerialMessageChannel | null>(null);
  const runIdRef = useRef(0);
  const fileReadGenerationRef = useRef(0);
  const portOperationRef = useRef<Promise<void> | null>(null);
  const cleanupRef = useRef<Promise<void> | null>(null);
  const [cleaningUp, setCleaningUp] = useState(false);

  async function portOperation(operation: () => Promise<void>) {
    const pending = operation();
    portOperationRef.current = pending;
    try {
      await pending;
    } finally {
      if (portOperationRef.current === pending) portOperationRef.current = null;
    }
  }

  const stop = useCallback(() => {
    runIdRef.current += 1;
    const channel = channelRef.current;
    channel?.stop();
    channelRef.current = null;
    if (cleanupRef.current) return;
    const pending = portOperationRef.current;
    if (!pending && !channel && !transport.isOpen()) return;
    setCleaningUp(true);
    const cleanup = (async () => {
      try {
        await pending?.catch(() => {});
        await transport.close();
      } finally {
        cleanupRef.current = null;
        setCleaningUp(false);
      }
    })();
    cleanupRef.current = cleanup;
  }, [transport]);

  useEffect(() => () => stop(), [stop]);

  const prepare = useCallback(() => {
    stop();
    fileReadGenerationRef.current += 1;
    setManualCode("");
    setWifiPassword("");
    setSecurityMode("personal");
    setEap(createDefaultEapProfile());
    setCapabilities(null);
    setCredentialFiles({});
    setCredentialErrors({});
    setReadingFile(false);
    setState({ kind: "idle" });
    setAvailability(
      transportProp ? "available" : detectWebSerialAvailability(),
    );
  }, [stop, transportProp]);

  useEffect(() => {
    if (isOpen) prepare();
  }, [isOpen, prepare]);

  const running = state.kind === "running";
  const canStart =
    reapproval ||
    (securityMode === "personal"
      ? wifiSsid.trim() !== "" && wifiPassword !== ""
      : isEapProfileComplete(wifiSsid, eap));
  const limits = credentialLimits(capabilities);
  const requiredCredentialKinds = useMemo(() => {
    const kinds: CredentialKind[] = [];
    if (needsCaCertificate(eap)) kinds.push("ca");
    if (usesClientCertificate(eap.method)) kinds.push("client", "key");
    if (usesPac(eap.method)) kinds.push("pac");
    return kinds;
  }, [eap]);
  const methodOptions = useMemo(() => {
    const methods = availableEapMethods(capabilities);
    return (
      methods.includes(eap.method) ? methods : [eap.method, ...methods]
    ).map((id) => ({ id }));
  }, [capabilities, eap.method]);
  const linkOptions = useMemo(() => {
    const links = availableEnterpriseLinks(
      eap.method,
      eap.serverTrust,
      capabilities,
    );
    return (
      links.includes(eap.enterpriseLink)
        ? links
        : [eap.enterpriseLink, ...links]
    ).map((id) => ({ id }));
  }, [capabilities, eap.method, eap.serverTrust, eap.enterpriseLink]);
  const trustOptions = useMemo(() => {
    const trusts = availableServerTrusts(
      eap.method,
      eap.enterpriseLink,
      capabilities,
    );
    return (
      trusts.includes(eap.serverTrust) ? trusts : [eap.serverTrust, ...trusts]
    ).map((id) => ({ id }));
  }, [capabilities, eap.method, eap.enterpriseLink, eap.serverTrust]);

  function redact(message: string): string {
    const secrets = [wifiPassword, eap.password, eap.keyPassword]
      .filter((secret) => secret.length > 0)
      .sort((a, b) => b.length - a.length);
    return secrets.reduce(
      (text, secret) => text.split(secret).join("[redacted]"),
      message,
    );
  }

  function messageForError(error: unknown): string {
    if (error instanceof ProvisioningTimeoutError) return t("timeout");
    if (error instanceof DeviceReportedError) {
      const key = provisioningErrorKey(error.message);
      return key ? t(key) : t("deviceError", { error: redact(error.message) });
    }
    return t("failed");
  }

  function configErrorMessage(error: string | undefined): string {
    if (!error) return t("configRejectedNoReason");
    const key = provisioningErrorKey(error);
    return key ? t(key) : t("configRejected", { error: redact(error) });
  }

  function credentialErrorText(
    error: CredentialFileError,
    currentLimits: CredentialLimits,
  ): string {
    switch (error) {
      case "readFailed":
        return t("credentialFileReadFailed");
      case "notPem":
        return t("credentialFileNotPem");
      case "noCertificate":
        return t("credentialFileNoCertificate");
      case "notPrivateKey":
        return t("credentialFileNotPrivateKey");
      case "tooLarge":
        return t("credentialFileTooLarge", { max: currentLimits.pemMax });
      case "pacTooSmall":
        return t("credentialFilePacTooSmall", { min: currentLimits.pacMin });
      case "pacTooLarge":
        return t("credentialFilePacTooLarge", { max: currentLimits.pacMax });
    }
  }

  function credentialWarning(kind: CredentialKind): string | undefined {
    if (!requiredCredentialKinds.includes(kind) || credentialFiles[kind]) {
      return undefined;
    }
    return t(`credentialMissing.${kind}`);
  }

  function updateEap(patch: Partial<EapProfile>) {
    setEap((current) =>
      normalizeEapProfile({ ...current, ...patch }, capabilities),
    );
  }

  function pruneCredentials(keep: (kind: CredentialKind) => boolean) {
    setCredentialFiles((current) => {
      const next = { ...current };
      for (const kind of CREDENTIAL_KINDS) if (!keep(kind)) delete next[kind];
      return next;
    });
    setCredentialErrors((current) => {
      const next = { ...current };
      for (const kind of CREDENTIAL_KINDS) if (!keep(kind)) delete next[kind];
      return next;
    });
  }

  function changeSecurityMode(mode: SecurityMode) {
    setSecurityMode(mode);
    setCapabilities(null);
    if (mode === "personal") {
      setEap((current) => ({
        ...current,
        password: "",
        keyPassword: "",
      }));
      setCredentialFiles({});
      setCredentialErrors({});
      return;
    }
    setWifiPassword("");
    setEap((current) => normalizeEapProfile(current, null));
  }

  function changeEapMethod(method: EapMethod) {
    setEap((current) => {
      let next: EapProfile = { ...current, method };
      if (method === "tls") {
        next = { ...next, username: "", password: "" };
      } else {
        next = { ...next, keyPassword: "" };
      }
      if (method === "fast") {
        next = { ...next, serverDomain: "", checkCertTime: false };
      }
      return normalizeEapProfile(next, capabilities);
    });
    pruneCredentials((kind) => {
      if (kind === "ca") return method !== "fast";
      if (kind === "client" || kind === "key") return method === "tls";
      return method === "fast";
    });
  }

  async function selectCredential(kind: CredentialKind, file: File) {
    const generation = fileReadGenerationRef.current;
    setReadingFile(true);
    try {
      const result = await readCredentialFile(kind, file, limits);
      if (generation !== fileReadGenerationRef.current) return;
      if (result.ok) {
        setCredentialFiles((current) => ({ ...current, [kind]: result.file }));
        setCredentialErrors((current) => {
          const next = { ...current };
          delete next[kind];
          return next;
        });
      } else {
        setCredentialFiles((current) => {
          const next = { ...current };
          delete next[kind];
          return next;
        });
        setCredentialErrors((current) => ({
          ...current,
          [kind]: result.error,
        }));
      }
    } finally {
      setReadingFile(false);
    }
  }

  function clearCredential(kind: CredentialKind) {
    setCredentialFiles((current) => {
      const next = { ...current };
      delete next[kind];
      return next;
    });
    setCredentialErrors((current) => {
      const next = { ...current };
      delete next[kind];
      return next;
    });
  }

  function applyCapabilities(next: Capabilities) {
    setCapabilities(next);
    setEap((current) => normalizeEapProfile(current, next));
  }

  async function waitForAuthorizationCode(
    runId: number,
    channel: SerialMessageChannel,
    {
      autoReconnect,
      retryCode = true,
    }: { autoReconnect: boolean; retryCode?: boolean },
  ): Promise<DeviceAuthorizationMessage | null> {
    try {
      return await waitForMessage(channel, "device_authorization", timeoutMs);
    } catch (error) {
      if (runId !== runIdRef.current) return null;
      if (error instanceof ProvisioningTimeoutError) {
        if (retryCode && transport.isOpen()) {
          await transport.writeLine(
            encodeDeviceMessage({ type: "device_authorization" }),
          );
          if (runId !== runIdRef.current) return null;
          return waitForAuthorizationCode(runId, channel, {
            autoReconnect,
            retryCode: false,
          });
        }
        setState({ kind: "manual" });
        return null;
      }
      if (!(error instanceof SerialPortClosedError)) throw error;
    }

    if (!autoReconnect) {
      setState({ kind: "reconnect" });
      return null;
    }

    setState({ kind: "running", step: "reconnecting" });
    await delay(RECONNECT_DELAY_MS);
    if (runId !== runIdRef.current) return null;

    try {
      await portOperation(() =>
        transport.reopen({ baudRate: PROVISIONING_BAUD_RATE }),
      );
    } catch {
      if (runId !== runIdRef.current) return null;
      setState({ kind: "reconnect" });
      return null;
    }
    if (runId !== runIdRef.current) return null;

    channel.restart();
    setState({ kind: "running", step: "waitingAuthorization" });
    await transport.writeLine(
      encodeDeviceMessage({ type: "device_authorization" }),
    );
    return waitForAuthorizationCode(runId, channel, { autoReconnect: false });
  }

  async function requestAndConfirmAuthorization(
    runId: number,
    channel: SerialMessageChannel,
  ) {
    setState({ kind: "running", step: "waitingAuthorization" });
    const authorization = await waitForAuthorizationCode(runId, channel, {
      autoReconnect: true,
    });
    if (runId !== runIdRef.current) return;
    if (!authorization) return;
    setState({
      kind: "confirm",
      userCode: authorization.user_code,
      verificationUri: authorization.verification_uri,
    });
  }

  async function expectCredentialResult(
    channel: SerialMessageChannel,
  ): Promise<void> {
    const result = await waitForMessage(
      channel,
      "credential_result",
      timeoutMs,
    );
    if (!result.ok) {
      throw new DeviceReportedError(result.error ?? "invalid_credential");
    }
  }

  async function uploadCredentials(
    runId: number,
    channel: SerialMessageChannel,
    profile: EapProfile,
    kinds: CredentialKind[],
    currentLimits: CredentialLimits,
  ) {
    const total = kinds.length;
    for (let index = 0; index < kinds.length; index++) {
      const kind = kinds[index];
      const file = credentialFiles[kind];
      if (!file) continue;
      setState({
        kind: "running",
        step: "uploadingCredentials",
        detail: t("credentialProgress", {
          kind: t(`credentialLabels.${kind}`),
          current: index + 1,
          total,
        }),
      });
      await transport.writeLine(
        encodeCredentialBegin(
          kind,
          file.bytes.length,
          kind === "key" ? profile.keyPassword : undefined,
        ),
      );
      await expectCredentialResult(channel);
      if (runId !== runIdRef.current) return;

      for (const chunk of credentialChunks(
        file.bytes,
        currentLimits.chunkMax,
      )) {
        await transport.writeLine(encodeCredentialChunk(chunk));
        await expectCredentialResult(channel);
        if (runId !== runIdRef.current) return;
      }
      await transport.writeLine(encodeCredentialEnd());
      await expectCredentialResult(channel);
      if (runId !== runIdRef.current) return;
    }
  }

  async function runEapProvisioning(
    runId: number,
    channel: SerialMessageChannel,
    defaults: Awaited<ReturnType<typeof orpc.camera.provisioningDefaults>>,
  ) {
    setState({ kind: "running", step: "checkingCapabilities" });
    let deviceCapabilities: Capabilities;
    try {
      await transport.writeLine(encodeCapabilitiesCommand());
      deviceCapabilities = await waitForMessage(
        channel,
        "capabilities",
        CAPABILITIES_TIMEOUT_MS,
      );
    } catch (error) {
      if (runId !== runIdRef.current) return;
      if (
        error instanceof DeviceReportedError &&
        error.message === "unknown_command"
      ) {
        setState({ kind: "failed", message: t("firmwareUnsupported") });
        return;
      }
      if (error instanceof ProvisioningTimeoutError) {
        setState({ kind: "failed", message: t("capabilitiesTimeout") });
        return;
      }
      throw error;
    }
    if (runId !== runIdRef.current) return;

    const normalizedEap = normalizeEapProfile(eap, deviceCapabilities);
    applyCapabilities(deviceCapabilities);

    if (!deviceCapabilities.eapMethods.includes(normalizedEap.method)) {
      setState({ kind: "failed", message: t("unsupportedEapMethod") });
      return;
    }
    if (
      !deviceCapabilities.links.includes(normalizedEap.enterpriseLink) ||
      !methodSupportsLink(normalizedEap.method, normalizedEap.enterpriseLink) ||
      !linkSupportsTrust(
        normalizedEap.enterpriseLink,
        normalizedEap.serverTrust,
      )
    ) {
      setState({ kind: "failed", message: t("unsupportedEnterpriseLink") });
      return;
    }
    if (
      !deviceCapabilities.trusts.includes(normalizedEap.serverTrust) ||
      (normalizedEap.serverTrust === "bundle" && !deviceCapabilities.serverName)
    ) {
      setState({ kind: "failed", message: t("unsupportedServerTrust") });
      return;
    }

    const deviceLimits = credentialLimits(deviceCapabilities);
    for (const kind of requiredCredentialKinds) {
      const file = credentialFiles[kind];
      if (!file) continue;
      const sizeError = credentialSizeError(
        kind,
        file.bytes.length,
        deviceLimits,
      );
      if (sizeError) {
        setState({
          kind: "failed",
          message: credentialErrorText(sizeError, deviceLimits),
        });
        return;
      }
    }

    const kinds = requiredCredentialKinds.filter(
      (kind) => credentialFiles[kind],
    );
    await uploadCredentials(runId, channel, normalizedEap, kinds, deviceLimits);
    if (runId !== runIdRef.current) return;

    setState({ kind: "running", step: "writing" });
    await transport.writeLine(
      encodeEapConfigCommand({
        ...defaults,
        edgeDeviceId,
        wifiSsid,
        eap: normalizedEap,
      }),
    );
    if (runId !== runIdRef.current) return;

    setState({ kind: "running", step: "waitingConfig" });
    const configResult = await waitForMessage(
      channel,
      "config_result",
      timeoutMs,
    );
    if (runId !== runIdRef.current) return;
    if (!configResult.ok) {
      setState({
        kind: "failed",
        message: configErrorMessage(configResult.error),
      });
      return;
    }

    setState({ kind: "running", step: "rebooting" });
    await transport.writeLine(encodeRebootCommand());
    await requestAndConfirmAuthorization(runId, channel);
  }

  async function approveAndWait(
    runId: number,
    channel: SerialMessageChannel,
    userCode: string,
    verificationUri: string,
  ) {
    setState({
      kind: "running",
      step: "approving",
      userCode,
      verificationUri,
    });
    await orpc.camera.approveDeviceAuthorization({
      eventId,
      edgeDeviceId,
      userCode,
      ...(reapproval && { reapproval: true }),
    });
    if (runId !== runIdRef.current) return;

    setState({
      kind: "running",
      step: "waitingResult",
      userCode,
      verificationUri,
    });
    const result = await waitForMessage(
      channel,
      "authorization_result",
      timeoutMs,
    );
    if (runId !== runIdRef.current) return;
    if (!result.ok) {
      setState({
        kind: "failed",
        message: t("authorizationRejected"),
        userCode,
      });
      return;
    }
    setState({ kind: "complete", userCode });
    setWifiPassword("");
    setEap((current) => ({ ...current, password: "", keyPassword: "" }));
    stop();
  }

  async function openProvisioningChannel(
    runId: number,
  ): Promise<SerialMessageChannel | null> {
    setState({ kind: "running", step: "selecting" });
    await portOperation(() => transport.selectPort());
    if (runId !== runIdRef.current) return null;

    setState({ kind: "running", step: "opening" });
    await portOperation(() =>
      transport.open({ baudRate: PROVISIONING_BAUD_RATE }),
    );
    if (runId !== runIdRef.current) return null;

    const channel = new SerialMessageChannel(transport);
    channelRef.current = channel;
    channel.start();
    return channel;
  }

  async function handleStart() {
    if (
      !canStart ||
      cleaningUp ||
      cleanupRef.current ||
      availability !== "available" ||
      readingFile
    )
      return;
    const runId = ++runIdRef.current;
    setManualCode("");

    try {
      if (reapproval) {
        const channel = await openProvisioningChannel(runId);
        if (!channel) return;

        setState({ kind: "running", step: "waitingAuthorization" });
        await transport.writeLine(
          encodeDeviceMessage({ type: "device_authorization" }),
        );
        if (runId !== runIdRef.current) return;

        const authorization = await waitForAuthorizationCode(runId, channel, {
          autoReconnect: true,
        });
        if (runId !== runIdRef.current) return;
        if (!authorization) return;

        setState({
          kind: "confirm",
          userCode: authorization.user_code,
          verificationUri: authorization.verification_uri,
        });
        return;
      }

      const channel = await openProvisioningChannel(runId);
      if (!channel) return;
      const defaults = await orpc.camera.provisioningDefaults();
      if (runId !== runIdRef.current) return;

      if (securityMode === "eap") {
        await runEapProvisioning(runId, channel, defaults);
        return;
      }

      setState({ kind: "running", step: "writing" });
      await transport.writeLine(
        encodeConfigCommand({
          wifiSsid,
          wifiPassword,
          signalingUrl: defaults.signalingUrl,
          idpUrl: defaults.idpUrl,
          firebaseProjectId: defaults.firebaseProjectId,
          firebaseApiKey: defaults.firebaseApiKey,
          firestoreEmulatorHost: defaults.firestoreEmulatorHost,
          firebaseAuthEmulatorHost: defaults.firebaseAuthEmulatorHost,
          edgeDeviceId,
        }),
      );
      if (runId !== runIdRef.current) return;

      setState({ kind: "running", step: "waitingConfig" });
      const configResult = await waitForMessage(
        channel,
        "config_result",
        timeoutMs,
      );
      if (runId !== runIdRef.current) return;
      if (!configResult.ok) {
        setState({
          kind: "failed",
          message: configErrorMessage(configResult.error),
        });
        return;
      }

      await requestAndConfirmAuthorization(runId, channel);
    } catch (error) {
      if (runId !== runIdRef.current) return;
      if (error instanceof ProvisioningStoppedError) return;
      setState({ kind: "failed", message: messageForError(error) });
    }
  }

  async function handleManualApprove() {
    const userCode =
      state.kind === "confirm" ? state.userCode : manualCode.trim();
    const verificationUri =
      state.kind === "confirm" ? state.verificationUri : "";
    const channel = channelRef.current;
    if (!userCode) return;
    if (!channel) {
      setState({ kind: "failed", message: t("notConnected") });
      return;
    }
    const runId = runIdRef.current;
    try {
      await approveAndWait(runId, channel, userCode, verificationUri);
    } catch (error) {
      if (runId !== runIdRef.current) return;
      if (error instanceof ProvisioningStoppedError) return;
      if (error instanceof ProvisioningTimeoutError) {
        setState({
          kind: "failed",
          message: t("authorizationTimeout"),
          userCode,
        });
        return;
      }
      setState({ kind: "failed", message: messageForError(error), userCode });
    }
  }

  async function handleReconnectPort() {
    const channel = channelRef.current;
    if (!channel) {
      setState({ kind: "failed", message: t("notConnected") });
      return;
    }
    const runId = runIdRef.current;
    try {
      setState({ kind: "running", step: "selecting" });
      await portOperation(() => transport.selectPort());
      if (runId !== runIdRef.current) return;
      setState({ kind: "running", step: "opening" });
      await portOperation(() =>
        transport.open({ baudRate: PROVISIONING_BAUD_RATE }),
      );
    } catch (error) {
      if (runId !== runIdRef.current) return;
      if (error instanceof ProvisioningStoppedError) return;
      setState({ kind: "reconnect", message: t("reconnectFailed") });
      return;
    }
    if (runId !== runIdRef.current) return;

    channel.restart();
    setState({ kind: "running", step: "waitingAuthorization" });
    try {
      await transport.writeLine(
        encodeDeviceMessage({ type: "device_authorization" }),
      );
      const authorization = await waitForAuthorizationCode(runId, channel, {
        autoReconnect: true,
      });
      if (runId !== runIdRef.current) return;
      if (!authorization) return;
      setState({
        kind: "confirm",
        userCode: authorization.user_code,
        verificationUri: authorization.verification_uri,
      });
    } catch (error) {
      if (runId !== runIdRef.current) return;
      if (error instanceof ProvisioningStoppedError) return;
      setState({ kind: "failed", message: messageForError(error) });
    }
  }

  function handleRetry() {
    stop();
    setManualCode("");
    setState({ kind: "idle" });
    setAvailability(
      transportProp ? "available" : detectWebSerialAvailability(),
    );
  }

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

  function handleOpenChange(open: boolean) {
    if (open) {
      prepare();
      return;
    }
    stop();
    fileReadGenerationRef.current += 1;
    setWifiPassword("");
    setManualCode("");
    setEap((current) => ({ ...current, password: "", keyPassword: "" }));
    setCredentialFiles({});
    setCredentialErrors({});
    setReadingFile(false);
  }

  function credentialField(kind: CredentialKind) {
    const file = credentialFiles[kind];
    const error = credentialErrors[kind];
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
        warning={credentialWarning(kind)}
        error={error ? credentialErrorText(error, limits) : undefined}
        isDisabled={state.kind !== "idle" || readingFile}
        selectLabel={t("credentialSelect")}
        clearLabel={t("credentialClear")}
        onSelect={(selected) => {
          void selectCredential(kind, selected);
        }}
        onClear={() => clearCredential(kind)}
      />
    );
  }

  const dialog = (
    <Dialog
      className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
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

          {availability === "unsupported" && (
            <p role="alert" className="text-sm text-destructive">
              {t("unsupported")}
            </p>
          )}
          {availability === "insecure" && (
            <p role="alert" className="text-sm text-destructive">
              {t("insecure")}
            </p>
          )}

          {availability !== "unsupported" && availability !== "insecure" && (
            <>
              {!reapproval && (
                <>
                  <FormSelect<{ id: SecurityMode }>
                    label={t("securityLabel")}
                    description={
                      securityMode === "eap"
                        ? t("securityModeDescription")
                        : undefined
                    }
                    items={SECURITY_OPTIONS}
                    selectedKey={securityMode}
                    onSelectionChange={(key) => {
                      if (key) changeSecurityMode(key as SecurityMode);
                    }}
                    isDisabled={state.kind !== "idle"}
                  >
                    {({ id }) => (
                      <SelectItem id={id} textValue={t(`securityModes.${id}`)}>
                        {t(`securityModes.${id}`)}
                      </SelectItem>
                    )}
                  </FormSelect>
                  <FormTextField
                    label={t("wifiSsidLabel")}
                    value={wifiSsid}
                    onChange={setWifiSsid}
                    isDisabled={state.kind !== "idle"}
                    autoComplete="off"
                  />
                  {securityMode === "personal" ? (
                    <FormTextField
                      label={t("wifiPasswordLabel")}
                      description={t("wifiPasswordDescription")}
                      value={wifiPassword}
                      onChange={setWifiPassword}
                      type="password"
                      isDisabled={state.kind !== "idle"}
                      autoComplete="new-password"
                    />
                  ) : (
                    <>
                      <p className="text-xs text-muted-foreground">
                        {t("eapFirmwareNotice")}
                      </p>
                      <FormSelect<{ id: EapMethod }>
                        label={t("eapMethodLabel")}
                        description={t(eapMethodDescriptionKey(eap.method))}
                        items={methodOptions}
                        selectedKey={eap.method}
                        onSelectionChange={(key) => {
                          if (key) changeEapMethod(key as EapMethod);
                        }}
                        isDisabled={state.kind !== "idle"}
                      >
                        {({ id }) => (
                          <SelectItem id={id} textValue={t(`eapMethods.${id}`)}>
                            {t(`eapMethods.${id}`)}
                          </SelectItem>
                        )}
                      </FormSelect>
                      {usesUsernameAndPassword(eap.method) && (
                        <>
                          <FormTextField
                            label={t("usernameLabel")}
                            value={eap.username}
                            onChange={(value) => updateEap({ username: value })}
                            isDisabled={state.kind !== "idle"}
                            autoComplete="username"
                          />
                          <FormTextField
                            label={t("eapPasswordLabel")}
                            description={t("eapPasswordDescription")}
                            value={eap.password}
                            onChange={(value) => updateEap({ password: value })}
                            type="password"
                            isDisabled={state.kind !== "idle"}
                            autoComplete="new-password"
                          />
                        </>
                      )}
                      <FormTextField
                        label={t("identityLabel")}
                        description={
                          usesClientCertificate(eap.method)
                            ? t("identityDescriptionTls")
                            : t("identityDescription")
                        }
                        value={eap.identity}
                        onChange={(value) => updateEap({ identity: value })}
                        isDisabled={state.kind !== "idle"}
                        autoComplete="off"
                      />
                      {usesClientCertificate(eap.method) && (
                        <FormTextField
                          label={t("keyPasswordLabel")}
                          description={t("keyPasswordDescription")}
                          value={eap.keyPassword}
                          onChange={(value) =>
                            updateEap({ keyPassword: value })
                          }
                          type="password"
                          isDisabled={state.kind !== "idle"}
                          autoComplete="new-password"
                        />
                      )}
                      {usesServerValidation(eap.method) && (
                        <>
                          <FormSelect<{ id: EnterpriseLink }>
                            label={t("enterpriseLinkLabel")}
                            items={linkOptions}
                            selectedKey={eap.enterpriseLink}
                            onSelectionChange={(key) => {
                              if (key) {
                                updateEap({
                                  enterpriseLink: key as EnterpriseLink,
                                });
                              }
                            }}
                            isDisabled={state.kind !== "idle"}
                          >
                            {({ id }) => (
                              <SelectItem
                                id={id}
                                textValue={t(`enterpriseLinks.${id}`)}
                              >
                                {t(`enterpriseLinks.${id}`)}
                              </SelectItem>
                            )}
                          </FormSelect>
                          <FormSelect<{ id: ServerTrust }>
                            label={t("serverTrustLabel")}
                            items={trustOptions}
                            selectedKey={eap.serverTrust}
                            onSelectionChange={(key) => {
                              if (key) {
                                updateEap({ serverTrust: key as ServerTrust });
                              }
                            }}
                            isDisabled={state.kind !== "idle"}
                          >
                            {({ id }) => (
                              <SelectItem
                                id={id}
                                textValue={t(`serverTrusts.${id}`)}
                              >
                                {t(`serverTrusts.${id}`)}
                              </SelectItem>
                            )}
                          </FormSelect>
                          {!serverNameSupported(capabilities) &&
                            eap.serverTrust !== "none" && (
                              <p className="text-xs text-muted-foreground">
                                {t("serverNameUnsupported")}
                              </p>
                            )}
                          {usesServerDomain(eap) &&
                            serverNameSupported(capabilities) && (
                              <FormTextField
                                label={t("serverDomainLabel")}
                                description={t("serverDomainDescription")}
                                value={eap.serverDomain}
                                onChange={(value) =>
                                  updateEap({ serverDomain: value })
                                }
                                isDisabled={state.kind !== "idle"}
                                autoComplete="off"
                              />
                            )}
                          {eap.serverTrust !== "none" && (
                            <>
                              <CheckboxField
                                isSelected={eap.checkCertTime}
                                isDisabled={state.kind !== "idle"}
                                onChange={(selected) =>
                                  updateEap({ checkCertTime: selected })
                                }
                              >
                                {t("checkCertTimeLabel")}
                              </CheckboxField>
                              <p className="text-xs text-muted-foreground">
                                {t("checkCertTimeDescription")}
                              </p>
                              {eap.checkCertTime && (
                                <p className="text-xs text-destructive">
                                  {t("checkCertTimeWarning")}
                                </p>
                              )}
                            </>
                          )}
                          {eap.serverTrust === "none" && (
                            <p className="text-xs text-destructive">
                              {t("serverTrustNoneWarning")}
                            </p>
                          )}
                        </>
                      )}
                      {(needsCaCertificate(eap) ||
                        usesClientCertificate(eap.method) ||
                        usesPac(eap.method)) && (
                        <fieldset className="flex flex-col gap-3">
                          <legend className="text-sm font-medium">
                            {t("credentialsTitle")}
                          </legend>
                          <p className="text-xs text-muted-foreground">
                            {t("credentialsDescription")}
                          </p>
                          {needsCaCertificate(eap) && credentialField("ca")}
                          {usesClientCertificate(eap.method) && (
                            <>
                              {credentialField("client")}
                              {credentialField("key")}
                            </>
                          )}
                          {usesPac(eap.method) && credentialField("pac")}
                        </fieldset>
                      )}
                    </>
                  )}
                </>
              )}

              {running && (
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
                    onChange={setManualCode}
                    autoComplete="off"
                  />
                </div>
              )}

              {state.kind === "reconnect" && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-md border p-3"
                >
                  <p className="text-sm font-medium">{t("reconnectTitle")}</p>
                  <p className="text-sm text-muted-foreground">
                    {state.message ?? t("reconnectDescription")}
                  </p>
                </div>
              )}

              {state.kind === "complete" && (
                <p role="status" className="text-sm">
                  {t("complete", {
                    name: edgeName,
                    userCode: state.userCode,
                  })}
                </p>
              )}
              {state.kind === "failed" && (
                <p role="alert" className="text-sm text-destructive">
                  {state.message}
                </p>
              )}
            </>
          )}

          <DialogFooter>
            <Button variant="outline" onPress={close}>
              {t("close")}
            </Button>
            {state.kind === "idle" &&
              availability !== "unsupported" &&
              availability !== "insecure" && (
                <Button
                  onPress={handleStart}
                  isDisabled={!canStart || cleaningUp || readingFile}
                >
                  {reapproval ? t("reapprovalStart") : t("start")}
                </Button>
              )}
            {state.kind === "manual" && (
              <Button
                onPress={handleManualApprove}
                isDisabled={!manualCode.trim()}
              >
                {t("manualSubmit")}
              </Button>
            )}
            {state.kind === "confirm" && (
              <Button onPress={handleManualApprove}>{t("manualSubmit")}</Button>
            )}
            {state.kind === "reconnect" && (
              <Button onPress={handleReconnectPort}>
                {t("reconnectPort")}
              </Button>
            )}
            {state.kind === "failed" && (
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
