"use client";

import { useMemo } from "react";
import { FlowCyclePanel } from "@/features/flowState/FlowCyclePanel";
import { useFlowDiagnostics } from "@/features/flowState/useFlowDiagnostics";
import { useGraph } from "@/features/graph";
import { DetectionLineCountList } from "@/features/tenant/detection/components/DetectionLineCountList";
import { DetectionSettingsPanel } from "@/features/tenant/detection/components/DetectionSettingsPanel";
import { flowStatesByObservationPoint } from "@/features/tenant/management/graph/utils/observationPoints";
import { observationPath } from "@/features/tenant/observation/routes";
import { useEdgeDevices } from "../hooks/useEdgeDevices";
import { useVideoReceiver } from "../hooks/useVideoReceiver";
import type { CameraConnectionNotice } from "../utils/cameraConnection";
import { AliveEdgeList } from "./AliveEdgeList";
import { DeviceSetupGuide } from "./DeviceSetupGuide";
import { RegisterEdgeDeviceForm } from "./RegisterEdgeDeviceForm";
import { VideoReceiverView } from "./VideoReceiverView";

export type ConnectedEdgesProps = {
  tenantId: string;
  eventId: string;
  connectionNotice?: CameraConnectionNotice | null;
};

export function ConnectedEdges({
  tenantId,
  eventId,
  connectionNotice,
}: ConnectedEdgesProps) {
  const { edges, status, error, refresh } = useEdgeDevices({ eventId });
  const loaded = useGraph({ tenantId, eventId });
  const flow = useFlowDiagnostics(eventId);
  const flowStates = useMemo(
    () =>
      loaded.graph
        ? flowStatesByObservationPoint(
            loaded.graph.nodes,
            loaded.graph.edges,
            flow.flowElementStates,
          )
        : undefined,
    [loaded.graph, flow.flowElementStates],
  );
  const {
    status: receiveStatus,
    error: receiveError,
    stream,
    detectionFrameRef,
    stores,
    settingsSynced,
    connectedEdgeId,
    connect,
    disconnect,
  } = useVideoReceiver({ tenantId, eventId });

  // 設定を受け取るまでは観測側の値が分からないため，操作させない
  const editable = settingsSynced && receiveStatus === "connected";

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <DeviceSetupGuide noDevices={status === "ready" && edges.length === 0} />
      <RegisterEdgeDeviceForm
        eventId={eventId}
        onRegistered={refresh}
        edges={edges}
        connectionReturnPath={observationPath(eventId)}
      />
      <AliveEdgeList
        eventId={eventId}
        edges={edges}
        status={status}
        error={error}
        onRefresh={() => {
          refresh();
          loaded.refresh();
          void flow.refresh();
        }}
        flowStates={flowStates}
        flowStatesFailed={flow.failed || loaded.status === "error"}
        connectedEdgeId={connectedEdgeId}
        receiveStatus={receiveStatus}
        onConnect={connect}
        onDisconnect={disconnect}
        onUnregistered={refresh}
        connectionReturnPath={observationPath(eventId)}
        connectionNotice={connectionNotice}
      />
      {flow.failed ? null : (
        <FlowCyclePanel
          latestCycle={flow.latestCycle}
          lastOptimizedCycle={flow.lastOptimizedCycle}
          warnings={flow.flowWarnings}
          graph={loaded.graph}
        />
      )}
      {connectedEdgeId && (
        <div className="flex w-full flex-col items-center gap-2">
          <VideoReceiverView
            stream={stream}
            status={receiveStatus}
            error={receiveError}
            detectionFrameRef={detectionFrameRef}
            settingsStore={editable ? stores.settingsStore : undefined}
            viewStateStore={editable ? stores.viewStateStore : undefined}
          />
          {editable && (
            <>
              <DetectionLineCountList
                settingsStore={stores.settingsStore}
                resultStore={stores.resultStore}
                viewStateStore={stores.viewStateStore}
              />
              <DetectionSettingsPanel
                settingsStore={stores.settingsStore}
                viewStateStore={stores.viewStateStore}
                resultStore={stores.resultStore}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
