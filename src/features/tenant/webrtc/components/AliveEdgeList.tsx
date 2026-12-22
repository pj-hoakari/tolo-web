import { Ellipsis, Plus, RefreshCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link } from "@/components/ui/link";
import { FlowStateNotes } from "@/features/flowState/FlowStateNotes";
import type { FlowElementState } from "@/features/flowState/type";
import { observationSetupPath } from "@/features/tenant/observation/routes";
import type { EdgeDevicesStatus } from "../hooks/useEdgeDevices";
import type { ConnectionStatus, EdgeDeviceItem } from "../type";
import {
  type CameraConnectionNotice,
  cameraConnectionPath,
  pageForCamera,
} from "../utils/cameraConnection";
import { isActiveConnection } from "../utils/connectionStatus";
import { CameraProvisioningDialog } from "./CameraProvisioningDialog";
import { ObservationPageUrlDialog } from "./ObservationPageUrlDialog";
import { StopCameraDialog } from "./StopCameraDialog";
import { UnregisterEdgeDeviceDialog } from "./UnregisterEdgeDeviceDialog";

export type AliveEdgeListProps = {
  eventId: string;
  edges: EdgeDeviceItem[];
  status: EdgeDevicesStatus;
  error: string | null;
  onRefresh: () => void;
  flowStates?: ReadonlyMap<string, FlowElementState>;
  flowStatesFailed?: boolean;
  connectedEdgeId: string | null;
  receiveStatus: ConnectionStatus;
  onConnect: (edgeId: string) => void;
  onDisconnect: () => void;
  onUnregistered: () => void;
  connectionReturnPath?: string;
  connectionNotice?: CameraConnectionNotice | null;
};

const BADGE_CLASS =
  "rounded-full border px-2 py-0.5 text-xs text-muted-foreground";

