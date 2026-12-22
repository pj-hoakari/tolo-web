import "@xyflow/react/dist/base.css";
import "./GraphCanvas.css";

import {
  Background,
  type Connection,
  type ConnectionLineComponentProps,
  ConnectionMode,
  Controls,
  type EdgeChange,
  type EdgeTypes,
  MiniMap,
  type NodeChange,
  type NodeTypes,
  type OnBeforeDelete,
  type OnConnectEnd,
  type OnConnectStart,
  type OnSelectionChangeFunc,
  ReactFlow,
  useViewport,
} from "@xyflow/react";
import {
  type CSSProperties,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Locale } from "@/i18n/locale";
import { useCanvasContextMenu } from "../hooks/useCanvasContextMenu";
import type { EasyConnectApi } from "../hooks/useEasyConnect";
import { DEFAULT_NODE_TYPE, getNodeTypeDef } from "../nodeTypes";
import type { GraphCanvasNode, GraphEdgeType, NodeType } from "../type";
import { isGroupNode, isPointNode } from "../type";
import {
  CONNECTION_PREVIEW_RADIUS,
  findConnectionPreview,
  toFlowPosition,
} from "../utils/connectionPreview";
import {
  EASY_CONNECT_HANDLE_ID,
  isStaleEasyConnection,
  planFromNodeRelease,
} from "../utils/easyConnect";
import { addVirtualHandle, parseConnectHandleId } from "../utils/handles";
import {
  GraphNodeEasyConnectContext,
  GraphNodeLabelEditingContext,
  GroupResizeCommitContext,
} from "./canvasContexts";
import { EasyConnectPanel } from "./EasyConnectPanel";
import { GraphCanvasContextMenu } from "./GraphCanvasContextMenu";
import { GraphEdge, GraphEdgeMarkers } from "./GraphEdge";
import { GraphEdgeContextMenu } from "./GraphEdgeContextMenu";
import { GraphGroupContextMenu } from "./GraphGroupContextMenu";
import { GraphNode } from "./GraphNode";
import { GraphNodeContextMenu } from "./GraphNodeContextMenu";
import { GroupNode } from "./GroupNode";
import { InitialFitView } from "./InitialFitView";
import {
  VirtualConnectionLine,
  type VirtualHandle,
} from "./VirtualConnectionLine";

const nodeTypes: NodeTypes = { graph: GraphNode, graphGroup: GroupNode };
const edgeTypes: EdgeTypes = { graph: GraphEdge };

/** MiniMap でのグループコンテナの塗り色 */
const GROUP_MINIMAP_COLOR = "#d4d4d8";

// React Flow の既定値（50%）だと、広いグラフを fitView しても
// 下限で止まり、端のノードが画面外に残る。
const MIN_ZOOM = 0.01;
export const FIT_VIEW_OPTIONS = { padding: "8.3%", minZoom: MIN_ZOOM } as const;

const READABLE_ZOOM = 0.9;
const MAX_BADGE_SCALE = 1.4;

/** グラフ構造そのものを編集するためのハンドラ一式 */
export type GraphCanvasEditing = {
  onConnect: (connection: Connection) => void;
  isValidConnection: (connection: Connection | GraphEdgeType) => boolean;
  onSetEdgeDirection: (id: string, direction: "both" | "oneway") => void;
  onReverseEdge: (id: string) => void;
  onSetNodeType: (id: string, type: NodeType) => void;
  /** ポイントラベルの編集言語（onSetNodeLabel の更新対象） */
  labelLocale: Locale;
  onSetNodeLabel: (id: string, label: string) => void;
  /** parentId を渡すと、位置に関わらずそのグループの中へ追加する */
  onAddNodeAtPosition: (
    position: { x: number; y: number },
    nodeType?: NodeType,
    parentId?: string,
  ) => void;
  onAddGroupAtPosition: (
    position: { x: number; y: number },
    parentId?: string,
  ) => void;
  onDeleteNode: (id: string) => void;
  onDeleteEdge: (id: string) => void;
  onBeforeDelete: OnBeforeDelete<GraphCanvasNode, GraphEdgeType>;
  /** ドラッグ終了時に、位置に応じた所属グループの付け替えを行う */
  onNodeDragStop: (ids: string[]) => void;
  /** グループの手動リサイズ確定（最小サイズとして保存し、フィットし直す） */
  onGroupResizeEnd: (
    id: string,
    size: { width: number; height: number },
  ) => void;
  easyConnect: EasyConnectApi;
};

