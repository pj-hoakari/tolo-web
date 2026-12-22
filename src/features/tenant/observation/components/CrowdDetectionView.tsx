import { CircleAlert } from "lucide-react";
import { memo, type RefObject } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import type { LineObservationPoints } from "@/features/tenant/detection/components/DetectionLineActions";
import { DetectionLineCountList } from "@/features/tenant/detection/components/DetectionLineCountList";
import { DetectionSettingsPanel } from "@/features/tenant/detection/components/DetectionSettingsPanel";
import type {
  DetectionResultStore,
  DetectionSettingsStore,
  DetectionViewStateStore,
} from "@/features/tenant/detection/stores/detectionStore";
import type { DetectCrowdStatus } from "../hooks/useDetectCrowd";
import type { VideoSourceDescriptor } from "../utils/videoSource";
import { DetectionStatusPanel } from "./DetectionStatusPanel";
import { DetectionVideoStage } from "./DetectionVideoStage";

export type CrowdDetectionViewProps = {
  videoSource: VideoSourceDescriptor | null;
  status: DetectCrowdStatus;
  error: string | null;
  videoRef: RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  lineCanvasRef?: RefObject<HTMLCanvasElement | null>;
  settingsStore: DetectionSettingsStore;
  resultStore: DetectionResultStore;
  viewStateStore: DetectionViewStateStore;
  statusPanel?: "full" | "metrics" | "none";
  observationPoints?: LineObservationPoints;
};

/**
 * 検出画面の組み立て
 */
function CrowdDetectionViewComponent({
  videoSource,
  status,
  error,
  videoRef,
  overlayCanvasRef,
  lineCanvasRef,
  settingsStore,
  resultStore,
  viewStateStore,
  statusPanel = "full",
  observationPoints,
}: CrowdDetectionViewProps) {
  return (
    <div className="flex w-full flex-col items-center gap-2">
      <DetectionVideoStage
        videoSource={videoSource}
        status={status}
        videoRef={videoRef}
        overlayCanvasRef={overlayCanvasRef}
        lineCanvasRef={lineCanvasRef}
        settingsStore={settingsStore}
        viewStateStore={viewStateStore}
      />
      <DetectionLineCountList
        settingsStore={settingsStore}
        resultStore={resultStore}
        viewStateStore={viewStateStore}
        observationPoints={observationPoints?.points}
      />
      {statusPanel !== "none" && (
        <DetectionStatusPanel
          status={status}
          resultStore={resultStore}
          showDetectionStatus={statusPanel === "full"}
        />
      )}
      <DetectionSettingsPanel
        settingsStore={settingsStore}
        viewStateStore={viewStateStore}
        resultStore={resultStore}
        showLineCreationModeToggle={false}
        observationPoints={observationPoints}
      />
      {status === "error" && error && (
        <Alert variant="destructive" className="w-auto">
          <CircleAlert aria-hidden />
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      )}
    </div>
  );
}

export const CrowdDetectionView = memo(CrowdDetectionViewComponent);
