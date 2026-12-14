import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  availableEapMethods,
  availableEnterpriseLinks,
  availableServerTrusts,
  createDefaultEapProfile,
  credentialLimits,
  normalizeEapProfile,
  readCredentialFile,
  requiredCredentialKinds,
  serverNameSupported,
} from "./eap";
import {
  type Capabilities,
  CREDENTIAL_KINDS,
  type CredentialKind,
  type EapMethod,
  type EapProfile,
} from "./protocol";
import type {
  CredentialErrors,
  CredentialFiles,
  ProvisioningRequest,
  SecurityMode,
} from "./types";
import {
  canAdvanceStep,
  canStartProvisioning,
  clampStep,
  isLastStep,
  nextStep,
  type ProvisioningInputStepId,
  previousStep,
  type WizardFormValues,
  wizardSteps,
} from "./wizard";

export function useProvisioningForm(capabilities: Capabilities | null) {
  const [securityMode, setSecurityMode] = useState<SecurityMode>("personal");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [eap, setEap] = useState<EapProfile>(createDefaultEapProfile);
  const [credentialFiles, setCredentialFiles] = useState<CredentialFiles>({});
  const [credentialErrors, setCredentialErrors] = useState<CredentialErrors>(
    {},
  );
  const [readingFile, setReadingFile] = useState(false);
  const [step, setStep] = useState<ProvisioningInputStepId>("network");
  const fileReadGenerationRef = useRef(0);

  const limits = useMemo(() => credentialLimits(capabilities), [capabilities]);
  const steps = useMemo(
    () => wizardSteps(securityMode, eap),
    [securityMode, eap],
  );
  const values: WizardFormValues = useMemo(
    () => ({ securityMode, wifiSsid, wifiPassword, eap }),
    [securityMode, wifiSsid, wifiPassword, eap],
  );
  const requiredKinds = useMemo(() => requiredCredentialKinds(eap), [eap]);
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

  useEffect(() => {
    setEap((current) => normalizeEapProfile(current, capabilities));
  }, [capabilities]);

  useEffect(() => {
    setStep((current) => clampStep(steps, current));
  }, [steps]);

  const pruneCredentials = useCallback(
    (keep: (kind: CredentialKind) => boolean) => {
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
    },
    [],
  );

  const reset = useCallback(() => {
    fileReadGenerationRef.current += 1;
    setSecurityMode("personal");
    setWifiSsid("");
    setWifiPassword("");
    setEap(createDefaultEapProfile());
    setCredentialFiles({});
    setCredentialErrors({});
    setReadingFile(false);
    setStep("network");
  }, []);

  const changeSecurityMode = useCallback(
    (mode: SecurityMode) => {
      setSecurityMode(mode);
      setStep("network");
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
      setEap((current) => normalizeEapProfile(current, capabilities));
    },
    [capabilities],
  );

  const changeEapMethod = useCallback(
    (method: EapMethod) => {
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
    },
    [capabilities, pruneCredentials],
  );

  const updateEap = useCallback(
    (patch: Partial<EapProfile>) => {
      setEap((current) =>
        normalizeEapProfile({ ...current, ...patch }, capabilities),
      );
    },
    [capabilities],
  );

  const selectCredential = useCallback(
    async (kind: CredentialKind, file: File) => {
      const generation = fileReadGenerationRef.current;
      setReadingFile(true);
      try {
        const result = await readCredentialFile(kind, file, limits);
        if (generation !== fileReadGenerationRef.current) return;
        if (result.ok) {
          setCredentialFiles((current) => ({
            ...current,
            [kind]: result.file,
          }));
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
        if (generation === fileReadGenerationRef.current) {
          setReadingFile(false);
        }
      }
    },
    [limits],
  );

  const clearCredential = useCallback((kind: CredentialKind) => {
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
  }, []);

  const goNext = useCallback(() => {
    setStep((current) => nextStep(steps, current));
  }, [steps]);

  const goBack = useCallback(() => {
    setStep((current) => previousStep(steps, current));
  }, [steps]);

  const goTo = useCallback((next: ProvisioningInputStepId) => {
    setStep(next);
  }, []);

  const canStart = canStartProvisioning(values) && !readingFile;
  const request: ProvisioningRequest = useMemo(
    () =>
      securityMode === "personal"
        ? { security: "personal", wifiSsid, wifiPassword }
        : { security: "eap", wifiSsid, eap, credentials: credentialFiles },
    [securityMode, wifiSsid, wifiPassword, eap, credentialFiles],
  );

  return {
    securityMode,
    wifiSsid,
    wifiPassword,
    eap,
    credentialFiles,
    credentialErrors,
    readingFile,
    step,
    steps,
    isLast: isLastStep(steps, step),
    canStart,
    canAdvance: canAdvanceStep(step, values),
    requiredKinds,
    limits,
    serverNameSupported: serverNameSupported(capabilities),
    methodOptions,
    linkOptions,
    trustOptions,
    request,
    setWifiSsid,
    setWifiPassword,
    changeSecurityMode,
    changeEapMethod,
    updateEap,
    selectCredential,
    clearCredential,
    reset,
    goNext,
    goBack,
    goTo,
  };
}

export type ProvisioningForm = ReturnType<typeof useProvisioningForm>;
