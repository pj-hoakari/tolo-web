import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/utils";
import { type LabelLocaleBindings, LabelLocaleMenu } from "./LabelLocaleMenu";

export type GraphViewerToolbarProps = LabelLocaleBindings & {
  /** 編集ページのパス。未指定なら編集への導線を出さない */
  editHref?: string;
  onSave: () => void;
  saveStatus: "idle" | "saving" | "saved" | "failed";
};

/** 表示専用ビューのツールバー（ラベル言語・編集ページへの導線・紐づけの保存） */
export function GraphViewerToolbar({
  editHref,
  onSave,
  saveStatus,
  labelLocale,
  onChangeLabelLocale,
  labelCounts,
  labelTargetCount,
}: GraphViewerToolbarProps) {
  const t = useTranslations("Graph.viewer");
  const tEditor = useTranslations("Graph.editor");

  return (
    <div className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2">
      <p className="shrink-0 text-sm font-semibold text-foreground">
        {t("title")}
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <LabelLocaleMenu
          labelLocale={labelLocale}
          onChangeLabelLocale={onChangeLabelLocale}
          labelCounts={labelCounts}
          labelTargetCount={labelTargetCount}
        />
        {editHref ? (
          <Link href={editHref} variant="outline" size="sm" className="gap-1.5">
            <Pencil aria-hidden className="size-3.5" />
            {t("edit")}
          </Link>
        ) : null}
        <div className="ml-1 flex items-center gap-2 border-l border-border pl-2">
          <span
            role="status"
            className={cn(
              "text-sm",
              saveStatus === "failed"
                ? "text-destructive"
                : "text-muted-foreground",
            )}
          >
            {saveStatus === "saved"
              ? tEditor("saved")
              : saveStatus === "failed"
                ? tEditor("saveFailed")
                : null}
          </span>
          <Button
            size="sm"
            onPress={onSave}
            isPending={saveStatus === "saving"}
          >
            {t("save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
