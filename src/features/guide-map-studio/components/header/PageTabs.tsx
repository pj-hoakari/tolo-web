"use client";

import { Layers, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "../../i18n/i18n";
import type { StudioPage } from "../../type";
import { Hint } from "../parts/Hint";
import { SheetTabList } from "../parts/SheetTabList";

// マップのタブ（エクセルのシートのように、別々のマップを切り替える）。
// ドラッグで並べ替え・ダブルクリックで名前を変更・右クリックでメニュー。
// どのタブを表示するかは、外側の <Tabs>（本体）が受け持つ
export function PageTabs({
  pages,
  pageName,
  editingPageId,
  onEdit,
  onRename,
  onMove,
  onMenu,
  onAdd,
  onManage,
  onClose,
}: {
  pages: StudioPage[];
  pageName: (page: StudioPage, index: number) => string;
  /** 名前を編集中のタブ */
  editingPageId: string | null;
  /** 名前の編集を始める・終える（null） */
  onEdit: (id: string | null) => void;
  onRename: (id: string, name: string) => void;
  /** 指定した位置の前へ移す */
  onMove: (id: string, to: number) => void;
  onMenu: (x: number, y: number, id: string) => void;
  onAdd: () => void;
  /** タブの整理（一覧で選んでまとめて削除）を開く */
  onManage: () => void;
  /** タブの右上の × で、そのタブを削除する（確かめてから） */
  onClose: (id: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex min-w-[6.5rem] items-center gap-1">
      <SheetTabList
        label={t("マップのタブ")}
        tabs={pages.map((p, i) => ({ id: p.id, name: pageName(p, i) }))}
        editingId={editingPageId}
        hint={t(
          "ドラッグで並べ替え／ダブルクリックで名前を変更／右クリックでメニュー",
        )}
        inputLabel={t("マップ名")}
        maxLength={30}
        onEdit={onEdit}
        onRename={onRename}
        onMove={onMove}
        onMenu={onMenu}
        onClose={onClose}
        closeLabel={(name) => t("「{name}」のタブを削除", { name })}
        className="min-w-0"
        tabClassName="h-8 max-w-44 rounded-md text-xs text-muted-foreground hover:bg-accent/60 selected:bg-accent selected:font-medium selected:text-primary"
        inputClassName="h-8 w-36 rounded-md border-2 border-primary bg-transparent px-3 text-xs font-medium"
      />
      <Hint text={t("新しいマップのタブを追加")}>
        <Button
          variant="ghost"
          size="icon"
          onPress={onAdd}
          aria-label={t("新しいマップのタブを追加")}
          className="size-7 shrink-0 text-muted-foreground"
        >
          <Plus className="size-3.5" />
        </Button>
      </Hint>
      {/* タブが 2 つ以上あるときだけ（1 つは消せないので） */}
      {pages.length > 1 && (
        <Hint text={t("マップのタブを整理")}>
          <Button
            variant="ghost"
            size="icon"
            onPress={onManage}
            aria-label={t("マップのタブを整理")}
            className="size-7 shrink-0 text-muted-foreground"
          >
            <Layers className="size-3.5" />
          </Button>
        </Hint>
      )}
    </div>
  );
}
