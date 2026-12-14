"use client";

// 書き出すマップを選ぶ（タブが2つ以上のときだけ出す）

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "../../i18n/i18n";
import type { StudioPage } from "../../type";
import { Modal, ModalTitle } from "./Modal";

type ExportPickerDialogProps = {
  pages: StudioPage[];
  activePageId: string;
  pageName: (p: StudioPage, i: number) => string;
  onPick: (id: string) => void;
  onClose: () => void;
};

export function ExportPickerDialog({
  pages,
  activePageId,
  pageName,
  onPick,
  onClose,
}: ExportPickerDialogProps) {
  const { t } = useI18n();
  return (
    // マップが多くても画面に収め、一覧だけを縦にスクロールする（題と「キャンセル」はいつも見える）
    <Modal
      width="lg"
      className="flex max-h-[calc(100dvh-5rem)] flex-col"
      onClose={onClose}
    >
      <ModalTitle>{t("どのマップを書き出しますか？")}</ModalTitle>
      <p className="mt-1 text-xs text-muted-foreground">
        {t("選んだタブのマップを1つのファイルとして保存します。")}
      </p>
      <ul className="studio-thin-scroll -mx-1 mt-4 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1 py-1">
        {pages.map((p, i) => {
          const d = p.doc;
          return (
            <li key={p.id}>
              <Button
                variant="outline"
                // 表示中のマップから選べるように、そこへフォーカスを置く
                autoFocus={p.id === activePageId}
                onPress={() => onPick(p.id)}
                className="h-auto w-full min-w-0 justify-start gap-3 px-3 py-2.5 text-left font-normal whitespace-normal"
              >
                <Download className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  {/* 長い名前は省かずに折り返す（どのマップか全部読めるように。区切りの無い英字の長い名前も途中で折る） */}
                  <span className="block text-sm font-medium [overflow-wrap:anywhere]">
                    {pageName(p, i)}
                  </span>
                  <span className="block font-mono text-[11px] text-muted-foreground">
                    {t("{f}フロア・{n}件", {
                      f: d.floors.length,
                      n: d.objects.length,
                    })}
                  </span>
                </span>
                {p.id === activePageId && (
                  <span className="shrink-0 text-[11px] text-primary">
                    {t("表示中")}
                  </span>
                )}
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex shrink-0 justify-end">
        <Button
          variant="outline"
          size="sm"
          onPress={onClose}
          className="h-8 px-3 text-xs"
        >
          {t("キャンセル")}
        </Button>
      </div>
    </Modal>
  );
}
