"use client";

import { CircleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { useStaffStorageScope } from "@/components/pwa/staff-storage-provider";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DetectionLineCreationModeToggle } from "@/features/tenant/detection/components/DetectionLineActions";
import {
  createDetectionStores,
  selectCountingLines,
  useDetectionStores,
} from "@/features/tenant/detection/stores/detectionStore";
import { BroadcastIndicator } from "@/features/tenant/webrtc/components/BroadcastIndicator";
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
import type { BurstTurn } from "../utils/burstTurn";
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
  const format = useFormatter();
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
  const [burstTurns, setBurstTurns] = useState<Record<string, BurstTurn>>({});
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const lineCanvasRef = useRef<HTMLCanvasElement>(null);

  const { active, edgeId, sendDetectionFrame } = useVideoSender({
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
    ? selectedCountingLines
        .filter(
          (line) =>
            line.observationPointId === null ||
            !knownPointIds.has(line.observationPointId),
        )
        .map((line) => line.name || line.id)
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
        if (current?.phase === phase && current.error === error) {
          return previous;
        }
        return { ...previous, [key]: { phase, error } };
      });
    },
    [t],
  );

  const handleBurstTurn = useCallback((key: string, turn: BurstTurn) => {
    setBurstTurns((previous) => ({ ...previous, [key]: turn }));
  }, []);

  useEffect(() => {
    if (status === "detecting") {
      return;
    }
    setCameraPhases((previous) =>
      Object.keys(previous).length === 0 ? previous : {},
    );
    setBurstTurns((previous) =>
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
    onBurstTurn: handleBurstTurn,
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

  const cameraErrors =
    effectiveMode === "esp"
      ? sourceStates.filter((state) => state.status === "error")
      : [];
  const cameraErrorKeys = new Set(cameraErrors.map((state) => state.key));

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <ObservationLockButton />
      {unregistered && (
        <Alert variant="destructive" className="w-auto">
          <CircleAlert aria-hidden />
          <AlertTitle>{t("unregistered")}</AlertTitle>
        </Alert>
      )}
      {canReport && unlinkedTargets.length > 0 && (
        <Alert variant="destructive" role="status" className="w-auto">
          <CircleAlert aria-hidden />
          <AlertTitle>
            {t("unlinkedTargets", { targets: unlinkedTargets.join(", ") })}
          </AlertTitle>
        </Alert>
      )}
      {canReport && (
        <MeasurementRecordPanel eventId={eventId} edgeDeviceId={edgeDeviceId} />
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
      {status === "detecting" && (
        <div className="flex w-full max-w-3xl justify-end">
          <DetectionLineCreationModeToggle
            viewStateStore={selectedViewStateStore}
          />
        </div>
      )}
      {DEV_VIDEO_SOURCE_ENABLED && (
        <DevVideoSourcePanel
          status={status}
          onSourceChange={handleSourceChange}
          espEdgeId={cameras[0]?.edgeDeviceId}
          localSourcesDisabled={hasLinkedCameras}
        />
      )}
      <CameraSourceSelector
        mode={effectiveMode}
        loading={camerasStatus === "loading"}
        failed={cameraListFailed}
      />
      {!cameraListFailed &&
        (effectiveMode === "local" ? (
          <CrowdDetectionControls
            status={status}
            onStart={start}
            onStop={stop}
            disabled={camerasStatus === "loading"}
          />
        ) : status === "error" ? (
          <Button type="button" variant="secondary" size="sm" onPress={start}>
            {tControls("retry")}
          </Button>
        ) : null)}
      {effectiveMode === "esp" && cameras.length > 0 && (
        <Tabs
          selectedKey={selectedKey ?? undefined}
          onSelectionChange={(key) => selectSource(String(key))}
          className="w-full max-w-3xl"
        >
          <TabsList className="w-full justify-start overflow-x-auto">
            {cameras.map((camera) => {
              const loop = cameraPhases[camera.edgeDeviceId];
              const turn = burstTurns[camera.edgeDeviceId];
              const name = camera.name || camera.edgeDeviceId;
              const statusKey = resolveCameraStatusKey({
                phase: loop?.phase,
                stale:
                  loop?.phase === "stale" ||
                  freshness.get(camera.edgeDeviceId) === false,
                hasError:
                  status === "error" ||
                  Boolean(loop?.error) ||
                  cameraErrorKeys.has(camera.edgeDeviceId),
                lastOutcome: turn?.outcome,
              });
              const statusText = tCameraStatus(statusKey);
              const peopleText =
                turn && turn.outcome !== "empty"
                  ? tCameraStatus("people", {
                      people: format.number(turn.meanPeople, {
                        maximumFractionDigits: 1,
                      }),
                    })
                  : null;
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
                    {statusText}
                  </span>
                  {peopleText && (
                    <span className="text-xs font-normal text-muted-foreground tabular-nums">
                      {peopleText}
                    </span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      )}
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
      <CrowdDetectionView
        videoSource={videoSource}
        status={status}
        error={connectionAuthorizationError ? null : error}
        videoRef={videoRef}
        overlayCanvasRef={overlayCanvasRef}
        lineCanvasRef={lineCanvasRef}
        settingsStore={selectedSettingsStore}
        resultStore={resultStore}
        viewStateStore={selectedViewStateStore}
        showDetectionStatus={effectiveMode !== "esp"}
        observationPoints={lineObservationPoints}
      />
      <BroadcastIndicator active={active} edgeId={edgeId} />
    </div>
  );
}

function CameraSourceSelector({
  mode,
  loading,
  failed,
}: {
  mode: SourceMode | null;
  loading: boolean;
  failed: boolean;
}) {
  const t = useTranslations("Observation.cameraSource");
  const description = loading
    ? t("loading")
    : mode === "esp"
      ? t("espAvailable")
      : mode === "local"
        ? t("localAvailable")
        : null;

  return (
    <div className="flex w-full max-w-3xl flex-col gap-2">
      <span className="text-sm font-medium">{t("label")}</span>
      <ToggleGroup
        aria-label={t("label")}
        selectionMode="single"
        selectedKeys={mode ? [mode] : []}
        onSelectionChange={() => {}}
        className="w-full justify-start"
      >
        <ToggleGroupItem
          id="esp"
          aria-label={t("esp")}
          isDisabled={mode !== "esp"}
          className="h-auto min-h-9 min-w-0 flex-1 shrink justify-start py-1.5 whitespace-normal"
        >
          <span className="flex flex-col items-start gap-0.5">
            <span>{t("esp")}</span>
            {!loading && !failed && mode !== "esp" && (
              <span className="text-xs font-normal text-muted-foreground">
                {t("espUnavailable")}
              </span>
            )}
          </span>
        </ToggleGroupItem>
        <ToggleGroupItem
          id="local"
          aria-label={t("local")}
          isDisabled={mode !== "local"}
          className="h-auto min-h-9 min-w-0 flex-1 shrink justify-start py-1.5 whitespace-normal"
        >
          <span className="flex flex-col items-start gap-0.5">
            <span>{t("local")}</span>
            {!loading && !failed && mode === "esp" && (
              <span className="text-xs font-normal text-muted-foreground">
                {t("localUnavailable")}
              </span>
            )}
          </span>
        </ToggleGroupItem>
      </ToggleGroup>
      {!failed && description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
