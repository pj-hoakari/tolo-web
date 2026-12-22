"use client";

import { ReactFlowProvider } from "@xyflow/react";
import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { type GraphKey, saveGraph, useGraph } from "@/features/graph";
import { useGraphViewer } from "../hooks/useGraphViewer";
import { useObservationPointSource } from "../hooks/useObservationPointSource";
import type { GraphData } from "../type";
import { withObservationCoverage } from "../utils/observationCoverage";
import { GraphCanvas } from "./GraphCanvas";
import { GraphLegend } from "./GraphLegend";
import { GraphLoadState } from "./GraphLoadState";
import {
  GraphViewerToolbar,
  type GraphViewerToolbarProps,
} from "./GraphViewerToolbar";
import { ObservationLinkPanel } from "./observation";

const SAVED_STATUS_MS = 3000;

export type GraphViewerHandle = {
  getGraphData: () => GraphData;
};

type GraphViewerProps = GraphKey & {
  /** 編集ページのパス。未指定なら編集への導線を出さない */
  editHref?: string;
};

function GraphViewerInner({
  tenantId,
  eventId,
  initialGraph,
  editHref,
  handleRef,
}: GraphViewerProps & {
  initialGraph: GraphData;
  handleRef?: Ref<GraphViewerHandle>;
}) {
  const { graph, canvas, toolbar, links, getGraphData } =
    useGraphViewer(initialGraph);

  const coveredCanvas = useMemo(
    () => withObservationCoverage(canvas.nodes, canvas.edges),
    [canvas.nodes, canvas.edges],
  );

  const observationPoints = useObservationPointSource({
    eventId,
    graph,
  });

  // 親から ref 経由で紐づけ済みデータを取得できるように
  useImperativeHandle(handleRef, () => ({ getGraphData }), [getGraphData]);

  const [saveStatus, setSaveStatus] =
    useState<GraphViewerToolbarProps["saveStatus"]>("idle");
  useEffect(() => {
    if (saveStatus !== "saved") return;
    const timer = setTimeout(() => setSaveStatus("idle"), SAVED_STATUS_MS);
    return () => clearTimeout(timer);
  }, [saveStatus]);

  const handleSave = async () => {
    setSaveStatus("saving");
    try {
      await saveGraph({ tenantId, eventId }, getGraphData());
      setSaveStatus("saved");
    } catch (error) {
      console.error(error);
      setSaveStatus("failed");
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <GraphViewerToolbar
        {...toolbar}
        editHref={editHref}
        onSave={handleSave}
        saveStatus={saveStatus}
      />
      <GraphLegend
        mode="coverage"
        className="border-b border-border bg-card px-4 py-2"
      />
      <div className="flex min-h-0 flex-1 max-md:flex-col">
        {/* editing を渡さない＝表示専用（移動・接続・削除ができない）キャンバス */}
        <GraphCanvas {...canvas} {...coveredCanvas} />
        <ObservationLinkPanel
          {...links}
          graph={graph}
          observationPoints={observationPoints}
        />
      </div>
    </div>
  );
}

/**
 * グラフの表示専用ビュー。
 * グラフは `@/features/graph` 経由で取得する（取得元は意識しない）。
 * グラフ構造そのものは編集できず、選択したポイント / ルートへ
 * 観測点を紐づける操作だけを行う（構造の編集は `GraphEditor`）。
 */
export function GraphViewer({
  tenantId,
  eventId,
  editHref,
  ref,
}: GraphViewerProps & { ref?: Ref<GraphViewerHandle> }) {
  const loaded = useGraph({ tenantId, eventId });
  if (loaded.status !== "ready") {
    return <GraphLoadState status={loaded.status} onRetry={loaded.refresh} />;
  }
  return (
    <ReactFlowProvider>
      <GraphViewerInner
        tenantId={tenantId}
        eventId={eventId}
        initialGraph={loaded.graph}
        editHref={editHref}
        handleRef={ref}
      />
    </ReactFlowProvider>
  );
}
