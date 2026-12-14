"use client";

import {
  ArrowLeft,
  ArrowRight,
  Copy,
  LayoutTemplate,
  Pencil,
  Trash2,
} from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useI18n } from "../../i18n/i18n";
import { PopupMenu } from "../parts/PopupMenu";

// タブ（マップのタブ・階のタブ）の右クリックメニュー：名前を変更・左右へ移動・複製・削除
export function TabMenu({
  x,
  y,
  label,
  index,
  count,
  deleteBlockedTitle,
  onClose,
  onRename,
  onMove,
  onDuplicate,
  onAddWithOutline,
  onDelete,
}: {
  x: number;
  y: number;
  /** 読み上げ用の名前（どのタブのメニューか） */
  label: string;
  /** そのタブの並び順（0 から） */
  index: number;
  /** タブの数 */
  count: number;
  /** 最後の 1 つで削除できないときの説明 */
  deleteBlockedTitle: string;
  onClose: () => void;
  onRename: () => void;
  /** 指定した位置の前へ移す（右へ 1 つ動かすときは index + 2） */
  onMove: (to: number) => void;
  onDuplicate: () => void;
  /** 階のタブだけ：この階の建物の外枠を引き継いで、新しい階を足す（外枠が無ければ undefined） */
  onAddWithOutline?: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const disabled = [
    index <= 0 && "left",
    index >= count - 1 && "right",
    count <= 1 && "delete",
  ].filter((k): k is string => Boolean(k));
  const ITEM = "gap-2 text-xs";
  return (
    <PopupMenu
      x={x}
      y={y}
      label={label}
      onClose={onClose}
      disabledKeys={disabled}
      onAction={(key) => {
        if (key === "rename") onRename();
        else if (key === "left") onMove(index - 1);
        else if (key === "right") onMove(index + 2);
        else if (key === "duplicate") onDuplicate();
        else if (key === "outline") onAddWithOutline?.();
        else if (key === "delete") onDelete();
      }}
      className="w-52"
    >
      <DropdownMenuItem
        id="rename"
        textValue={t("名前を変更")}
        className={ITEM}
      >
        <Pencil className="size-3.5" />
        {t("名前を変更")}
      </DropdownMenuItem>
      <DropdownMenuItem id="left" textValue={t("左へ移動")} className={ITEM}>
        <ArrowLeft className="size-3.5" />
        {t("左へ移動")}
      </DropdownMenuItem>
      <DropdownMenuItem id="right" textValue={t("右へ移動")} className={ITEM}>
        <ArrowRight className="size-3.5" />
        {t("右へ移動")}
      </DropdownMenuItem>
      <DropdownMenuItem id="duplicate" textValue={t("複製")} className={ITEM}>
        <Copy className="size-3.5" />
        {t("複製")}
      </DropdownMenuItem>
      {onAddWithOutline && (
        <DropdownMenuItem
          id="outline"
          textValue={t("外枠を引き継いで階を追加")}
          className={ITEM}
        >
          <LayoutTemplate className="size-3.5" />
          {t("外枠を引き継いで階を追加")}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem id="delete" textValue={t("削除")} className={ITEM}>
        <Trash2 className="size-3.5" />
        <span className="min-w-0">
          {t("削除")}
          {/* 最後の 1 つで消せないときは、その理由を添える */}
          {count <= 1 && (
            <span className="block text-[11px] leading-snug text-muted-foreground">
              {deleteBlockedTitle}
            </span>
          )}
        </span>
      </DropdownMenuItem>
    </PopupMenu>
  );
}
