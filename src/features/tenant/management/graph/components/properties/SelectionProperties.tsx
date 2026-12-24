import { useTranslations } from "next-intl";
import type { Locale } from "@/i18n/locale";
import type { GraphData, GraphEdgeData, GraphNodeData } from "../../type";
import { isExternalNode, isGroupNode } from "../../type";
import { selectableParentGroups } from "../../utils/moveToGroup";
import {
  type GraphElementEntry,
  nodeEntry,
  relatedElementsOf,
} from "../../utils/relatedElements";
import type { SingleSelection } from "../sidePanel/sidePanelView";
import { EdgeCreationField } from "./EdgeCreationField";
import { EdgeProperties } from "./EdgeProperties";
import type { ElementOption } from "./ElementSelect";
import { ExternalProperties } from "./ExternalProperties";
import { resolveEdgeDirectionState } from "./edgeDirectionState";
import { GroupProperties } from "./GroupProperties";
import { NodeProperties } from "./NodeProperties";
import { buildNodeTypeOptions } from "./nodeTypeOptions";
import { ParentGroupField } from "./ParentGroupField";
import { RelatedElementLinks } from "./RelatedElementLinks";

export type SelectionPropertiesBindings = {
  /** ポイントラベルの編集言語 */
  labelLocale: Locale;
  onUpdateNode: (id: string, patch: Partial<GraphNodeData>) => void;
  /** 編集言語のポイントラベルを更新する */
  onSetNodeLabel: (id: string, label: string) => void;
  onSetNodeParent: (id: string, parentId: string | undefined) => void;
  onUpdateEdge: (id: string, patch: Partial<GraphEdgeData>) => void;
  onReverseEdge: (id: string) => void;
  edgeTargets: ElementOption[];
  onAddEdge: (target: string) => void;
};

type SelectionPropertiesProps = SelectionPropertiesBindings & {
  selection: SingleSelection;
  /** 制約の検証と端点ラベルの解決に使うグラフ全体 */
  graph: GraphData;
  onSelectRelated: (entry: GraphElementEntry) => void;
};

export function SelectionProperties({
  selection,
  graph,
  labelLocale,
  onUpdateNode,
  onSetNodeLabel,
  onSetNodeParent,
  onUpdateEdge,
  onReverseEdge,
  edgeTargets,
  onAddEdge,
  onSelectRelated,
}: SelectionPropertiesProps) {
  const { nodes, edges } = graph;
  const tNotice = useTranslations("Graph.notices");

  if (selection.kind === "edge") {
    const { edge } = selection;
    return (
      <EdgeProperties
        edge={edge}
        directionState={resolveEdgeDirectionState(edge, nodes, edges, tNotice)}
        connectsInternalPoints={nodes.every(
          (n) =>
            (n.id !== edge.source && n.id !== edge.target) ||
            !isExternalNode(n),
        )}
        endpoints={{
          ...relatedElementsOf(graph, edge),
          onSelect: onSelectRelated,
        }}
        onChange={(patch) => onUpdateEdge(edge.id, patch)}
        onReverse={() => onReverseEdge(edge.id)}
      />
    );
  }

  const { node } = selection;
  const related = relatedElementsOf(graph, node);
  const { parent } = related;
  const parentGroupField = (
    <ParentGroupField
      groups={selectableParentGroups(nodes, node.id).map(nodeEntry)}
      parentId={node.parentId}
      onChange={(parentId) => onSetNodeParent(node.id, parentId)}
      onSelectParent={() => {
        if (parent) onSelectRelated(parent);
      }}
    />
  );

  return (
    <div className="space-y-3">
      {isGroupNode(node) ? (
        <GroupProperties
          group={node}
          labelLocale={labelLocale}
          onChangeLabel={(label) => onSetNodeLabel(node.id, label)}
        >
          {parentGroupField}
        </GroupProperties>
      ) : isExternalNode(node) ? (
        <ExternalProperties node={node} />
      ) : (
        <NodeProperties
          node={node}
          typeOptions={buildNodeTypeOptions(
            node.id,
            node.data.nodeType,
            nodes,
            edges,
            tNotice,
          )}
          labelLocale={labelLocale}
          onChange={(patch) => onUpdateNode(node.id, patch)}
          onChangeLabel={(label) => onSetNodeLabel(node.id, label)}
        >
          {parentGroupField}
        </NodeProperties>
      )}
      {related.kind === "group" && related.children.length === 0 ? null : (
        <div className="space-y-3 rounded-md border border-border bg-card p-3">
          <RelatedElementLinks related={related} onSelect={onSelectRelated} />
          {related.kind === "node" ? (
            <EdgeCreationField
              key={node.id}
              targets={edgeTargets}
              onAdd={onAddEdge}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
