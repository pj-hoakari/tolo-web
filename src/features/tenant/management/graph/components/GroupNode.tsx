"use client";

import { type NodeProps, NodeResizer } from "@xyflow/react";
import { LogIn, LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { useContext } from "react";
import { localeLabels } from "@/i18n/locale";
import type { GroupNodeType } from "../type";
import { GROUP_MIN_HEIGHT, GROUP_MIN_WIDTH } from "../utils/groups";
import {
  GraphNodeLabelEditingContext,
  GroupResizeCommitContext,
} from "./canvasContexts";
import { InlineNodeLabel } from "./InlineNodeLabel";

const FRAME_CLASS = {
  join: "border-solid border-(--graph-selection) bg-(--graph-selection)/15",
  leave: "border-dotted border-foreground bg-transparent",
  selected: "border-dashed border-(--graph-selection) bg-(--graph-selection)/5",
  idle: "border-dashed border-muted-foreground/50 bg-foreground/[0.04] hover:border-muted-foreground/70",
};

/**
 * 論理グルーピング（階・建物など）のコンテナ。
 * ポイントをドラッグして入れる/出すことで所属が変わる。
 * ルートの端点にはならないため、接続ハンドルを持たない。
 */
export function GroupNode({ id, data, selected }: NodeProps<GroupNodeType>) {
  // ラベルの編集言語はポイントと共通のコンテキストから受け取る
  const labelEditing = useContext(GraphNodeLabelEditingContext);
  const onResizeCommit = useContext(GroupResizeCommitContext);
  const editable = labelEditing !== undefined;
  const t = useTranslations("Graph.node");
  const frame = data.dropPreview?.[0] ?? (selected ? "selected" : "idle");

  return (
    <div
      className={`h-full w-full rounded-xl border-2 transition-colors ${FRAME_CLASS[frame]}`}
    >
      {editable ? (
        <NodeResizer
          isVisible={selected}
          minWidth={GROUP_MIN_WIDTH}
          minHeight={GROUP_MIN_HEIGHT}
          onResizeEnd={(_, params) =>
            onResizeCommit?.(id, {
              width: params.width,
              height: params.height,
            })
          }
        />
      ) : null}
      {/* ラベルは点線の上辺に重ねて置き、グループ内部のヒット領域を塞がない */}
      <div className="absolute top-0 left-3 z-10 max-w-[calc(100%-1.5rem)] -translate-y-1/2">
        <InlineNodeLabel
          id={id}
          kind="group"
          appearance="box"
          label={data.label ?? ""}
          isFallback={data.labelIsFallback ?? false}
          editValue={
            labelEditing ? (data.labels[labelEditing.locale] ?? "") : undefined
          }
          languageName={
            labelEditing ? localeLabels[labelEditing.locale] : undefined
          }
          onUpdate={labelEditing?.onUpdate}
          onEditStart={
            labelEditing ? () => labelEditing.onSelect(id) : undefined
          }
        />
        {data.dropPreview ? (
          <div className="pointer-events-none absolute top-1/2 left-full ml-2 flex origin-left -translate-y-1/2 scale-(--graph-badge-scale) gap-1">
            {data.dropPreview.map((effect) => {
              const Icon = effect === "join" ? LogIn : LogOut;
              return (
                <div
                  key={effect}
                  className={`flex items-center gap-1 rounded-md border-2 bg-card px-2 py-0.5 text-sm font-semibold whitespace-nowrap text-foreground shadow-sm ${
                    effect === "join"
                      ? "border-(--graph-selection)"
                      : "border-dotted border-foreground"
                  }`}
                >
                  <Icon aria-hidden className="size-4" />
                  {effect === "join" ? t("dropJoin") : t("dropLeave")}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