export type GraphCanvasProps = {
  nodes: GraphCanvasNode[];
  edges: GraphEdgeType[];
  /** 寸法計測・選択状態の反映に必要なため、表示専用でも受け取る */
  onNodesChange: (changes: NodeChange<GraphCanvasNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<GraphEdgeType>[]) => void;
  onSelectNode: (id: string) => void;
  onSelectEdge: (id: string) => void;
  onClearSelection: () => void;
  /**
   * 構造編集のハンドラ。
   * 渡さないときは表示専用（移動・接続・削除ができない）キャンバスになる。
   */
  editing?: GraphCanvasEditing;
  showMiniMap?: boolean;
};

/**
 * グラフを描画する ReactFlow キャンバス。
 * グラフ本体の状態は持たず、描画と入力イベントの受け渡しを担う。
 * ルート追加モードは useEasyConnect、コンテキストメニューは
 * useCanvasContextMenu が状態を持ち、ここでは配線だけを行う。
 * 呼び出し側で ReactFlowProvider の内側に置くこと。
 */
export function GraphCanvas({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onSelectNode,
  onSelectEdge,
  onClearSelection,
  editing,
  showMiniMap = true,
}: GraphCanvasProps) {
  const editable = editing !== undefined;
  const viewport = useViewport();
  const nativeConnectionHandled = useRef(false);
  const [virtualHandle, setVirtualHandle] = useState<VirtualHandle | null>(
    null,
  );

  const easyConnect = editing?.easyConnect;
  const contextMenu = useCanvasContextMenu({
    nodes,
    edges,
    onSelectNode,
    onSelectEdge,
    onClearSelection,
  });

  const displayNodes = useMemo(
    () =>
      virtualHandle
        ? addVirtualHandle(nodes, virtualHandle.nodeId, virtualHandle.side)
        : nodes,
    [nodes, virtualHandle],
  );

  const handleConnectStart = useCallback<OnConnectStart>((_, params) => {
    nativeConnectionHandled.current = false;
    const side = parseConnectHandleId(params.handleId);
    if (!params.nodeId || !side) return;
    setVirtualHandle({ nodeId: params.nodeId, side });
  }, []);

  const handleConnect = useCallback(
    (connection: Connection) => {
      // React Flow がハンドル上へのドロップを先に確定した場合は、
      // onConnectEnd のフォールバックで重ねて追加しない。
      nativeConnectionHandled.current = true;
      if (isStaleEasyConnection(connection, easyConnect?.active ?? false))
        return;
      editing?.onConnect(connection);
      // 始点固定モードはルートを1本作ったら完了
      if (easyConnect?.mode?.kind === "from-node") easyConnect.end();
    },
    [easyConnect, editing],
  );

  const handleConnectEnd = useCallback<OnConnectEnd>(
    (event, connectionState) => {
      setVirtualHandle(null);
      const wasHandledNatively = nativeConnectionHandled.current;
      nativeConnectionHandled.current = false;
      if (wasHandledNatively) {
        return;
      }
      // 始点固定モードで終点を確定できなかったときは、リリース位置に応じて
      // ドラッグの自動再開かモード終了かを選ぶ。
      if (easyConnect?.mode?.kind === "from-node") {
        const plan = planFromNodeRelease({
          pointer: connectionState.pointer ?? null,
          releasePoint:
            "clientX" in event ? { x: event.clientX, y: event.clientY } : null,
          viewport,
          nodes,
          sourceNodeId: easyConnect.mode.sourceNodeId,
        });
        if (plan.kind === "restart") {
          easyConnect.startFromNode(easyConnect.mode.sourceNodeId, plan.origin);
        } else {
          easyConnect.end();
        }
        return;
      }
      if (
        easyConnect?.active ||
        connectionState.fromHandle?.id === EASY_CONNECT_HANDLE_ID
      )
        return;
      if (!editing || !connectionState.fromNode || !connectionState.pointer)
        return;

      // ハンドルへの正確なドロップでなくても、ノードの近くでのリリースは
      // 接続として扱う（プレビューと同じ判定）。
      const preview = findConnectionPreview(
        toFlowPosition(connectionState.pointer, viewport),
        nodes,
        connectionState.fromNode.id,
      );
      if (!preview) return;

      const connection: Connection = {
        source: preview.sourceId,
        sourceHandle: null,
        target: preview.targetId,
        targetHandle: null,
      };
      if (editing.isValidConnection(connection)) {
        // 同じドラッグに対する end イベントが重複しても、追加は一度に留める。
        nativeConnectionHandled.current = true;
        editing.onConnect(connection);
      }
    },
    [easyConnect, editing, nodes, viewport],
  );

  const connectionLineComponent = useCallback(
    (props: ConnectionLineComponentProps<GraphCanvasNode>) =>
      (virtualHandle || easyConnect?.active) && editing ? (
        <VirtualConnectionLine
          {...props}
          virtualHandle={virtualHandle}
          nodes={nodes}
          viewport={viewport}
          isValidConnection={editing.isValidConnection}
        />
      ) : null,
    [easyConnect, editing, nodes, viewport, virtualHandle],
  );

  const startEasyConnectFromNode = useCallback(
    (sourceNodeId: string) => {
      // コンテキストメニューを開いた位置（＝始点ノード上）からドラッグを始める。
      const origin = contextMenu.menu
        ? { x: contextMenu.menu.x, y: contextMenu.menu.y }
        : { x: 0, y: 0 };
      easyConnect?.startFromNode(sourceNodeId, origin);
    },
    [contextMenu.menu, easyConnect],
  );

  const handlePaneClick = useCallback(() => {
    easyConnect?.end();
    onClearSelection();
  }, [easyConnect, onClearSelection]);

  const handleSelectionChange = useCallback<
    OnSelectionChangeFunc<GraphCanvasNode, GraphEdgeType>
  >(
    ({ nodes: selectedNodes, edges: selectedEdges }) => {
      const count = selectedNodes.length + selectedEdges.length;
      if (count === 0) onClearSelection();
      if (count !== 1) return;
      if (selectedNodes[0]) onSelectNode(selectedNodes[0].id);
      else onSelectEdge(selectedEdges[0].id);
    },
    [onSelectNode, onSelectEdge, onClearSelection],
  );

  const labelEditing = useMemo(
    () =>
      editing
        ? {
            locale: editing.labelLocale,
            onUpdate: editing.onSetNodeLabel,
            onSelect: onSelectNode,
          }
        : undefined,
    [editing, onSelectNode],
  );

  return (
    <div
      className="relative min-h-0 flex-1 bg-secondary"
      style={
        {
          "--graph-badge-scale": Math.min(
            MAX_BADGE_SCALE,
            Math.max(1, READABLE_ZOOM / viewport.zoom),
          ),
        } as CSSProperties
      }
    >
      <GraphEdgeMarkers />
      {contextMenu.canvasMenu && editing ? (
        <GraphCanvasContextMenu
          position={contextMenu.canvasMenu}
          nodePosition={contextMenu.canvasMenu.nodePosition}
          nodeType={DEFAULT_NODE_TYPE}
          onAddNode={editing.onAddNodeAtPosition}
          onAddGroup={editing.onAddGroupAtPosition}
          isEdgeCreationActive={editing.easyConnect.active}
          onStartEdgeCreation={editing.easyConnect.startGlobal}
          onEndEdgeCreation={editing.easyConnect.end}
          onClose={contextMenu.close}
        />
      ) : null}
      {contextMenu.menuEdge && editing && contextMenu.menu ? (
        <GraphEdgeContextMenu
          edge={contextMenu.menuEdge}
          nodes={nodes}
          edges={edges}
          position={contextMenu.menu}
          onSetDirection={editing.onSetEdgeDirection}
          onReverse={editing.onReverseEdge}
          onDelete={editing.onDeleteEdge}
          onClose={contextMenu.close}
        />
      ) : null}
      {contextMenu.menuNode && editing && contextMenu.nodeMenu ? (
        isGroupNode(contextMenu.menuNode) ? (
          <GraphGroupContextMenu
            group={contextMenu.menuNode}
            position={contextMenu.nodeMenu}
            nodePosition={contextMenu.nodeMenu.nodePosition}
            nodeType={DEFAULT_NODE_TYPE}
            onAddNode={editing.onAddNodeAtPosition}
            onAddGroup={editing.onAddGroupAtPosition}
            isEdgeCreationActive={editing.easyConnect.active}
            onStartEdgeCreation={editing.easyConnect.startGlobal}
            onEndEdgeCreation={editing.easyConnect.end}
            onDissolve={editing.onDeleteNode}
            onClose={contextMenu.close}
          />
        ) : (
          <GraphNodeContextMenu
            node={contextMenu.menuNode}
            nodes={nodes}
            edges={edges}
            position={contextMenu.nodeMenu}
            onSetType={editing.onSetNodeType}
            onStartEdgeCreation={startEasyConnectFromNode}
            onDelete={editing.onDeleteNode}
            onClose={contextMenu.close}
          />
        )
      ) : null}
      <GraphNodeEasyConnectContext.Provider value={easyConnect?.mode ?? null}>
        <GroupResizeCommitContext.Provider value={editing?.onGroupResizeEnd}>
          <GraphNodeLabelEditingContext.Provider value={labelEditing}>
            <ReactFlow
              nodes={displayNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onNodesChange={(changes) => onNodesChange(changes.toArray())}
              onEdgesChange={(changes) => onEdgesChange(changes.toArray())}
              onConnect={editable ? handleConnect : undefined}
              onConnectStart={editable ? handleConnectStart : undefined}
              onConnectEnd={editable ? handleConnectEnd : undefined}
              // クリックだけで選択をトグルし、ドラッグ開始では解除しない。
              selectNodesOnDrag={false}
              onNodeDragStart={
                editable
                  ? (event, node) => {
                      if (node.selected) return;
                      if (event.shiftKey || event.ctrlKey) {
                        onNodesChange([
                          { type: "select", id: node.id, selected: true },
                        ]);
                      } else {
                        onSelectNode(node.id);
                      }
                    }
                  : undefined
              }
              onNodeDragStop={
                editable
                  ? (_, __, draggedNodes) =>
                      editing?.onNodeDragStop(draggedNodes.map((n) => n.id))
                  : undefined
              }
              connectionLineComponent={
                virtualHandle || easyConnect?.active
                  ? connectionLineComponent
                  : undefined
              }
              isValidConnection={editing?.isValidConnection}
              // 表示専用のときは選択だけを許し、構造を変える操作は塞ぐ
              nodesDraggable={editable && !easyConnect?.active}
              nodesConnectable={editable}
              deleteKeyCode={editable ? ["Delete", "Backspace"] : null}
              onBeforeDelete={editing?.onBeforeDelete}
              multiSelectionKeyCode={editable ? ["Shift", "Control"] : null}
              selectionKeyCode={editable ? null : "Shift"}
              onNodeClick={(event, n) => {
                if (!editable || (!event.shiftKey && !event.ctrlKey))
                  onSelectNode(n.id);
              }}
              onNodeContextMenu={
                editable
                  ? (event, node) => {
                      // macOS の Ctrl + 左クリックは click の代わりに contextmenu を送る。
                      if (event.ctrlKey && event.button === 0) {
                        event.preventDefault();
                        event.stopPropagation();
                        contextMenu.close();
                        onNodesChange([
                          {
                            type: "select",
                            id: node.id,
                            selected: !node.selected,
                          },
                        ]);
                      } else {
                        contextMenu.openNodeMenu(event, node);
                      }
                    }
                  : undefined
              }
              onEdgeClick={(event, e) => {
                if (!editable || (!event.shiftKey && !event.ctrlKey))
                  onSelectEdge(e.id);
              }}
              onEdgeContextMenu={
                editable
                  ? (event, edge) => {
                      if (event.ctrlKey && event.button === 0) {
                        event.preventDefault();
                        event.stopPropagation();
                        contextMenu.close();
                        onEdgesChange([
                          {
                            type: "select",
                            id: edge.id,
                            selected: !edge.selected,
                          },
                        ]);
                      } else {
                        contextMenu.openEdgeMenu(event, edge);
                      }
                    }
                  : undefined
              }
              onPaneClick={handlePaneClick}
              onSelectionChange={handleSelectionChange}
              onPaneContextMenu={
                editable ? contextMenu.openPaneMenu : undefined
              }
              connectionMode={ConnectionMode.Loose}
              connectionRadius={CONNECTION_PREVIEW_RADIUS}
              minZoom={MIN_ZOOM}
              fitView
              fitViewOptions={FIT_VIEW_OPTIONS}
            >
              <InitialFitView
                hasNodes={nodes.length > 0}
                options={FIT_VIEW_OPTIONS}
              />
              {easyConnect?.active ? (
                <EasyConnectPanel
                  fromNode={easyConnect.mode?.kind === "from-node"}
                  onEnd={easyConnect.end}
                />
              ) : null}
              <Background gap={20} size={1} />
              <Controls
                position="bottom-left"
                showInteractive={editable}
                fitViewOptions={FIT_VIEW_OPTIONS}
              />
              {showMiniMap ? (
                <MiniMap
                  className="max-md:hidden"
                  style={{ width: 140, height: 100 }}
                  pannable
                  zoomable
                  nodeColor={(n: GraphCanvasNode) =>
                    isPointNode(n)
                      ? getNodeTypeDef(n.data?.nodeType ?? DEFAULT_NODE_TYPE)
                          .color
                      : GROUP_MINIMAP_COLOR
                  }
                />
              ) : null}
            </ReactFlow>
          </GraphNodeLabelEditingContext.Provider>
        </GroupResizeCommitContext.Provider>
      </GraphNodeEasyConnectContext.Provider>
    </div>
  );
}
