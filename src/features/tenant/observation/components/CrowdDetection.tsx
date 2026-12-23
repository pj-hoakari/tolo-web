"use client";

import { CircleAlert, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { useStaffStorageScope } from "@/components/pwa/staff-storage-provider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DetectionLineCreationModeToggle } from "@/features/tenant/detection/components/DetectionLineActions";
import {
  createDetectionStores,
  selectCountingLines,
  useDetectionStores,
} from "@/features/tenant/detection/stores/detectionStore";
import { useFirebaseConfig } from "@/features/tenant/webrtc/components/FirebaseConfigProvider";
import { useVideoSender } from "@/features/tenant/webrtc/hooks/useVideoSender";
import { clearCameraConnectionAutoStart } from "@/features/tenant/webrtc/utils/cameraConnection";
import { orpc } from "@/lib/orpc";
import { scopeStaffStorageKey } from "@/lib/pwa/staff-storage";
import { cn } from "@/lib/utils";
import { useCrowdDetectionLoop } from "../hooks/useCrowdDetectionLoop";
import { useCrowdVideoSources } from "../hooks/useCrowdVideoSources";
import { useEdgeDeviceObservationPoints } from "../hooks/useEdgeDeviceObservationPoints";
import { useEspCameraAutoStart } from "../hooks/useEspCameraAutoStart";
import { useMultiCameraDetectionLoop } from "../hooks/useMultiCameraDetectionLoop";
import { useObservationPageCameras } from "../hooks/useObservationPageCameras";
import {
  type ObservationReportingCamera,
  useObservationReporting,
} from "../hooks/useObservationReporting";
import {
  selectCameraSettingsStore,
  selectCameraViewStateStore,
} from "../utils/cameraDetectionSettings";
import type { CameraCyclePhase } from "../utils/cameraScheduler";
import type { CameraSourceSpec } from "../utils/cameraSources";
import {
  CAMERA_STATUS_DOT_CLASS,
  resolveCameraStatusKey,
} from "../utils/cameraStatus";
import { createEspCameraVideoSource } from "../utils/espVideoSource";
import { createMockCameraVideoSource } from "../utils/mockVideoSource";
import {
  detectionSettingsStorageKey,
  persistDetectionSettings,
} from "../utils/persistedDetectionSettings";
import {
  type CrowdVideoSourceFactory,
  createCameraVideoSource,
} from "../utils/videoSource";
import { CameraConnectionAuthorizationNotice } from "./CameraConnectionAuthorizationNotice";
import { CrowdDetectionControls } from "./CrowdDetectionControls";
import { CrowdDetectionView } from "./CrowdDetectionView";
import { DevVideoSourcePanel } from "./DevVideoSourcePanel";
import { MeasurementRecordPanel } from "./MeasurementRecordPanel";
import { ObservationLockButton } from "./ObservationSoftLock";

const DEV_VIDEO_SOURCE_ENABLED = process.env.NODE_ENV === "development";
const API_MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";
const LOCAL_SOURCE_KEY = "local-camera";

export type CrowdDetectionProps = {
  canReport: boolean;
  tenantId: string;
  eventId: string;
  edgeDeviceId: string;
  /** 指定すると、委任されたカメラの中からこのカメラを初期選択にする */
  requestedCameraId?: string;
};

type SourceMode = "esp" | "local";

export function CrowdDetection({
  canReport,
  tenantId,
  eventId,
  edgeDeviceId,
  requestedCameraId,
}: CrowdDetectionProps) {
  const t = useTranslations("Observation.errors");
  const tControls = useTranslations("Observation.controls");
  const tCameraStatus = useTranslations("Observation.cameraStatus");
  const tLines = useTranslations("Detection.lines");
  const firebaseConfig = useFirebaseConfig();
  const storageScope = useStaffStorageScope();

  const {
    cameras,
    hasLinkedCameras,
    initialCameraId,
    status: camerasStatus,
    cameraConnectionError: cameraListConnectionError,
    retry: retryCameraList,
  } = useObservationPageCameras({
    eventId,
    pageEdgeDeviceId: edgeDeviceId,
    requestedCameraId,
  });

  const [devSourceFactory, setDevSourceFactory] =
    useState<CrowdVideoSourceFactory>(() => createCameraVideoSource);

  const effectiveMode: SourceMode | null =
    camerasStatus === "ready" ? (hasLinkedCameras ? "esp" : "local") : null;
  const cameraListFailed =
    camerasStatus === "error" ||
    (hasLinkedCameras &&
      cameras.length === 0 &&
      cameraListConnectionError !== null);

  const sourceErrorRef = useRef<(key: string, cause: unknown) => void>(
    () => {},
  );
  const sourceSpecs = useMemo<CameraSourceSpec[]>(() => {
    if (cameraListFailed || effectiveMode === null) return [];
    if (effectiveMode === "local") {
      return [
        { cameraEdgeId: LOCAL_SOURCE_KEY, createSource: devSourceFactory },
      ];
    }
    return cameras.map((camera) => {
      const label = camera.name || camera.edgeDeviceId;
      return {
        cameraEdgeId: camera.edgeDeviceId,
        createSource: API_MOCKING_ENABLED
          ? () =>
              createMockCameraVideoSource({
                label,
                requestConnection: () =>
                  orpc.signaling.requestCameraConnection({
                    eventId,
                    pageEdgeDeviceId: edgeDeviceId,
                    cameraEdgeId: camera.edgeDeviceId,
                  }),
              })
          : () =>
              createEspCameraVideoSource({
                tenantId,
                eventId,
                edgeDeviceId: camera.edgeDeviceId,
                firebaseConfig,
                label,
                onError: (cause) =>
                  sourceErrorRef.current(camera.edgeDeviceId, cause),
                requestConnection: () =>
                  orpc.signaling.requestCameraConnection({
                    eventId,
                    pageEdgeDeviceId: edgeDeviceId,
                    cameraEdgeId: camera.edgeDeviceId,
                  }),
              }),
      };
    });
  }, [
    effectiveMode,
    cameraListFailed,
    cameras,
    devSourceFactory,
    tenantId,
    eventId,
    edgeDeviceId,
    firebaseConfig,
  ]);

  const { settingsStore, resultStore, viewStateStore } = useDetectionStores();
  const cameraKeys = useMemo(
    () => sourceSpecs.map((spec) => spec.cameraEdgeId),
    [sourceSpecs],
  );
  const espCameraKeys = useMemo(
    () => (effectiveMode === "esp" ? cameraKeys : []),
    [effectiveMode, cameraKeys],
  );
  // A different observation page must not reuse the previous page's stores.
  // biome-ignore lint/correctness/useExhaustiveDependencies: page identity defines the registry lifetime.
  const cameraStores = useMemo(
    () => new Map<string, ReturnType<typeof createDetectionStores>>(),
    [eventId, edgeDeviceId],
  );
  const cameraKeySignature = JSON.stringify(cameraKeys);
  const espKeySignature = JSON.stringify(espCameraKeys);
  const {
    settingsStores: cameraSettingsStores,
    viewStateStores: cameraViewStateStores,
    resultStores: cameraResultStores,
  } = useMemo(() => {
    const keys: string[] = JSON.parse(cameraKeySignature);
    const espKeys = new Set<string>(JSON.parse(espKeySignature));
    const settingsStores = new Map();
    const viewStateStores = new Map();
    const resultStores = new Map();
    for (const key of keys) {
      let stores = cameraStores.get(key);
      if (!stores) {
        stores = createDetectionStores();
        cameraStores.set(key, stores);
      }
      if (espKeys.has(key)) {
        settingsStores.set(key, stores.settingsStore);
        viewStateStores.set(key, stores.viewStateStore);
      }
      resultStores.set(key, stores.resultStore);
    }
    return { settingsStores, viewStateStores, resultStores };
  }, [cameraKeySignature, espKeySignature, cameraStores]);

  useEffect(
    () =>
      persistDetectionSettings(
        settingsStore,
        scopeStaffStorageKey(
          detectionSettingsStorageKey(eventId, edgeDeviceId, LOCAL_SOURCE_KEY),
          storageScope,
        ),
      ),
    [settingsStore, eventId, edgeDeviceId, storageScope],
  );

  useEffect(() => {
    const stops = [...cameraSettingsStores].map(([key, store]) =>
      persistDetectionSettings(
        store,
        scopeStaffStorageKey(
          detectionSettingsStorageKey(eventId, edgeDeviceId, key),
          storageScope,
        ),
      ),
    );
    return () => {
      for (const stop of stops) stop();
    };
  }, [cameraSettingsStores, eventId, edgeDeviceId, storageScope]);

  const {
    videoSource,
    videoSources,
    freshness,
    isFresh,
    status,
    error,
    cameraConnectionError: videoConnectionError,
    sourceStates,
    reportSourceError,
    retryCamera,
    selectedKey,
    selectSource,
    start,
    stop,
  } = useCrowdVideoSources(
    sourceSpecs,
    effectiveMode === "esp" ? initialCameraId : LOCAL_SOURCE_KEY,
  );

  useEffect(() => {
    sourceErrorRef.current = reportSourceError;
  }, [reportSourceError]);

  const connectionAuthorizationError =
    cameraListConnectionError?.code === "CONNECTION_AUTHORIZATION_REQUIRED"
      ? cameraListConnectionError
      : videoConnectionError?.code === "CONNECTION_AUTHORIZATION_REQUIRED"
        ? videoConnectionError
        : null;

  useEffect(() => {
    if (status === "detecting" && !connectionAuthorizationError) {
      clearCameraConnectionAutoStart({
        eventId,
        pageEdgeDeviceId: edgeDeviceId,
      });
    }
  }, [status, connectionAuthorizationError, eventId, edgeDeviceId]);

  useEspCameraAutoStart({
    enabled: effectiveMode === "esp" && !cameraListFailed,
    cameraIds: espCameraKeys,
    start,
  });

  const selectedSettingsStore = selectCameraSettingsStore(
    selectedKey,
    cameraSettingsStores,
    settingsStore,
  );
  const selectedViewStateStore = selectCameraViewStateStore(
    selectedKey,
    cameraViewStateStores,
    viewStateStore,
  );

  const [broadcastStream, setBroadcastStream] = useState<MediaStream | null>(
    null,
  );
  const [cameraPhases, setCameraPhases] = useState<
    Record<string, { phase: CameraCyclePhase; error: string | null }>
  >({});
  const [burstPeople, setBurstPeople] = useState<Record<string, number | null>>(
    {},
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const lineCanvasRef = useRef<HTMLCanvasElement>(null);

  const { edgeId, sendDetectionFrame } = useVideoSender({
    tenantId,
    eventId,
    edgeDeviceId,
    stream: canReport && !API_MOCKING_ENABLED ? broadcastStream : null,
    settingsStore: selectedSettingsStore,
  });

  const reportingCameras = useMemo<
    ObservationReportingCamera[] | undefined
  >(() => {
    if (effectiveMode !== "esp") {
      return undefined;
    }
    return cameras.flatMap((camera) => {
      const cameraResultStore = cameraResultStores.get(camera.edgeDeviceId);
      const cameraSettingsStore = cameraSettingsStores.get(camera.edgeDeviceId);
      if (!cameraResultStore || !cameraSettingsStore) {
        return [];
      }
      return [
        {
          key: camera.edgeDeviceId,
          settingsStore: cameraSettingsStore,
          resultStore: cameraResultStore,
        },
      ];
    });
  }, [effectiveMode, cameras, cameraResultStores, cameraSettingsStores]);

  const observationPoints = useEdgeDeviceObservationPoints({
    enabled: canReport,
    eventId,
    edgeDeviceId,
  });
  const knownPointIds = useMemo(
    () =>
      observationPoints.points
        ? new Set(observationPoints.points.map((p) => p.observationPointId))
        : null,
    [observationPoints.points],
  );
  const reporting = useObservationReporting({
    enabled: canReport && !observationPoints.unregistered,
    eventId,
    edgeDeviceId,
    listening: API_MOCKING_ENABLED || edgeId !== null,
    status,
    settingsStore,
    resultStore,
    cameras: reportingCameras,
    observationPoints: observationPoints.points,
    isFresh,
  });
  const unregistered = observationPoints.unregistered || reporting.unregistered;
  const { points: loadedPoints, add: addObservationPoint } = observationPoints;
  const lineObservationPoints = useMemo(
    () =>
      loadedPoints
        ? { points: loadedPoints, add: addObservationPoint }
        : undefined,
    [loadedPoints, addObservationPoint],
  );

  const selectedCountingLines = useStore(
    selectedSettingsStore,
    selectCountingLines,
  );
  const unlinkedTargets = knownPointIds
    ? selectedCountingLines.flatMap((line, index) =>
        line.observationPointId !== null &&
        knownPointIds.has(line.observationPointId)
          ? []
          : [line.name || tLines("defaultName", { index: index + 1 })],
      )
    : [];

  const handleCameraPhase = useCallback(
    (key: string, phase: CameraCyclePhase, cause?: unknown) => {
      const error =
        phase === "error"
          ? cause instanceof Error
            ? cause.message
            : t("detection")
          : null;
      setCameraPhases((previous) => {
        const current = previous[key];
        if (
          phase === "capturing" ||
          (phase === "inferring" && current?.phase === "error")
        ) {
          return previous;
        }
        if (current?.phase === phase && current.error === error) {
          return previous;
        }
        return { ...previous, [key]: { phase, error } };
      });
    },
    [t],
  );

  const handleBurstPeople = useCallback(
    (key: string, meanPeople: number | null) => {
      const people = meanPeople === null ? null : Math.round(meanPeople);
      setBurstPeople((previous) =>
        previous[key] === people ? previous : { ...previous, [key]: people },
      );
    },
    [],
  );

  useEffect(() => {
    if (status === "detecting") {
      return;
    }
    setCameraPhases((previous) =>
      Object.keys(previous).length === 0 ? previous : {},
    );
    setBurstPeople((previous) =>
      Object.keys(previous).length === 0 ? previous : {},
    );
  }, [status]);

  useMultiCameraDetectionLoop({
    sources: effectiveMode === "esp" ? videoSources : new Map(),
    selectedKey,
    isFresh,
    overlayCanvasRef,
    lineCanvasRef,
    status,
    settingsStore,
    viewStateStore,
    resultStore,
    cameraSettingsStores,
    cameraViewStateStores,
    cameraResultStores,
    onCameraPhase: handleCameraPhase,
    onBurstPeople: handleBurstPeople,
    onBroadcastStreamChange: setBroadcastStream,
    onDetectionFrame: sendDetectionFrame,
  });

  useCrowdDetectionLoop({
    videoRef,
    overlayCanvasRef,
    lineCanvasRef,
    status: effectiveMode === "local" ? status : "idle",
    settingsStore: selectedSettingsStore,
    viewStateStore: selectedViewStateStore,
    resultStore,
    knownPointIds,
    onBroadcastStreamChange: setBroadcastStream,
    onDetectionFrame: sendDetectionFrame,
    onDetectionError: (cause) =>
      handleCameraPhase(selectedKey ?? LOCAL_SOURCE_KEY, "error", cause),
  });

  const handleSourceChange = useCallback(
    (factory: CrowdVideoSourceFactory) => {
      if (hasLinkedCameras) return;
      setDevSourceFactory(() => factory);
    },
    [hasLinkedCameras],
  );

  const selectedIsBurst =
    videoSource?.kind === "stream" && videoSource.burst !== undefined;
  const cameraErrors =
    effectiveMode === "esp"
      ? sourceStates.filter((state) => state.status === "error")
      : [];
  const cameraErrorKeys = new Set(cameraErrors.map((state) => state.key));
  const cameraStatusKey = (key: string) =>
    resolveCameraStatusKey({
      phase: cameraPhases[key]?.phase,
      stale: freshness.get(key) === false,
      hasError: status === "error" || cameraErrorKeys.has(key),
    });
  const cameraPeople = (key: string) =>
    cameraStatusKey(key) === "observing" ? burstPeople[key] : null;
  const selectedPeople =
    effectiveMode !== "esp" || !selectedKey
      ? undefined
      : selectedIsBurst || cameraStatusKey(selectedKey) !== "observing"
        ? (cameraPeople(selectedKey) ?? null)
        : undefined;

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <ObservationLockButton />
      {unregistered && (
        <Alert variant="destructive" className="w-auto">
          <CircleAlert aria-hidden />
          <AlertTitle>{t("unregistered")}</AlertTitle>
        </Alert>
      )}
      {cameraListConnectionError?.cameraEdgeDeviceId && (
        <Alert variant="destructive" className="w-auto">
          <CircleAlert aria-hidden />
          <AlertTitle>
            {t("cameraSource", {
              camera: cameraListConnectionError.cameraEdgeDeviceId,
              error: t("connectionAuthorizationMachine"),
            })}
          </AlertTitle>
        </Alert>
      )}
      <CameraConnectionAuthorizationNotice
        error={
          cameraListConnectionError?.cameraEdgeDeviceId
            ? videoConnectionError?.code === "CONNECTION_AUTHORIZATION_REQUIRED"
              ? videoConnectionError
              : null
            : connectionAuthorizationError
        }
        eventId={eventId}
        pageEdgeDeviceId={edgeDeviceId}
      />
      {cameraListFailed && !connectionAuthorizationError && (
        <Alert variant="destructive" className="w-auto max-w-3xl">
          <CircleAlert aria-hidden />
          <AlertTitle>{t("videoSource")}</AlertTitle>
          <div className="col-start-2 mt-2 flex justify-end">
            <Button size="sm" onPress={retryCameraList}>
              {tControls("retry")}
            </Button>
          </div>
        </Alert>
      )}
      {DEV_VIDEO_SOURCE_ENABLED && (
        <DevVideoSourcePanel
          status={status}
          onSourceChange={handleSourceChange}
          espEdgeId={cameras[0]?.edgeDeviceId}
          localSourcesDisabled={hasLinkedCameras}
        />
      )}
      {!cameraListFailed && (
        <>
          <div className="flex min-h-11 w-full max-w-3xl items-center">
            <CameraSourceNotice
              mode={effectiveMode}
              loading={camerasStatus === "loading"}
            />
            {effectiveMode === "esp" && cameras.length > 0 && (
              <Tabs
                selectedKey={selectedKey ?? undefined}
                onSelectionChange={(key) => selectSource(String(key))}
                className="w-full max-w-3xl"
              >
                <TabsList className="w-full justify-start overflow-x-auto">
                  {cameras.map((camera) => {
                    const people = cameraPeople(camera.edgeDeviceId);
                    const name = camera.name || camera.edgeDeviceId;
                    const statusKey = cameraStatusKey(camera.edgeDeviceId);
                    const statusText = tCameraStatus(statusKey);
                    const peopleText =
                      people == null
                        ? null
                        : tCameraStatus("people", { people });
                    return (
                      <TabsTrigger
                        key={camera.edgeDeviceId}
                        id={camera.edgeDeviceId}
                        aria-label={
                          peopleText
                            ? tCameraStatus("labelWithPeople", {
                                camera: name,
                                status: statusText,
                                people: peopleText,
                              })
                            : tCameraStatus("label", {
                                camera: name,
                                status: statusText,
                              })
                        }
                        className="shrink-0 items-center gap-2"
                      >
                        <span>{name}</span>
                        <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "size-2 shrink-0 rounded-full",
                              CAMERA_STATUS_DOT_CLASS[statusKey],
                            )}
                          />
                          <span className="min-w-[4em] text-left">
                            {statusText}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "flex items-center gap-1 text-xs font-normal text-muted-foreground",
                            people === undefined && "invisible",
                          )}
                        >
                          <Users aria-hidden="true" className="size-3.5" />
                          <span className="min-w-[3ch] text-left tabular-nums">
                            {people ?? "-"}
                          </span>
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </Tabs>
            )}
          </div>
          <div className="flex min-h-11 w-full max-w-3xl flex-wrap items-center justify-between gap-2">
            {effectiveMode === "local" ? (
              <CrowdDetectionControls
                status={status}
                onStart={start}
                onStop={stop}
                disabled={camerasStatus === "loading"}
              />
            ) : status === "error" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onPress={start}
              >
                {tControls("retry")}
              </Button>
            ) : null}
            {status === "detecting" && (
              <div className="ml-auto max-sm:w-full">
                <DetectionLineCreationModeToggle
                  viewStateStore={selectedViewStateStore}
                />
              </div>
            )}
          </div>
        </>
      )}
      <CrowdDetectionView
        videoSource={videoSource}
        status={status}
        error={
          connectionAuthorizationError ||
          cameraErrors.some((state) => state.error === error)
            ? null
            : error
        }
        videoRef={videoRef}
        overlayCanvasRef={overlayCanvasRef}
        lineCanvasRef={lineCanvasRef}
        settingsStore={selectedSettingsStore}
        resultStore={resultStore}
        viewStateStore={selectedViewStateStore}
        mode={effectiveMode === "local" ? "local" : "esp"}
        people={selectedPeople}
        notices={
          <>
            {cameraErrors.map((state) => {
              const camera = cameras.find(
                (entry) => entry.edgeDeviceId === state.key,
              );
              return (
                <Alert
                  key={state.key}
                  variant="destructive"
                  className="w-auto max-w-3xl"
                >
                  <CircleAlert aria-hidden />
                  <AlertTitle>
                    {t("cameraSource", {
                      camera: camera?.name || state.key,
                      error: state.error ?? "",
                    })}
                  </AlertTitle>
                  <div className="col-start-2 mt-2 flex justify-end">
                    <Button size="sm" onPress={() => retryCamera(state.key)}>
                      {tControls("retryCamera", {
                        camera: camera?.name || state.key,
                      })}
                    </Button>
                  </div>
                </Alert>
              );
            })}
            {canReport && unlinkedTargets.length > 0 && (
              <Alert
                variant="destructive"
                role="status"
                className="w-auto max-w-3xl"
              >
                <CircleAlert aria-hidden />
                <AlertTitle>
                  {t("unlinkedTargets", {
                    targets: unlinkedTargets.join(", "),
                  })}
                </AlertTitle>
                <AlertDescription>
                  {t("unlinkedTargetsHint", {
                    newPoint: tLines("newPointLabel"),
                    addPoint: tLines("addPoint"),
                    pointLabel: tLines("pointLabel"),
                    deleteLine: tLines("deleteSelected"),
                  })}
                </AlertDescription>
              </Alert>
            )}
          </>
        }
        observationPoints={lineObservationPoints}
      />
      {canReport && (
        <MeasurementRecordPanel eventId={eventId} edgeDeviceId={edgeDeviceId} />
      )}
    </div>
  );
}

function CameraSourceNotice({
  mode,
  loading,
}: {
  mode: SourceMode | null;
  loading: boolean;
}) {
  const t = useTranslations("Observation.cameraSource");
  if (loading) {
    return (
      <p className="w-full max-w-3xl text-sm text-muted-foreground">
        {t("loading")}
      </p>
    );
  }
  if (mode !== "local") {
    return null;
  }
  return (
    <div className="flex w-full max-w-3xl flex-col gap-0.5 text-sm">
      <p className="font-medium">{t("current", { source: t("local") })}</p>
      <p className="text-muted-foreground">{t("espUnavailable")}</p>
    </div>
  );
}
