"use client";

import type * as React from "react";
import type { HeadingProps } from "react-aria-components";
import {
  DialogContent,
  DialogOverlay,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// 画面の真ん中に出す小さな画面（tolo-web の Dialog。暗い背景つき）。
//  - 背景を押す・Esc で閉じる（onEscape があれば、Esc ではそちらを呼ぶ。中の確認だけを閉じたいときなど）
//  - 開いている間は、Tab キーで後ろの地図へフォーカスが出ない。閉じると開く前の場所へフォーカスが戻る
//  - 題は ModalTitle で付ける（読み上げで何の画面か分かるように、ダイアログと自動で結び付く）
// width は画面の幅、className は中身の並べ方（高さ・縦に並べるなど）

const WIDTH = {
  sm: "max-w-sm",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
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
    <DialogOverlay
      isOpen
      onOpenChange={(open) => !open && onClose()}
      // 地図の選択を外す処理（キャンバスの外を触ったとき）から外す
      data-keep-selection
      className="z-[70] bg-black/30"
    >
      <DialogContent
        closeButton={false}
        className={cn(
          "w-[calc(100vw-2rem)] gap-0 rounded-lg bg-card p-5 sm:rounded-lg md:w-[calc(100vw-2rem)]",
          WIDTH[width],
        )}
      >
        {/* 中身を 1 つにまとめる（Dialog が子どもの間に入れるすき間を出さない） */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: Esc を先に受け取り、ダイアログを閉じる代わりに onEscape を呼ぶ（キーボードの操作そのものはダイアログが受け持つ） */}
        <div
          className={cn("min-h-0", className)}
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
      </DialogContent>
    </DialogOverlay>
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
