import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { orpc } from "@/lib/orpc";
import {
  ProvisioningStoppedError,
  ProvisioningTimeoutError,
  SerialMessageChannel,
} from "./channel";
import { credentialErrorKey } from "./credentialMessages";
import {
  type CredentialFile,
  type CredentialLimits,
  credentialChunks,
  credentialLimits,
  credentialSizeError,
  linkSupportsTrust,
  methodSupportsLink,
  normalizeEapProfile,
  requiredCredentialKinds,
} from "./eap";
import { provisioningErrorKey } from "./errors";
import {
  type Capabilities,
  type CredentialKind,
  type DeviceAuthorizationMessage,
  type EapProfile,
  encodeCapabilitiesCommand,
  encodeConfigCommand,
  encodeCredentialBegin,
  encodeCredentialChunk,
  encodeCredentialEnd,
  encodeDeviceMessage,
  encodeEapConfigCommand,
  encodeRebootCommand,
  PROVISIONING_BAUD_RATE,
} from "./protocol";
import {
  AUTHORIZATION_POLL_FAILED,
  AUTHORIZATION_RETRY_DELAY_MS,
  AUTHORIZATION_START_RETRIES,
  CAPABILITIES_TIMEOUT_MS,
  DEFAULT_TIMEOUT_MS,
  DeviceReportedError,
  delay,
  type ProvisioningSessionState,
  RECONNECT_DELAY_MS,
  RECONNECT_TIMEOUT_MS,
  RETRYABLE_AUTHORIZATION_START_ERRORS,
  STATUS_RETRY_MS,
  waitForMessage,
} from "./session";
import {
  detectWebSerialAvailability,
  type SerialAvailability,
  SerialPortClosedError,
  type SerialTransport,
  WebSerialTransport,
} from "./transport";
import type { ProvisioningRequest } from "./types";

type Options = {
  eventId: string;
  edgeDeviceId: string;
  reapproval: boolean;
  transport?: SerialTransport;
  timeoutMs?: number;
  /** 切断後にポートを開き直すまでの待ち時間（テストで 0 にする） */
  reconnectDelayMs?: number;
  reconnectTimeoutMs?: number;
  authorizationRetryDelayMs?: number;
  /** Redacts secrets that a device error might echo back. */
  redact?: (message: string) => string;
};

type CredentialFileMap = Partial<Record<CredentialKind, CredentialFile>>;

