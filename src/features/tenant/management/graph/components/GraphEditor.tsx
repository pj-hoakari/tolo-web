"use client";

import { ReactFlowProvider, useReactFlow } from "@xyflow/react";
import { CircleAlert } from "lucide-react";
import { useFormatter, useMessages, useTranslations } from "next-intl";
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
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  type GraphKey,
  GraphPlacementError,
  GraphValidationError,
  publishGraph,
  saveGraph,
  useGraph,
  useGraphMeta,
} from "@/features/graph";
import { errorMessageKey } from "@/lib/errorMessageKey";
import { useEasyConnect } from "../hooks/useEasyConnect";
import { useGraphEditor } from "../hooks/useGraphEditor";
import { type GraphData, isExternalNode, isPointNode } from "../type";
import { deriveNodeLabels } from "../utils/labels";
import { linkableElementLabel } from "../utils/observationPoints";
import { FIT_VIEW_OPTIONS, GraphCanvas } from "./GraphCanvas";
import { GraphCreationGuide } from "./GraphCreationGuide";
import { GraphEditorToolbar } from "./GraphEditorToolbar";
import { GraphLegend } from "./GraphLegend";
import { GraphLoadState } from "./GraphLoadState";
import { SidePanel, type SidePanelHandle } from "./sidePanel/SidePanel";

export type GraphEditorHandle = {
  getGraphData: () => GraphData;
};

type GraphEditorProps = GraphKey & { canPublish: boolean };

type GraphAction = "save" | "publish";

type SaveState =
  | { status: "idle" | "saving" | "saved" | "publishing" | "published" }
  | {
      status: "failed";
      action: GraphAction;
      error: unknown;
      pointCount: number;
    };

const SAVED_STATUS_MS = 3000;

const isTextEntry = (target: EventTarget) =>
  target instanceof HTMLTextAreaElement ||
  (target instanceof HTMLInputElement &&
    target.type !== "checkbox" &&
    target.type !== "radio");

const ERROR_MESSAGES = {
  save: {
    invalid: "saveInvalid",
    byCode: { PRECONDITION_FAILED: "saveUnavailable" },
    fallback: "saveFailed",
  },
  publish: {
    invalid: "publishInvalid",
    byCode: { PRECONDITION_FAILED: "publishUnavailable" },
    fallback: "publishFailed",
  },
} as const;

function SaveErrorAlert({
  action,
  error,
  pointCount,
  loadedGraph,
  labelLocale,
}: {
  action: GraphAction;
  error: unknown;
  pointCount: number;
  loadedGraph: GraphData;
  labelLocale: string;
}) {
  const messages = ERROR_MESSAGES[action];
  const t = useTranslations("Graph.editor");
  const tType = useTranslations("Graph.nodeType");
  const format = useFormatter();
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
          <AlertTitle>{t(messages.invalid)}</AlertTitle>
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
      ) : error instanceof GraphPlacementError ? (
        <>
          <AlertTitle>{t(messages.invalid)}</AlertTitle>
          <AlertDescription className="text-pretty">
            {t("linkedElementRemoved", {
              elements: format.list(
                error.elements.map((element) =>
                  linkableElementLabel(
                    {
                      nodes: deriveNodeLabels(
                        loadedGraph.nodes,
                        labelLocale,
                        tType("EXTERNAL"),
                      ),
                      edges: loadedGraph.edges,
                    },
                    element,
                  ),
                ),
              ),
            })}
          </AlertDescription>
        </>
      ) : (
        <AlertTitle>{t(errorMessageKey(error, messages))}</AlertTitle>
      )}
    </Alert>
  );
}

function GraphEditorInner({
  tenantId,
  eventId,
  canPublish,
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
  const [meta, setMeta] = useGraphMeta({ tenantId, eventId });
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const t = useTranslations("Graph.editor");

  // 親から ref 経由で編集済みデータを取得できるように
  useImperativeHandle(handleRef, () => ({ getGraphData }), [getGraphData]);

  useEffect(() => {
    if (saveState.status !== "saved" && saveState.status !== "published")
      return;
    const timer = setTimeout(
      () => setSaveState({ status: "idle" }),
      SAVED_STATUS_MS,
    );
    return () => clearTimeout(timer);
  }, [saveState]);

  const fail = (action: GraphAction, error: unknown, data: GraphData) => {
    const pointCount = data.nodes.filter(
      (node) => isPointNode(node) && !isExternalNode(node),
    ).length;
    setSaveState({ status: "failed", action, error, pointCount });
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
  };

  const handleSave = async () => {
    setSaveState({ status: "saving" });
    const data = getGraphData();
    try {
      setMeta(await saveGraph({ tenantId, eventId }, data));
      setSaveState({ status: "saved" });
    } catch (error) {
      fail("save", error, data);
    }
  };

  const handlePublish = async () => {
    setSaveState({ status: "publishing" });
    const data = getGraphData();
    try {
      setMeta(await saveGraph({ tenantId, eventId }, data));
    } catch (error) {
      fail("save", error, data);
      return;
    }
    try {
      setMeta(await publishGraph({ tenantId, eventId }));
      setSaveState({ status: "published" });
    } catch (error) {
      fail("publish", error, data);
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
        isAddingRoute={easyConnect.active}
        onToggleAddRoute={(adding) =>
          adding ? easyConnect.startGlobal() : easyConnect.end()
        }
        onAutoAlign={handleAutoAlign}
        onSave={handleSave}
        onPublish={() => setConfirmingPublish(true)}
        saveStatus={saveState.status}
        canPublish={canPublish}
        hasUnpublishedChanges={
          meta !== null && meta.draftRevisionId !== meta.revisionId
        }
      />
      <GraphLegend
        mode="structure"
        className="border-b border-border bg-card px-4 py-2"
      />
      <AlertDialog
        isOpen={confirmingPublish}
        onOpenChange={setConfirmingPublish}
      >
        {({ close }) => (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("publishConfirmTitle")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("publishConfirmDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" onPress={close}>
                {t("publishCancel")}
              </Button>
              <Button
                onPress={() => {
                  close();
                  void handlePublish();
                }}
              >
                {t("publish")}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialog>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {saveState.status === "failed" && (
          <SaveErrorAlert
            action={saveState.action}
            error={saveState.error}
            pointCount={saveState.pointCount}
            loadedGraph={initialGraph}
            labelLocale={toolbar.labelLocale}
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
  canPublish,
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
        canPublish={canPublish}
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
