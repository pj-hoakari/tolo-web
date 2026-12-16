"use client";

import { X } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { FloorNameInput } from "./Fields";

// エクセルのシートのようなタブの並び（tolo-web の Tabs）。マップのタブと階のタブで使う。
//  - 押す・矢印キーで移って Enter：そのタブを表示する（選ぶのは外側の <Tabs> が受け持つ）
//  - ドラッグで並べ替え・ダブルクリックで名前を変更・右クリックでメニュー（タブの中の文字で受け取る）
//  - 名前を変えている間は、タブの中に入力欄を出す（入力欄の中のキーでは、タブは切り替わらない）
//  - onClose を渡すと、カーソルを合わせたタブの右上に削除（×）を出す（キーボードでは、タブで Delete キー）。
//    × はマウスのためのもので、Tab キーでは止まらない（タブの並びは 1 つの止まり所にしておく）

export type SheetTab = {
  id: string;
  name: string;
  /** 名前の後ろに付ける印（道案内が通る階など） */
  extra?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
};

export function SheetTabList({
  label,
  tabs,
  editingId,
  editable = true,
  hint,
  inputLabel,
  maxLength,
  onEdit,
  onRename,
  onMove,
  onMenu,
  onClose,
  closeLabel,
  className,
  tabClassName,
  inputClassName,
}: {
  /** 読み上げ用の名前（タブの並び） */
  label: string;
  tabs: SheetTab[];
  /** 名前を変えているタブ */
  editingId: string | null;
  /** 並べ替え・名前の変更・メニューを使えるか（プレビュー中は使えない） */
  editable?: boolean;
  /** マウスを重ねたときの説明 */
  hint?: string;
  /** 名前の入力欄の読み上げ用の名前 */
  inputLabel?: string;
  maxLength?: number;
  /** 名前の変更を始める・終える（null） */
  onEdit: (id: string | null) => void;
  onRename: (id: string, name: string) => void;
  /** 指定した位置の前へ移す */
  onMove: (id: string, to: number) => void;
  onMenu: (x: number, y: number, id: string) => void;
  /** タブを削除する（確かめるのは呼ぶ側）。渡さなければ × は出さない */
  onClose?: (id: string) => void;
  /** × の読み上げ名（タブの名前を受け取る） */
  closeLabel?: (name: string) => string;
  className?: string;
  /** タブの見た目（選んでいるときは selected: で書く） */
  tabClassName?: string;
  inputClassName?: string;
}) {
  // 並べ替え（ドラッグ中）。to＝入れる位置
  const [drag, setDrag] = React.useState<{
    id: string;
    to: number | null;
  } | null>(null);
  // マウスのホイール（縦）でも、横に並んだタブを左右に送れるようにする（横に動かせるときだけ受け取る）
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.deltaX !== 0 || el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  // 削除できるのは、タブが 2 つ以上あるときだけ（1 つは残す）
  const closable = Boolean(onClose) && editable && tabs.length > 1;
  // キーボード：タブにフォーカスがあるときの Delete（Mac の delete＝Backspace も）で、× と同じく削除する
  const closeRef = React.useRef({ closable, tabs, onClose });
  closeRef.current = { closable, tabs, onClose };
  React.useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      const { closable, tabs, onClose } = closeRef.current;
      if (!closable || (e.key !== "Delete" && e.key !== "Backspace")) return;
      const target = e.target as HTMLElement;
      const tab = target.closest('[role="tab"]');
      if (!tab || target.closest("input")) return;
      const index = [...el.querySelectorAll('[role="tab"]')].indexOf(tab);
      const id = tabs[index]?.id;
      if (!id) return;
      e.preventDefault();
      onClose?.(id);
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, []);
  return (
    <TabsList
      ref={listRef}
      aria-label={label}
      className={cn(
        // 横一列のタブなので、横にだけスクロールする（縦のスクロールバーは出さない）
        "studio-thin-scroll h-auto items-center justify-start gap-1 overflow-x-auto overflow-y-hidden rounded-none bg-transparent p-0 text-inherit",
        className,
      )}
    >
      {tabs.map((tab, i) => (
        <TabsTrigger
          key={tab.id}
          id={tab.id}
          className={cn(
            "group/sheet-tab selected:shadow-none relative shrink-0 p-0 font-normal whitespace-nowrap",
            tabClassName,
            tab.className,
            drag?.id === tab.id && "opacity-40",
            // 入れる位置の目印（タブの左／右に縦線）
            drag &&
              drag.to === i &&
              "before:absolute before:top-0 before:-left-1 before:h-full before:w-0.5 before:rounded before:bg-primary",
            drag &&
              drag.to === i + 1 &&
              i === tabs.length - 1 &&
              "after:absolute after:top-0 after:-right-1 after:h-full after:w-0.5 after:rounded after:bg-primary",
          )}
          style={tab.style}
          // × の読み上げ名がタブの名前に混ざらないよう、× を出すタブは名前だけで呼ぶ
          aria-label={closable ? tab.name : undefined}
        >
          {editingId === tab.id ? (
            <FloorNameInput
              name={tab.name}
              label={inputLabel}
              maxLength={maxLength}
              autoFocus
              onCommit={(name) => onRename(tab.id, name)}
              onDone={() => onEdit(null)}
              className={inputClassName}
            />
          ) : (
            // biome-ignore lint/a11y/noStaticElementInteractions: マウスでの並べ替え・名前の変更・メニュー（キーボードでは、タブを選んでから右クリックのメニューと同じことを上の帯でできる）
            <span
              draggable={editable}
              title={editable ? hint : undefined}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", tab.id);
                e.dataTransfer.effectAllowed = "move";
                setDrag({ id: tab.id, to: null });
              }}
              onDragOver={(e) => {
                if (!drag) return;
                e.preventDefault();
                const r = e.currentTarget.getBoundingClientRect();
                const to = e.clientX < r.left + r.width / 2 ? i : i + 1;
                if (drag.to !== to) setDrag({ ...drag, to });
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag && drag.to !== null) onMove(drag.id, drag.to);
                setDrag(null);
              }}
              onDragEnd={() => setDrag(null)}
              onDoubleClick={() => editable && onEdit(tab.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (editable) onMenu(e.clientX, e.clientY, tab.id);
              }}
              className={cn(
                "flex h-full min-w-0 items-center gap-1 px-3",
                closable && "pr-5",
              )}
            >
              <span className="truncate">{tab.name}</span>
              {tab.extra}
            </span>
          )}
          {closable && editingId !== tab.id && (
            <Button
              variant="ghost"
              size="icon-xs"
              excludeFromTabOrder
              aria-label={closeLabel?.(tab.name) ?? tab.name}
              onPress={() => onClose?.(tab.id)}
              className="absolute top-0.5 right-0.5 size-4 rounded-full p-0 text-muted-foreground opacity-0 group-hover/sheet-tab:opacity-100 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100"
            >
              <X className="size-3" />
            </Button>
          )}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
