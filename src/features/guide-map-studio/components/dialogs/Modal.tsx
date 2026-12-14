"use client";

import { Info } from "lucide-react";
import type * as React from "react";
import type { HeadingProps } from "react-aria-components";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useI18n } from "../../i18n/i18n";

// 画面の真ん中に出す小さな画面（tolo-web の Dialog。暗い背景つき）。
//  - 背景を押す・Esc で閉じる（onEscape があれば、Esc ではそちらを呼ぶ。中の確認だけを閉じたいときなど）
//  - 開いている間は、Tab キーで後ろの地図へフォーカスが出ない。閉じると開く前の場所へフォーカスが戻る
//  - 題は ModalTitle で付ける（読み上げで何の画面か分かるように、ダイアログと自動で結び付く）
// width は画面の幅、className は中身の並べ方（高さ・縦に並べるなど）

// tolo-web の Dialog は、広い画面で幅を sm:max-w-md（448px）に決めている。
// sm: を付けて指定しないとそちらが勝ち、広い表がはみ出すので、sm: 付きで上書きする
const WIDTH = {
  sm: "sm:max-w-sm",
  lg: "sm:max-w-lg",
  xl: "sm:max-w-xl",
  "2xl": "sm:max-w-2xl",
  "4xl": "sm:max-w-4xl",
} as const;

type ModalProps = {
  width: keyof typeof WIDTH;
  className?: string;
  onClose: () => void;
  onEscape?: () => void;
  children: React.ReactNode;
};

export function Modal({
  width,
  className,
  onClose,
  onEscape,
  children,
}: ModalProps) {
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      // 地図の選択を外す処理（キャンバスの外を触ったとき）から外す
      data-keep-selection
      overlayClassName="z-[70] bg-black/30"
      showCloseButton={false}
      className={cn(
        "w-[calc(100vw-2rem)] gap-0 rounded-lg bg-card p-5 text-card-foreground sm:rounded-lg",
        WIDTH[width],
      )}
    >
      {/* 中身を 1 つにまとめる（Dialog が子どもの間に入れるすき間を出さない） */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Esc を先に受け取り、ダイアログを閉じる代わりに onEscape を呼ぶ（キーボードの操作そのものはダイアログが受け持つ） */}
      <div
        // min-w-0：tolo-web の Dialog の中身はグリッドで並べるので、長い文字（マップ名など）があると、そのぶん広がってはみ出す。
        // ここで縮められるようにして、ダイアログの幅の中に収める
        className={cn("min-h-0 min-w-0", className)}
        onKeyDown={
          onEscape
            ? (e) => {
                if (e.key !== "Escape") return;
                e.stopPropagation();
                onEscape();
              }
            : undefined
        }
      >
        {children}
      </div>
    </Dialog>
  );
}

/**
 * ダイアログの用途の説明。長い説明はいつも出しておくと場所を取るので、
 * 「この画面について」を押したときだけ開く（見たい人だけが読めるように）
 */
export function ModalAbout({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <AccordionItem className={cn("mt-1 not-last:border-b-0", className)}>
      {/* w-fit：開け閉めの印（矢印）を文字のすぐ右に付ける */}
      <AccordionTrigger className="w-fit flex-none items-center justify-start gap-1 py-1 text-xs font-normal text-muted-foreground hover:text-foreground hover:no-underline">
        <Info className="size-3.5" />
        {t("この画面について")}
      </AccordionTrigger>
      <AccordionContent className="pb-1 text-xs leading-relaxed text-muted-foreground">
        {children}
      </AccordionContent>
    </AccordionItem>
  );
}

/** ダイアログの題（見た目はふつうの文字。tolo-web の見出しの太さ・大きさは使わない） */
export function ModalTitle({ className, ...props }: HeadingProps) {
  return (
    <DialogTitle
      level={2}
      className={cn(
        "flex items-center gap-2 text-base leading-normal font-normal tracking-normal",
        className,
      )}
      {...props}
    />
  );
}