export function AliveEdgeList({
  eventId,
  edges,
  status,
  error,
  onRefresh,
  flowStates,
  flowStatesFailed,
  connectedEdgeId,
  receiveStatus,
  onConnect,
  onDisconnect,
  onUnregistered,
  connectionReturnPath,
  connectionNotice,
}: AliveEdgeListProps) {
  const loading = status === "loading";
  const t = useTranslations("Webrtc.aliveEdges");
  const tFlow = useTranslations("FlowState");
  const tSetup = useTranslations("ObservationSetup");

  const observationPageNames = new Map<string, string>();
  const pagesWithCamera = new Set<string>();
  for (const edge of edges) {
    if (edge.kind === "camera") {
      const page = pageForCamera(edges, edge.edgeDeviceId);
      if (page) pagesWithCamera.add(page.edgeDeviceId);
      continue;
    }
    observationPageNames.set(edge.edgeDeviceId, edge.name || edge.edgeDeviceId);
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">
          {t("title", { count: edges.length })}
        </h3>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("refresh")}
            onPress={onRefresh}
            isDisabled={loading}
          >
            <RefreshCw aria-hidden />
          </Button>
          <Link href={observationSetupPath(eventId)} variant="default">
            <Plus aria-hidden />
            {tSetup("title")}
          </Link>
        </div>
      </div>
      {connectionNotice && (
        <p
          role={connectionNotice === "authorized" ? "status" : "alert"}
          className={
            connectionNotice === "authorized"
              ? "text-sm text-muted-foreground"
              : "text-sm text-destructive"
          }
        >
          {t(`connection.${connectionNotice}`)}
        </p>
      )}
      {flowStatesFailed ? (
        <p className="text-sm text-destructive">{tFlow("error")}</p>
      ) : null}
      {status === "error" && error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : edges.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {loading ? t("loading") : t("empty")}
        </p>
      ) : (
        <ul className="divide-y rounded-md border">
          {edges.map((edge) => (
            <EdgeDeviceRow
              key={edge.edgeDeviceId}
              eventId={eventId}
              edge={edge}
              linkedPageNames={
                edge.kind === "camera"
                  ? edge.cameraLinks
                      .map((link) =>
                        observationPageNames.get(
                          link.observationPageEdgeDeviceId,
                        ),
                      )
                      .filter((label): label is string => Boolean(label))
                  : []
              }
              hasCamera={pagesWithCamera.has(edge.edgeDeviceId)}
              flowStates={flowStates}
              isConnected={edge.edgeDeviceId === connectedEdgeId}
              receiveStatus={receiveStatus}
              onConnect={onConnect}
              onDisconnect={onDisconnect}
              onUnregistered={onUnregistered}
              connectionReturnPath={connectionReturnPath}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

type RowDialog = "reprovision" | "reapprove" | "stop" | "url" | "unregister";

type CameraRowState = "unapproved" | "active" | "suspended" | "expired" | null;

const CAMERA_STATE_BADGES = {
  unapproved: "unapprovedBadge",
  suspended: "suspendedBadge",
  expired: "expiredBadge",
} as const;

function cameraRowState(edge: EdgeDeviceItem): CameraRowState {
  const state = edge.authorizationState;
  return state === undefined || state === "revoked" ? null : state;
}

function EdgeDeviceRow({
  eventId,
  edge,
  linkedPageNames,
  hasCamera,
  flowStates,
  isConnected,
  receiveStatus,
  onConnect,
  onDisconnect,
  onUnregistered,
  connectionReturnPath,
}: {
  eventId: string;
  edge: EdgeDeviceItem;
  linkedPageNames: string[];
  hasCamera: boolean;
  flowStates?: ReadonlyMap<string, FlowElementState>;
  isConnected: boolean;
  receiveStatus: ConnectionStatus;
  onConnect: (edgeId: string) => void;
  onDisconnect: () => void;
  onUnregistered: () => void;
  connectionReturnPath?: string;
}) {
  const locale = useLocale();
  const t = useTranslations("Webrtc.aliveEdges");
  const tStatus = useTranslations("Webrtc.connectionStatus");
  const [dialog, setDialog] = useState<RowDialog | null>(null);

  const isCamera = edge.kind === "camera";
  const cameraState = isCamera ? cameraRowState(edge) : null;
  const cameraBadge =
    cameraState && cameraState !== "active"
      ? CAMERA_STATE_BADGES[cameraState]
      : null;
  const isActive = isConnected && isActiveConnection(receiveStatus);
  const showStatus = !isCamera && isConnected && receiveStatus !== "idle";
  const name = edge.name || edge.edgeDeviceId;
  const actionsLabel = t("actionsLabel", { name });
  const dialogProps = (kind: RowDialog) => ({
    isOpen: dialog === kind,
    onOpenChange: (open: boolean) => setDialog(open ? kind : null),
  });

  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-col">
        <span className="flex flex-wrap items-center gap-2">
          {isCamera && <span className={BADGE_CLASS}>{t("cameraBadge")}</span>}
          <span className="font-medium break-all">{name}</span>
          {cameraBadge && <span className={BADGE_CLASS}>{t(cameraBadge)}</span>}
          {!isCamera && !edge.online && (
            <span className={BADGE_CLASS}>{t("offline")}</span>
          )}
          {showStatus && (
            <span className={BADGE_CLASS}>{tStatus(receiveStatus)}</span>
          )}
        </span>
        {isCamera ? (
          linkedPageNames.length > 0 ? (
            <span className="text-xs text-muted-foreground">
              {t("linkedPage", { name: linkedPageNames.join(", ") })}
            </span>
          ) : null
        ) : (
          <>
            {edge.observationPoints.length > 0 ? (
              <fieldset
                aria-label={t("observationPoints")}
                className="mt-1 flex flex-col gap-1 text-sm"
              >
                {edge.observationPoints.map((point) => (
                  <div key={point.observationPointId}>
                    {point.name}
                    <FlowStateNotes
                      state={flowStates?.get(point.observationPointId)}
                      className="text-xs"
                    />
                  </div>
                ))}
              </fieldset>
            ) : null}
            {!edge.online && edge.lastHeartbeatAt && (
              <span className="text-xs text-muted-foreground">
                {t("lastSeen", {
                  time: edge.lastHeartbeatAt.toLocaleTimeString(locale),
                })}
              </span>
            )}
          </>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {cameraState === "active" ? null : cameraState === "suspended" ? (
          <Button
            size="sm"
            onPress={() => setDialog("reapprove")}
            aria-label={t("resumeLabel", { name })}
          >
            {t("resume")}
          </Button>
        ) : isCamera ? (
          <CameraProvisioningDialog
            eventId={eventId}
            edgeDeviceId={edge.edgeDeviceId}
            edgeName={name}
            triggerLabel={t("provision")}
            triggerAriaLabel={t("provisionLabel", { name })}
          />
        ) : isActive ? (
          <Button
            variant="outline"
            size="sm"
            onPress={onDisconnect}
            aria-label={t("disconnectLabel", { name })}
          >
            {t("disconnect")}
          </Button>
        ) : edge.online ? (
          <Button
            size="sm"
            onPress={() => onConnect(edge.edgeDeviceId)}
            aria-label={t("connectLabel", { name })}
          >
            {t("connect")}
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onPress={() => setDialog("url")}
            aria-label={t("reconnectLabel", { name })}
          >
            {t("reconnect")}
          </Button>
        )}
        <DropdownMenuTrigger>
          <Button variant="ghost" size="icon-sm" aria-label={actionsLabel}>
            <Ellipsis aria-hidden className="size-4" />
          </Button>
          <DropdownMenu
            placement="bottom end"
            className="w-auto"
            aria-label={actionsLabel}
          >
            {showStatus && !isActive && (
              <DropdownMenuItem onAction={onDisconnect}>
                {t("close")}
              </DropdownMenuItem>
            )}
            {hasCamera && (
              <DropdownMenuItem
                href={cameraConnectionPath({
                  eventId,
                  pageEdgeDeviceId: edge.edgeDeviceId,
                  returnPath: connectionReturnPath ?? "/",
                })}
              >
                {t("authorizeConnection")}
              </DropdownMenuItem>
            )}
            {cameraState === "active" && (
              <DropdownMenuItem onAction={() => setDialog("reprovision")}>
                {t("reprovision")}
              </DropdownMenuItem>
            )}
            {cameraState === "active" && (
              <DropdownMenuItem onAction={() => setDialog("stop")}>
                {t("suspend")}
              </DropdownMenuItem>
            )}
            {isCamera && cameraState === null && (
              <DropdownMenuItem onAction={() => setDialog("reapprove")}>
                {t("reapprove")}
              </DropdownMenuItem>
            )}
            {isCamera && cameraState === null && (
              <DropdownMenuItem onAction={() => setDialog("stop")}>
                {t("stop")}
              </DropdownMenuItem>
            )}
            {!isCamera && edge.online && (
              <DropdownMenuItem onAction={() => setDialog("url")}>
                {t("observationPageUrl")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              variant="destructive"
              onAction={() => setDialog("unregister")}
            >
              {t("unregister")}
            </DropdownMenuItem>
          </DropdownMenu>
        </DropdownMenuTrigger>
      </div>
      {isCamera && (
        <>
          <CameraProvisioningDialog
            eventId={eventId}
            edgeDeviceId={edge.edgeDeviceId}
            edgeName={name}
            {...dialogProps("reprovision")}
          />
          <CameraProvisioningDialog
            eventId={eventId}
            edgeDeviceId={edge.edgeDeviceId}
            edgeName={name}
            reapproval
            {...dialogProps("reapprove")}
          />
          <StopCameraDialog
            eventId={eventId}
            edgeDeviceId={edge.edgeDeviceId}
            name={name}
            onStopped={onUnregistered}
            {...dialogProps("stop")}
          />
        </>
      )}
      {!isCamera && (
        <ObservationPageUrlDialog
          eventId={eventId}
          edgeDeviceId={edge.edgeDeviceId}
          title={
            edge.online
              ? t("observationPageUrl")
              : t("reconnectLabel", { name })
          }
          {...dialogProps("url")}
        />
      )}
      <UnregisterEdgeDeviceDialog
        eventId={eventId}
        edgeDeviceId={edge.edgeDeviceId}
        name={name}
        onUnregistered={onUnregistered}
        {...dialogProps("unregister")}
      />
    </li>
  );
}
