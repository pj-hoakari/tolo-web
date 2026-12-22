import { Network, Spline, SquareDashed } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { DEFAULT_NODE_TYPE } from "../nodeTypes";
import type { NodeType } from "../type";
import { type LabelLocaleBindings, LabelLocaleMenu } from "./LabelLocaleMenu";
import { NodeTypeIcon } from "./NodeTypeIcon";

export type GraphEditorToolbarProps = LabelLocaleBindings & {
  onAddNode: (type: NodeType) => void;
  onAddGroup: () => void;
  isAddingRoute: boolean;
  onToggleAddRoute: (adding: boolean) => void;
  onAutoAlign: () => void;
  onSave: () => void;
  onPublish: () => void;
  saveStatus:
    | "idle"
    | "saving"
    | "saved"
    | "publishing"
    | "published"
    | "failed";
  canPublish: boolean;
  hasUnpublishedChanges: boolean;
};

/**
 * グラフ構造を編集するときのツールバー
 * （ポイント・グループ追加・ラベル言語・自動整列・保存）
 */
export function GraphEditorToolbar({
  onAddNode,
  onAddGroup,
  isAddingRoute,
  onToggleAddRoute,
  onAutoAlign,
  onSave,
  onPublish,
  saveStatus,
  canPublish,
  hasUnpublishedChanges,
  labelLocale,
  onChangeLabelLocale,
  labelCounts,
  labelTargetCount,
}: GraphEditorToolbarProps) {
  const t = useTranslations("Graph.editor");
  const tType = useTranslations("Graph.nodeType");
  const tMenu = useTranslations("Graph.contextMenu");
  const busy = saveStatus === "saving" || saveStatus === "publishing";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2">
      <p className="shrink-0 text-sm font-semibold text-foreground">
        {t("title")}
      </p>
      <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
        {(
          [
            { type: DEFAULT_NODE_TYPE, label: t("point") },
            { type: "EXTERNAL", label: tType("EXTERNAL") },
          ] as const
        ).map(({ type, label }) => (
          <Button
            key={type}
            variant="outline"
            size="sm"
            onPress={() => onAddNode(type)}
            aria-label={t("addNode", { type: label })}
            className="gap-1.5"
          >
            <span className="text-muted-foreground">+</span>
            <NodeTypeIcon type={type} />
            {label}
          </Button>
        ))}
        <Toggle
          variant="outline"
          size="sm"
          isSelected={isAddingRoute}
          onChange={onToggleAddRoute}
          className="selected:border-(--graph-selection) selected:bg-(--graph-selection) selected:text-white gap-1.5"
        >
          <Spline aria-hidden className="size-4 shrink-0" />
          {tMenu("addEdge")}
        </Toggle>
        <Button
          variant="outline"
          size="sm"
          onPress={onAddGroup}
          className="gap-1.5"
        >
          <span className="text-muted-foreground">+</span>
          <SquareDashed aria-hidden className="size-4 shrink-0" />
          {t("addGroup")}
        </Button>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:ml-1 sm:border-l sm:border-border sm:pl-2">
          <LabelLocaleMenu
            labelLocale={labelLocale}
            onChangeLabelLocale={onChangeLabelLocale}
            labelCounts={labelCounts}
            labelTargetCount={labelTargetCount}
          />
          <Button
            variant="outline"
            size="sm"
            onPress={onAutoAlign}
            className="gap-1.5"
          >
            <Network aria-hidden className="size-4 shrink-0" />
            {t("autoAlign")}
          </Button>
          <span role="status" className="text-sm text-muted-foreground">
            {saveStatus === "saved"
              ? t("saved")
              : saveStatus === "published"
                ? t("published")
                : hasUnpublishedChanges && t("unpublishedChanges")}
          </span>
          <Button
            size="sm"
            variant={canPublish ? "outline" : "default"}
            onPress={onSave}
            isPending={saveStatus === "saving"}
            isDisabled={busy}
          >
            {t("save")}
          </Button>
          {canPublish && (
            <Button
              size="sm"
              onPress={onPublish}
              isPending={saveStatus === "publishing"}
              isDisabled={busy || !hasUnpublishedChanges}
            >
              {t("publish")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
