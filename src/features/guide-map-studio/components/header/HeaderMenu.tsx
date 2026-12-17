"use client";

import { ChevronDown, Info } from "lucide-react";
import * as React from "react";
import { Text } from "react-aria-components";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type HeaderMenuItem = {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  sub?: string;
  run: () => void;
  disabled?: boolean;
  /** この項目から新しいまとまりにする（文字があれば見出しも出す） */
  group?: string;
};

// 上の帯のメニュー（「ファイル」）。押すと下に項目が並び、選ぶと閉じる。
// メニューには項目の名前と説明の印（ⓘ）だけを並べてすっきりさせ、説明は、項目にカーソルを合わせたとき
// （矢印キーで移ったときも）だけ、メニューの横に出す。読み上げでは、説明を項目の説明として読む
export function HeaderMenu({
  label,
  icon: Icon,
  items,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  items: HeaderMenuItem[];
}) {
  // group の付いた項目で区切って、まとまり（見出し付き）に分ける
  const sections: { title: string; items: HeaderMenuItem[] }[] = [];
  for (const item of items) {
    if (sections.length === 0 || item.group !== undefined)
      sections.push({ title: item.group ?? "", items: [] });
    sections[sections.length - 1].items.push(item);
  }
  // 説明を出す項目：最後にカーソルを合わせた、または矢印キーで移った 1 つだけ（開き直すと消す）
  const [active, setActive] = React.useState<string | null>(null);
  return (
    <DropdownMenuTrigger onOpenChange={() => setActive(null)}>
      <Button
        variant="outline"
        aria-label={label}
        className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
      >
        <Icon className="size-4" />
        <span className="hidden min-[1200px]:inline">{label}</span>
        <ChevronDown className="size-3.5 opacity-60" />
      </Button>
      <DropdownMenu
        placement="bottom end"
        data-studio-popup
        aria-label={label}
        disabledKeys={items.filter((m) => m.disabled).map((m) => m.id)}
        onAction={(key) => items.find((m) => m.id === key)?.run()}
        className="w-56"
      >
        {sections.map((section, i) => [
          i > 0 && (
            <DropdownMenuSeparator key={`separator-${section.items[0].id}`} />
          ),
          <DropdownMenuGroup key={`section-${section.items[0].id}`}>
            {section.title && (
              <DropdownMenuLabel className="px-2 pt-1 pb-0.5 font-mono text-[10px] font-normal tracking-[0.12em] text-muted-foreground">
                {section.title}
              </DropdownMenuLabel>
            )}
            {section.items.map((m) => (
              <DropdownMenuItem
                key={m.id}
                id={m.id}
                textValue={m.label}
                className="gap-2.5 py-2 text-xs"
              >
                {({ isFocused, isHovered }) => (
                  <>
                    <m.icon className="size-4 shrink-0" />
                    <Text slot="label" className="min-w-0 flex-1 font-medium">
                      {m.label}
                    </Text>
                    {m.sub && (
                      <>
                        <Info
                          aria-hidden
                          className="size-3.5 shrink-0 text-muted-foreground"
                        />
                        <Text slot="description" className="sr-only">
                          {m.sub}
                        </Text>
                        {/* フォーカス（矢印キー）とカーソルは別々に見る（フォーカスのある項目にカーソルを戻したときも出し直す） */}
                        {isFocused && (
                          <Activate
                            key="focus"
                            onActive={() => setActive(m.id)}
                          />
                        )}
                        {isHovered && (
                          <Activate
                            key="hover"
                            onActive={() => setActive(m.id)}
                          />
                        )}
                        {active === m.id && <ItemTip text={m.sub} />}
                      </>
                    )}
                  </>
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>,
        ])}
      </DropdownMenu>
    </DropdownMenuTrigger>
  );
}

// 項目にカーソルが合った・矢印キーで移った瞬間に、その項目を「説明を出す項目」にする
function Activate({ onActive }: { onActive: () => void }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: 合った瞬間（出したとき）に 1 回だけ知らせる
  React.useEffect(() => {
    onActive();
  }, []);
  return null;
}

const TIP_WIDTH = 256;
const TIP_GAP = 8;

// 項目の説明の吹き出し。メニューの右（入らなければ左）に、項目と同じ高さで出す。
// メニューの中はスクロールで切れるので、画面のいちばん上の層（body）に出す。
// 読み上げは項目の説明（slot="description"）で済むので、吹き出しは読み上げない
function ItemTip({ text }: { text: string }) {
  const anchor = React.useRef<HTMLSpanElement>(null);
  const [pos, setPos] = React.useState<{ left: number; top: number } | null>(
    null,
  );
  React.useLayoutEffect(() => {
    const item = anchor.current?.closest('[role="menuitem"]');
    const menu = item?.closest('[role="menu"]') ?? item;
    if (!item || !menu) return;
    const r = item.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    const right = m.right + TIP_GAP;
    const left =
      right + TIP_WIDTH <= window.innerWidth - TIP_GAP
        ? right
        : Math.max(TIP_GAP, m.left - TIP_GAP - TIP_WIDTH);
    setPos({ left, top: r.top });
  }, []);
  return (
    <>
      <span ref={anchor} hidden />
      {pos &&
        createPortal(
          <div
            aria-hidden
            data-studio-popup
            className="pointer-events-none fixed z-[60] rounded-md bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground shadow-md ring-1 ring-foreground/10"
            style={{ left: pos.left, top: pos.top, width: TIP_WIDTH }}
          >
            {text}
          </div>,
          document.body,
        )}
    </>
  );
}
