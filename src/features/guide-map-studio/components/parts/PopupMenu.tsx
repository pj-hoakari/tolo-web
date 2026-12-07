"use client";

import * as React from "react";
import type { Key } from "react-aria-components";
import { Menu, MenuPopover } from "@/components/ui/menu-popover";
import { cn } from "@/lib/utils";

// 右クリックメニュー（tolo-web の Menu）。x・y の位置に出し、画面からはみ出すときは内側へずらす。
//  - 矢印キーで項目を移り、Enter で選ぶ。Esc・外を押す（右クリックも）と閉じる
//  - 項目を選ぶと閉じて、フォーカスが戻ってから onAction を呼ぶ
//  - 開いている間は、地図の選択を外す処理から外す（data-studio-popup）
type PopupMenuProps = {
  x: number;
  y: number;
  /** 読み上げ用の名前 */
  label: string;
  onClose: () => void;
  onAction: (key: Key) => void;
  disabledKeys?: Iterable<Key>;
  className?: string;
  children: React.ReactNode;
};

export function PopupMenu({
  x,
  y,
  label,
  onClose,
  onAction,
  disabledKeys,
  className,
  children,
}: PopupMenuProps) {
  // メニューを付ける目印（押した位置の大きさの無い点）
  const anchorRef = React.useRef<HTMLDivElement>(null);
  // 開いている間に右クリックしたら、ブラウザのメニューを出さずに閉じる（もう一度右クリックすると、そこに開く）
  React.useEffect(() => {
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener("contextmenu", onContext, true);
    return () => window.removeEventListener("contextmenu", onContext, true);
  }, [onClose]);
  return (
    <>
      <div
        ref={anchorRef}
        aria-hidden
        className="pointer-events-none fixed size-0"
        style={{ left: x, top: y }}
      />
      <MenuPopover
        triggerRef={anchorRef}
        isOpen
        onOpenChange={(open) => !open && onClose()}
        placement="bottom start"
        offset={0}
        containerPadding={8}
        data-keep-selection
        data-studio-popup
        className="max-h-[calc(100vh-16px)] bg-card"
      >
        <Menu
          aria-label={label}
          autoFocus="first"
          disabledKeys={disabledKeys}
          onAction={(key) => {
            onClose();
            // メニューを閉じると、開く前の場所（タブなど）へフォーカスが戻る（次の描画で）。
            // そのあとで動かす。先に動かすと、「名前を変更」で出した入力欄からフォーカスが外れて、すぐ閉じてしまう
            window.requestAnimationFrame(() =>
              window.requestAnimationFrame(() => onAction(key)),
            );
          }}
          className={cn("studio-thin-scroll p-1.5 text-xs", className)}
        >
          {children}
        </Menu>
      </MenuPopover>
    </>
  );
}
