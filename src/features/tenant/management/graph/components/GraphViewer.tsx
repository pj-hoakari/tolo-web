"use client";

import { ReactFlowProvider } from "@xyflow/react";
import { CircleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import {
  fetchGraphMeta,
  type GraphKey,
  GraphPlacementError,
  saveObservationPointLinks,
  useGraph,
  useGraphMeta,
} from "@/features/graph";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { useGraphViewer } from "../hooks/useGraphViewer";
import { useObservationPointSource } from "../hooks/useObservationPointSource";
import type { GraphData } from "../type";
import { withObservationCoverage } from "../utils/observationCoverage";
import {
  changedObservationPointLinks,
  linkableElementLabel,
  observationPointPlacements,
} from "../utils/observationPoints";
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

const LINK_REJECTION_MESSAGES = {
  qrLocation: "qrLocation",
  notLinkable: "notLinkable",
  linkedElementRemoved: "notLinkable",
  removalUnsupported: "removalUnsupported",
} as const;

function LinkSaveErrorAlert({
  error,
  graph,
}: {
  error: unknown;
  graph: GraphData;
}) {
  const t = useTranslations("Graph.viewer.linkErrors");
  const tEditor = useTranslations("Graph.editor");
  const format = useFormatter();
  return (
    <Alert
      variant="destructive"
      className="rounded-none border-x-0 border-t-0 border-destructive/50"
    >
      <CircleAlert aria-hidden />
      <AlertTitle className="text-pretty">
        {error instanceof GraphPlacementError
          ? t(LINK_REJECTION_MESSAGES[error.reason], {
              elements: format.list([
                ...new Set(
                  error.elements.map((e) => linkableElementLabel(graph, e)),
                ),
              ]),
            })
          : tEditor(
              errorMessageKey(error, {
                byCode: { PRECONDITION_FAILED: "saveUnavailable" },
                fallback: "saveFailed",
              }),
            )}
      </AlertTitle>
    </Alert>
  );
}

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

  const [saveError, setSaveError] = useState<unknown>(null);
  const [meta, setMeta] = useGraphMeta({ tenantId, eventId });
  const savedPlacements = useRef(observationPointPlacements(initialGraph));
  const unsettledIds = useRef<ReadonlySet<string>>(new Set());

  const handleSave = async () => {
    setSaveStatus("saving");
    setSaveError(null);
    const placements = observationPointPlacements(getGraphData());
    const links = changedObservationPointLinks(
      savedPlacements.current,
      placements,
      unsettledIds.current,
    );
    try {
      if (links.length > 0) {
        setMeta(await saveObservationPointLinks({ tenantId, eventId }, links));
      }
      savedPlacements.current = placements;
      unsettledIds.current = new Set();
      setSaveStatus("saved");
    } catch (error) {
      console.error(error);
      unsettledIds.current = new Set(links.map((l) => l.observationPointId));
      setSaveError(error);
      setSaveStatus("failed");
      fetchGraphMeta({ tenantId, eventId }).then(setMeta, () => {});
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <GraphViewerToolbar
        {...toolbar}
        editHref={editHref}
        onSave={handleSave}
        saveStatus={saveStatus}
        hasUnpublishedChanges={
          meta !== null && meta.draftRevisionId !== meta.revisionId
        }
      />
      {saveStatus === "failed" && (
        <LinkSaveErrorAlert error={saveError} graph={graph} />
      )}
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
