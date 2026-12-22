import { useTranslations } from "next-intl";
import type { GraphEdgeData, GraphEdgeType } from "../../type";
import { EdgeCapacityHintField } from "./EdgeCapacityHintField";
import { EdgeDirectionChangeableField } from "./EdgeDirectionChangeableField";
import { EdgeDirectionField } from "./EdgeDirectionField";
import { EdgeEndpoints, type EdgeEndpointsProps } from "./EdgeEndpoints";
import { EdgeReverseButton } from "./EdgeReverseButton";
import type { EdgeDirectionState } from "./edgeDirectionState";
import { PropertyNotice } from "./PropertyNotice";
import { SelectionHeader } from "./SelectionHeader";

export type EdgePropertiesProps = {
  edge: GraphEdgeType;
  /** 方向・反転操作の可否（`resolveEdgeDirectionState` の結果） */
  directionState: EdgeDirectionState;
  connectsInternalPoints: boolean;
  endpoints: Omit<EdgeEndpointsProps, "direction">;
  onChange: (patch: Partial<GraphEdgeData>) => void;
  onReverse: () => void;
};

/**
 * ルート（エッジ）を選択しているときの編集フォーム。
 * 扱うのはグラフ構造そのものだけで、観測点の紐づけは表示側
 * （`ObservationLinkPanel`）が担当する。
 */
export function EdgeProperties({
  edge,
  directionState,
  connectsInternalPoints,
  endpoints,
  onChange,
  onReverse,
}: EdgePropertiesProps) {
  const {
    direction,
    bothDisabled,
    onewayDisabled,
    directionReason,
    reverseDisabled,
    reverseReason,
  } = directionState;
  const t = useTranslations("Graph.properties");

  return (
    <div className="space-y-3 rounded-md border border-border bg-card p-3">
      <SelectionHeader kind="edge" id={edge.id} />

      <EdgeEndpoints {...endpoints} direction={direction} />

      <EdgeDirectionField
        value={direction}
        bothDisabled={bothDisabled}
        onewayDisabled={onewayDisabled}
        reason={directionReason}
        onChange={(next) => onChange({ direction: next })}
      />

      <EdgeReverseButton
        isDisabled={reverseDisabled}
        reason={reverseReason}
        onPress={onReverse}
      />

      {connectsInternalPoints ? (
        <div className="space-y-2">
          {direction === "both" ? (
            <EdgeDirectionChangeableField
              directionChangeable={edge.data?.directionChangeable ?? false}
              onChange={onChange}
            />
          ) : null}
          <EdgeCapacityHintField
            key={edge.id}
            capacityHint={edge.data?.capacityHint}
            onChange={onChange}
          />
          <PropertyNotice level="info" message={t("routeControlPublishHint")} />
        </div>
      ) : null}
    </div>
  );
}
