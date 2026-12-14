"use client";

// マップのタブの整理：タブを一覧で見て、いらないタブを選んでまとめて削除する。
// 削除する前に、選んだタブの名前と件数をこの画面の中で確かめる（キャンセルすれば何も消さない）。全部は消せない（1 つは残す）

import { Layers, Trash2 } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { useI18n } from "../../i18n/i18n";
import type { StudioPage } from "../../type";
import { Modal, ModalTitle } from "./Modal";

type PagesManageDialogProps = {
  pages: StudioPage[];
  activePageId: string;
  pageName: (page: StudioPage, index: number) => string;
  onDelete: (ids: string[]) => void;
  onClose: () => void;
};

export function PagesManageDialog({
  pages,
  activePageId,
  pageName,
  onDelete,
  onClose,
}: PagesManageDialogProps) {
  const { t } = useI18n();
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const names = pages.map((p, i) => pageName(p, i));
  const pickedNames = pages.flatMap((p, i) =>
    picked.has(p.id) ? [names[i]] : [],
  );
  const all = picked.size === pages.length;
  // 削除の確かめ（選んだタブの名前と件数を見せる）。Esc では確かめだけを閉じる
  const [confirming, setConfirming] = React.useState(false);
  // 確かめからキャンセルで戻ったか（戻ったら「選んだタブを削除」にフォーカスを戻し、Esc などがダイアログに届くようにする）
  const [backFromConfirm, setBackFromConfirm] = React.useState(false);
  const back = () => {
    setConfirming(false);
    setBackFromConfirm(true);
  };
  if (confirming)
    return (
      <Modal
        width="lg"
        className="flex max-h-[calc(100dvh-5rem)] flex-col"
        onClose={onClose}
        onEscape={back}
      >
        <ModalTitle>
          <Trash2 className="size-4" />
          {t("次の {n}件のタブを削除しますか？", { n: picked.size })}
        </ModalTitle>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {t(
            "削除したタブは元に戻せません。必要なら、先に「書き出す」でファイルに残してください。",
          )}
        </p>
        <ul className="studio-thin-scroll mt-3 min-h-0 flex-1 list-disc overflow-y-auto rounded-md border py-2 pr-3 pl-8 text-sm">
          {pickedNames.map((name, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 同じ名前のタブもあるので、並び順で区別する（並びは変わらない）
            <li key={i}>{name}</li>
          ))}
        </ul>
        <div className="mt-4 flex shrink-0 justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            autoFocus
            onPress={back}
            className="h-8 px-3 text-xs"
          >
            {t("キャンセル")}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onPress={() => {
              onDelete([...picked]);
              onClose();
            }}
            className="h-8 gap-1.5 px-3 text-xs"
          >
            <Trash2 className="size-3.5" />
            {t("削除する（{n}件）", { n: picked.size })}
          </Button>
        </div>
      </Modal>
    );
  return (
    <Modal
      width="lg"
      className="flex max-h-[calc(100dvh-5rem)] flex-col"
      onClose={onClose}
    >
      <ModalTitle>
        <Layers className="size-4" />
        {t("マップのタブを整理")}
      </ModalTitle>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {t(
          "いらないタブを選んで、まとめて削除できます。全部は削除できません（1 つは残します）。",
        )}
      </p>
      <div className="mt-3 flex items-center gap-2 text-xs">
        <Button
          variant="outline"
          size="sm"
          onPress={() =>
            setPicked(
              picked.size > 0 ? new Set() : new Set(pages.map((p) => p.id)),
            )
          }
          className="h-7 px-2 text-xs font-normal"
        >
          {picked.size > 0 ? t("選択を外す") : t("すべて選ぶ")}
        </Button>
        <span className="ml-auto font-mono text-muted-foreground">
          {t("{n}件を選択中（全{total}件）", {
            n: picked.size,
            total: pages.length,
          })}
        </span>
      </div>
      <ul className="studio-thin-scroll mt-2 min-h-0 flex-1 divide-y overflow-y-auto rounded-md border">
        {pages.map((p, i) => (
          <li key={p.id} className="flex items-center gap-2 px-3 py-2">
            <CheckboxField
              isSelected={picked.has(p.id)}
              onChange={(on) =>
                setPicked((prev) => {
                  const next = new Set(prev);
                  if (on) next.add(p.id);
                  else next.delete(p.id);
                  return next;
                })
              }
              className="min-w-0 flex-1 gap-x-2"
              labelClassName="min-w-0 truncate text-sm font-normal"
            >
              {names[i]}
            </CheckboxField>
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {t("{f}フロア・{n}件", {
                f: p.doc.floors.length,
                n: p.doc.objects.length,
              })}
            </span>
            {p.id === activePageId && (
              <span className="shrink-0 text-[11px] text-primary">
                {t("表示中")}
              </span>
            )}
          </li>
        ))}
      </ul>
      {all && (
        <p className="mt-2 text-xs text-destructive">
          {t("全部のタブは削除できません。1 つは残してください。")}
        </p>
      )}
      <div className="mt-4 flex shrink-0 justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          onPress={onClose}
          className="h-8 px-3 text-xs"
        >
          {t("キャンセル")}
        </Button>
        <Button
          variant="destructive"
          size="sm"
          isDisabled={picked.size === 0 || all}
          autoFocus={backFromConfirm}
          onPress={() => setConfirming(true)}
          className="h-8 gap-1.5 px-3 text-xs"
        >
          <Trash2 className="size-3.5" />
          {t("選んだタブを削除（{n}件）", { n: picked.size })}
        </Button>
      </div>
    </Modal>
  );
}
