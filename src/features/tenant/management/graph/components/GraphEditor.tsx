"use client";

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { CircleAlert } from "lucide-react";
import { useMessages, useTranslations } from "next-intl";
import {
  type KeyboardEvent,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  type GraphKey,
  GraphValidationError,
  saveGraph,
  useGraph,
} from "@/features/graph";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { useEasyConnect } from "../hooks/useEasyConnect";
import { useGraphEditor } from "../hooks/useGraphEditor";
import { type GraphData, isExternalNode, isPointNode } from "../type";
import { FIT_VIEW_OPTIONS, GraphCanvas } from "./GraphCanvas";
import { GraphCreationGuide } from "./GraphCreationGuide";
import { GraphEditorToolbar } from "./GraphEditorToolbar";
import { GraphLoadState } from "./GraphLoadState";
import { SidePanel, type SidePanelHandle } from "./sidePanel/SidePanel";

export type GraphEditorHandle = {
  getGraphData: () => GraphData;
};

type GraphEditorProps = GraphKey;

type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "saved" }
  | { status: "failed"; error: unknown; pointCount: number };

const SAVED_STATUS_MS = 3000;

const isTextEntry = (target: EventTarget) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement &&
    target.type !== "checkbox" &&
    target.type !== "radio");

const SAVE_ERROR_MESSAGES = {
  byCode: { PRECONDITION_FAILED: "saveUnavailable" },
  fallback: "saveFailed",
} as const;

function SaveErrorAlert({
  error,
  pointCount,
}: {
  error: unknown;
  pointCount: number;
}) {
  const t = useTranslations("Graph.editor");
  const violationMessages = useMessages().Graph.editor.violations;
  const violationKey = (kind: string) =>
    Object.hasOwn(violationMessages, kind)
      ? (kind as keyof typeof violationMessages)
      : "UNSPECIFIED";
  return (
    <Alert
      variant="destructive"
      className="max-md:rounded-none max-md:border-x-0 max-md:border-t-0 max-md:border-destructive/50 md:absolute md:top-3 md:left-3 md:z-10 md:w-auto md:max-w-[calc(100%-19.5rem)] md:shadow-md"
    >
      <CircleAlert aria-hidden />
      {error instanceof GraphValidationError ? (
        <>
          <AlertTitle>{t("saveInvalid")}</AlertTitle>
          <AlertDescription className="text-pretty [&_p:not(:last-child)]:mb-0">
            {pointCount < 2 &&
              error.violations.some((v) => v.kind === "NODE_WITHOUT_ROUTE") && (
                <p>{t("tooFewPoints")}</p>
              )}
            {[
              ...new Set(error.violations.map((v) => violationKey(v.kind))),
            ].map((key) => (
              <p key={key}>{t(`violations.${key}`)}</p>
            ))}
          </AlertDescription>
        </>
      ) : (
        <AlertTitle>
          {t(errorMessageKey(error, SAVE_ERROR_MESSAGES))}
        </AlertTitle>
      )}
    </Alert>
  );
}

function GraphEditorInner({
  tenantId,
  eventId,
  initialGraph,
  handleRef,
}: GraphEditorProps & {
  initialGraph: GraphData;
  handleRef?: Ref<GraphEditorHandle>;
}) {
  const {
    graph,
    selection,
    canvas,
    toolbar,
    properties,
    getGraphData,
    setSelection,
  } = useGraphEditor(initialGraph);
  const easyConnect = useEasyConnect();
  const sidePanelRef = useRef<SidePanelHandle>(null);
  const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });

  // 親から ref 経由で編集済みデータを取得できるように
  useImperativeHandle(handleRef, () => ({ getGraphData }), [getGraphData]);

  useEffect(() => {
    if (saveState.status !== "saved") return;
    const timer = setTimeout(
      () => setSaveState({ status: "idle" }),
      SAVED_STATUS_MS,
    );
    return () => clearTimeout(timer);
  }, [saveState]);

  const handleSave = async () => {
    setSaveState({ status: "saving" });
    const data = getGraphData();
    try {
      await saveGraph({ tenantId, eventId }, data);
      setSaveState({ status: "saved" });
    } catch (error) {
      const pointCount = data.nodes.filter(
        (node) => isPointNode(node) && !isExternalNode(node),
      ).length;
      setSaveState({ status: "failed", error, pointCount });
      if (error instanceof GraphValidationError) {
        const targets = error.violations.filter(
          (v) => v.elementKind && v.elementId,
        );
        if (targets.length > 0) {
          setSelection(
            targets
              .filter((v) => v.elementKind !== "edge")
              .map((v) => v.elementId),
            targets
              .filter((v) => v.elementKind === "edge")
              .map((v) => v.elementId),
          );
        }
      }
    }
  };

  const { fitView } = useReactFlow();
  const handleAutoAlign = () => {
    toolbar.onAutoAlign();
    // 整列後の位置がキャンバスへ反映されてから、全体をビューに収める
    requestAnimationFrame(() => {
      void fitView({ ...FIT_VIEW_OPTIONS, duration: 300 });
    });
  };

  const handleEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key !== "Escape" ||
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target) ||
      isTextEntry(event.target)
    )
      return;
    if (easyConnect.active) easyConnect.end();
    else if (selection.nodeIds.length + selection.edgeIds.length > 0)
      sidePanelRef.current?.backToOutline();
    else return;
    event.stopPropagation();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <GraphEditorToolbar
        {...toolbar}
        onAutoAlign={handleAutoAlign}
        onSave={handleSave}
        saveStatus={saveState.status}
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        {saveState.status === "failed" && (
          <SaveErrorAlert
            error={saveState.error}
            pointCount={saveState.pointCount}
          />
        )}
        <div className="flex min-h-0 flex-1" onKeyDownCapture={handleEscape}>
          <GraphCanvas
            {...canvas}
            editing={{ ...canvas.editing, easyConnect }}
          />
          <SidePanel ref={sidePanelRef} {...properties} graph={graph} />
        </div>
      </div>
    </div>
  );
}

/**
 * グラフの構造（ポイント・ルート）を編集するエディタ。
 * グラフは `@/features/graph` 経由で取得する（取得元は意識しない）。
 * 観測点などの付随情報は扱わず、紐づけは `GraphViewer` が担当する。
 */
export function GraphEditor({
  tenantId,
  eventId,
  ref,
}: GraphEditorProps & { ref?: Ref<GraphEditorHandle> }) {
  const loaded = useGraph({ tenantId, eventId });
  const [guide, setGuide] = useState<
    | { status: "open" }
    | { status: "skipped" }
    | { status: "built"; graph: GraphData }
  >({ status: "open" });
  if (loaded.status !== "ready") {
    return <GraphLoadState status={loaded.status} onRetry={loaded.refresh} />;
  }
  return (
    <ReactFlowProvider key={guide.status}>
      <GraphEditorInner
        tenantId={tenantId}
        eventId={eventId}
        initialGraph={guide.status === "built" ? guide.graph : loaded.graph}
        handleRef={ref}
      />
      {guide.status === "open" && loaded.graph.nodes.length === 0 && (
        <GraphCreationGuide
          onFinish={(graph) => setGuide({ status: "built", graph })}
          onSkip={() => setGuide({ status: "skipped" })}
        />
      )}
    </ReactFlowProvider>
  );
}
