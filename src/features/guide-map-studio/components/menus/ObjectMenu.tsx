"use client";

import { Copy, Eye, EyeOff, Lock, LockOpen, Trash2 } from "lucide-react";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useI18n } from "../../i18n/i18n";
import type { Floor, PaletteKey } from "../../type";
import { PALETTE, PALETTE_KEYS } from "../../utils/guideMapDoc";
import { PopupMenu } from "../parts/PopupMenu";
import { KindIcon } from "../parts/StudioIcons";

// 地図の物の右クリックメニュー：複製・削除・案内から外す・固定・別の階へコピー・色を変える
export function ObjectMenu({
  x,
  y,
  count,
  allLocked,
  excludable,
  allExcluded,
  otherFloors,
  selectedColor,
  colorKeys = PALETTE_KEYS,
  onClose,
  onDuplicate,
  onDelete,
  onLock,
  onExclude,
  onCopyToFloor,
  onColor,
}: {
  x: number;
  y: number;
  /** 選んでいる物の数 */
  count: number;
  /** 選んでいる物が全部固定されているか */
  allLocked: boolean;
  /** 選んでいる物のうち、案内から外せる場所（部屋・区画・目印。階段・エレベーターは目的地ではないので除く）の数 */
  excludable: number;
  /** 外せる場所が全部、案内から外されているか */
  allExcluded: boolean;
  /** コピー先にできる、ほかの階 */
  otherFloors: Floor[];
  selectedColor: PaletteKey | null | undefined;
  /** 「色を変える」に並べる色（範囲だけを選んでいるときは、範囲だけの色） */
  colorKeys?: PaletteKey[];
  onClose: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onLock: (locked: boolean) => void;
  onExclude: (excluded: boolean) => void;
  onCopyToFloor: (floorId: string) => void;
  onColor: (color: PaletteKey) => void;
}) {
  const { t } = useI18n();
  const countLabel = count > 1 ? t("（{n}件）", { n: count }) : "";
  const ITEM = "gap-2 text-xs";
  const HEADER = "px-2 pt-1 pb-0.5 text-xs font-normal text-muted-foreground";
  return (
    <PopupMenu
      x={x}
      y={y}
      label={t("選んでいる物のメニュー")}
      onClose={onClose}
      onAction={(key) => {
        const k = String(key);
        if (k === "duplicate") onDuplicate();
        else if (k === "delete") onDelete();
        else if (k === "lock") onLock(!allLocked);
        else if (k === "exclude") onExclude(!allExcluded);
        else if (k.startsWith("floor:")) onCopyToFloor(k.slice(6));
        else if (k.startsWith("color:")) onColor(k.slice(6) as PaletteKey);
      }}
      className="w-48"
    >
      <DropdownMenuGroup>
        <DropdownMenuItem id="duplicate" textValue={t("複製")} className={ITEM}>
          <Copy className="size-3.5" />
          {t("複製")}
          {countLabel}
        </DropdownMenuItem>
        <DropdownMenuItem id="delete" textValue={t("削除")} className={ITEM}>
          <Trash2 className="size-3.5" />
          {t("削除")}
          {countLabel}
        </DropdownMenuItem>
        {/* 案内から外す（全部外していれば、案内に戻す）。外せる場所を選んでいるときだけ出す */}
        {excludable > 0 && (
          <DropdownMenuItem
            id="exclude"
            textValue={allExcluded ? t("案内に戻す") : t("案内から外す")}
            className={ITEM}
          >
            {allExcluded ? (
              <Eye className="size-3.5" />
            ) : (
              <EyeOff className="size-3.5" />
            )}
            {allExcluded ? t("案内に戻す") : t("案内から外す")}
            {excludable > 1 ? t("（{n}件）", { n: excludable }) : ""}
          </DropdownMenuItem>
        )}
        {allLocked ? (
          <DropdownMenuItem
            id="lock"
            textValue={t("固定を外す")}
            className={ITEM}
          >
            <LockOpen className="size-3.5" />
            {t("固定を外す")}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            id="lock"
            textValue={t("固定する（動かないようにする）")}
            className={ITEM}
          >
            <Lock className="size-3.5" />
            {t("固定する（動かないようにする）")}
          </DropdownMenuItem>
        )}
      </DropdownMenuGroup>
      {otherFloors.length > 0 && (
        <DropdownMenuGroup className="mt-1 border-t pt-1">
          <DropdownMenuLabel className={HEADER}>
            {t("別の階へコピー")}
          </DropdownMenuLabel>
          {otherFloors.map((f) => (
            <DropdownMenuItem
              key={f.id}
              id={`floor:${f.id}`}
              textValue={t("{floor}へコピー", { floor: f.name })}
              className={ITEM}
            >
              <Copy className="size-3.5" />
              {t("{floor}へコピー", { floor: f.name })}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      )}
      {/* 色は小さな四角を並べる（矢印キーで順に移れる） */}
      <DropdownMenuGroup className="mt-1 flex flex-wrap gap-1 border-t px-2 pt-1 pb-1">
        <DropdownMenuLabel className={cn(HEADER, "w-full px-0")}>
          {t("色を変える")}
        </DropdownMenuLabel>
        {colorKeys.map((k) => (
          <DropdownMenuItem
            key={k}
            id={`color:${k}`}
            textValue={t(PALETTE[k].label)}
            aria-label={t(PALETTE[k].label)}
            className={cn(
              "size-5 justify-center rounded-md border p-0 focus:bg-transparent focus:ring-2 focus:ring-ring",
              selectedColor === k && "ring-2 ring-primary ring-offset-1",
            )}
            style={{ background: PALETTE[k].fill }}
          >
            <KindIcon kind={k} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </PopupMenu>
  );
}