export function useCameraProvisioning({
  eventId,
  edgeDeviceId,
  reapproval,
  transport: transportProp,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  reconnectDelayMs = RECONNECT_DELAY_MS,
  reconnectTimeoutMs = RECONNECT_TIMEOUT_MS,
  authorizationRetryDelayMs = AUTHORIZATION_RETRY_DELAY_MS,
  redact = (message) => message,
}: Options) {
  const t = useTranslations("Webrtc.cameraProvision");
  const transport = useMemo(
    () => transportProp ?? new WebSerialTransport(),
    [transportProp],
  );
  const [availability, setAvailability] = useState<SerialAvailability | null>(
    null,
  );
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [state, setState] = useState<ProvisioningSessionState>({
    kind: "idle",
  });
  const [cleaningUp, setCleaningUp] = useState(false);
  const channelRef = useRef<SerialMessageChannel | null>(null);
  const runIdRef = useRef(0);
  const portOperationRef = useRef<Promise<unknown> | null>(null);
  const cleanupRef = useRef<Promise<void> | null>(null);

  async function portOperation<T>(operation: () => Promise<T>): Promise<T> {
    const pending = operation();
    portOperationRef.current = pending;
    try {
      return await pending;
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

  const reset = useCallback(() => {
    stop();
    setCapabilities(null);
    setState({ kind: "idle" });
    setAvailability(
      transportProp ? "available" : detectWebSerialAvailability(),
    );
  }, [stop, transportProp]);

  useEffect(() => () => stop(), [stop]);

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

  async function isExpectedCamera(
    channel: SerialMessageChannel,
    deadline: number,
  ): Promise<boolean> {
    for (;;) {
      try {
        await transport.writeLine(encodeDeviceMessage({ type: "status" }));
        const status = await waitForMessage(
          channel,
          "status",
          STATUS_RETRY_MS,
          [AUTHORIZATION_POLL_FAILED, ...RETRYABLE_AUTHORIZATION_START_ERRORS],
        );
        return status.edge_device_id === edgeDeviceId;
      } catch (error) {
        if (
          !(error instanceof ProvisioningTimeoutError) ||
          Date.now() >= deadline
        ) {
          return false;
        }
      }
    }
  }

  async function waitForAuthorizationCode(
    runId: number,
    channel: SerialMessageChannel,
    {
      autoReconnect,
      retryCode = true,
      startRetries = AUTHORIZATION_START_RETRIES,
    }: { autoReconnect: boolean; retryCode?: boolean; startRetries?: number },
  ): Promise<DeviceAuthorizationMessage | null> {
    try {
      return await waitForMessage(channel, "device_authorization", timeoutMs, [
        AUTHORIZATION_POLL_FAILED,
      ]);
    } catch (error) {
      if (runId !== runIdRef.current) return null;
      if (
        error instanceof DeviceReportedError &&
        RETRYABLE_AUTHORIZATION_START_ERRORS.includes(error.message) &&
        startRetries > 0 &&
        transport.isOpen()
      ) {
        await delay(authorizationRetryDelayMs);
        if (runId !== runIdRef.current) return null;
        await transport.writeLine(
          encodeDeviceMessage({ type: "device_authorization" }),
        );
        if (runId !== runIdRef.current) return null;
        return waitForAuthorizationCode(runId, channel, {
          autoReconnect,
          retryCode,
          startRetries: startRetries - 1,
        });
      }
      if (error instanceof ProvisioningTimeoutError) {
        if (retryCode && transport.isOpen()) {
          await transport.writeLine(
            encodeDeviceMessage({ type: "device_authorization" }),
          );
          if (runId !== runIdRef.current) return null;
          return waitForAuthorizationCode(runId, channel, {
            autoReconnect,
            retryCode: false,
            startRetries,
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
    const reconnectDeadline = Date.now() + reconnectTimeoutMs;
    let portReplaced = false;
    for (;;) {
      await delay(reconnectDelayMs);
      if (runId !== runIdRef.current) return null;
      try {
        ({ portReplaced } = await portOperation(() =>
          transport.reopen({ baudRate: PROVISIONING_BAUD_RATE }),
        ));
        break;
      } catch {
        if (runId !== runIdRef.current) return null;
        if (Date.now() >= reconnectDeadline) {
          setState({ kind: "reconnect" });
          return null;
        }
      }
    }
    if (runId !== runIdRef.current) return null;

    channel.restart();
    if (portReplaced) {
      const sameCamera = await isExpectedCamera(channel, reconnectDeadline);
      if (runId !== runIdRef.current) return null;
      if (!sameCamera) {
        await portOperation(() => transport.close());
        if (runId !== runIdRef.current) return null;
        setState({ kind: "reconnect" });
        return null;
      }
    }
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
    files: CredentialFileMap,
    limits: CredentialLimits,
  ) {
    const total = kinds.length;
    for (let index = 0; index < kinds.length; index++) {
      const kind = kinds[index];
      const file = files[kind];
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

      for (const chunk of credentialChunks(file.bytes, limits.chunkMax)) {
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
    request: Extract<ProvisioningRequest, { security: "eap" }>,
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

    const normalizedEap = normalizeEapProfile(request.eap, deviceCapabilities);
    setCapabilities(deviceCapabilities);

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
    const requiredKinds = requiredCredentialKinds(normalizedEap);
    for (const kind of requiredKinds) {
      const file = request.credentials[kind];
      if (!file) continue;
      const sizeError = credentialSizeError(
        kind,
        file.bytes.length,
        deviceLimits,
      );
      if (sizeError) {
        const { key, values } = credentialErrorKey(sizeError, deviceLimits);
        setState({ kind: "failed", message: t(key, values) });
        return;
      }
    }

    const kinds = requiredKinds.filter((kind) => request.credentials[kind]);
    await uploadCredentials(
      runId,
      channel,
      normalizedEap,
      kinds,
      request.credentials,
      deviceLimits,
    );
    if (runId !== runIdRef.current) return;

    setState({ kind: "running", step: "writing" });
    await transport.writeLine(
      encodeEapConfigCommand({
        ...defaults,
        edgeDeviceId,
        wifiSsid: request.wifiSsid,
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
  ) {
    setState({
      kind: "running",
      step: "approving",
      userCode,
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
    });
    const result = await waitForMessage(
      channel,
      "authorization_result",
      timeoutMs,
      [AUTHORIZATION_POLL_FAILED],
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

  async function start(request: ProvisioningRequest) {
    if (cleaningUp || cleanupRef.current || availability !== "available") {
      return;
    }
    const runId = ++runIdRef.current;

    try {
      const channel = await openProvisioningChannel(runId);
      if (!channel) return;
      const defaults = await orpc.camera.provisioningDefaults();
      if (runId !== runIdRef.current) return;

      if (request.security === "eap") {
        await runEapProvisioning(runId, channel, request, defaults);
        return;
      }

      setState({ kind: "running", step: "writing" });
      await transport.writeLine(
        encodeConfigCommand({
          wifiSsid: request.wifiSsid,
          wifiPassword: request.wifiPassword,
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

  async function startReapproval() {
    if (cleaningUp || cleanupRef.current || availability !== "available") {
      return;
    }
    const runId = ++runIdRef.current;
    try {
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
      });
    } catch (error) {
      if (runId !== runIdRef.current) return;
      if (error instanceof ProvisioningStoppedError) return;
      setState({ kind: "failed", message: messageForError(error) });
    }
  }

  async function approve(userCode: string) {
    const code = userCode.trim();
    if (!code) return;
    const channel = channelRef.current;
    if (!channel) {
      setState({ kind: "failed", message: t("notConnected") });
      return;
    }
    const runId = runIdRef.current;
    try {
      await approveAndWait(runId, channel, code);
    } catch (error) {
      if (runId !== runIdRef.current) return;
      if (error instanceof ProvisioningStoppedError) return;
      if (error instanceof ProvisioningTimeoutError) {
        setState({
          kind: "failed",
          message: t("authorizationTimeout"),
          userCode: code,
        });
        return;
      }
      setState({
        kind: "failed",
        message: messageForError(error),
        userCode: code,
      });
    }
  }

  async function reconnect() {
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
      });
    } catch (error) {
      if (runId !== runIdRef.current) return;
      if (error instanceof ProvisioningStoppedError) return;
      setState({ kind: "failed", message: messageForError(error) });
    }
  }

  function retry() {
    stop();
    setState({ kind: "idle" });
    setAvailability(
      transportProp ? "available" : detectWebSerialAvailability(),
    );
  }

  return {
    availability,
    capabilities,
    cleaningUp,
    state,
    start,
    startReapproval,
    approve,
    reconnect,
    retry,
    stop,
    reset,
  };
}
