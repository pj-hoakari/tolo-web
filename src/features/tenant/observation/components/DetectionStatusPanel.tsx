import { useTranslations } from "next-intl";
import { memo } from "react";
import { useStore } from "zustand";
import {
  type DetectionResultStore,
  selectMetrics,
} from "@/features/tenant/detection/stores/detectionStore";
import type { DetectCrowdStatus } from "../hooks/useDetectCrowd";

export type DetectionStatusPanelProps = {
  status: DetectCrowdStatus;
  resultStore: DetectionResultStore;
  /** ESP モードではタブが検出状態を示すため、状態行を隠せる。 */
  showDetectionStatus?: boolean;
  people?: number | null;
};

function DetectionStatusPanelComponent({
  status,
  resultStore,
  showDetectionStatus = true,
  people,
}: DetectionStatusPanelProps) {
  const metrics = useStore(resultStore, selectMetrics);
  const t = useTranslations("Observation.status");
  const count = people === undefined ? metrics.trackedCount : people;

  return (
    <section className="grid w-full max-w-3xl grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-x-4 gap-y-1 rounded border border-border px-4 py-3">
      {showDetectionStatus && <p>{t("detection", { status: t(status) })}</p>}
      <p className="tabular-nums">
        {t("peopleCount", { count: count ?? "-" })}
      </p>
    </section>
  );
}

export const DetectionStatusPanel = memo(DetectionStatusPanelComponent);
