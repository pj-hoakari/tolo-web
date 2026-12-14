"use client";

import { Search, X } from "lucide-react";
import * as React from "react";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TextField } from "@/components/ui/textfield";
import { useI18n } from "../i18n/i18n";
import { SECTIONS_EN } from "./sectionsEn";
import { SECTIONS_JA } from "./sectionsJa";

// 案内マップ・スタジオの使い方（Q&A）。地図を作る人向けに、専門用語を使わず、画面に出ている言葉で説明する。
// 知りたいことを検索・カテゴリから探せる。「困ったとき」には、使っていてつまずきやすい点をまとめている。

// React ノードから検索用の文字を取り出す
function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node))
    return textOf(node.props.children);
  return "";
}

export function StudioHelpDialog({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n();
  const [query, setQuery] = React.useState("");
  const q = query.trim().toLowerCase();
  const sections = (lang === "ja" ? SECTIONS_JA : SECTIONS_EN)
    .map((s) => ({
      ...s,
      items: q
        ? s.items.filter((it) =>
            `${it.q} ${textOf(it.a)} ${it.keywords ?? ""}`
              .toLowerCase()
              .includes(q),
          )
        : s.items,
    }))
    .filter((s) => s.items.length > 0);

  return (
    <Dialog
      isOpen
      onOpenChange={(open) => !open && onClose()}
      // 地図の選択を外す処理（キャンバスの外を触ったとき）から外す
      data-keep-selection
      overlayClassName="z-[70] bg-black/20"
      showCloseButton={false}
      // 画面の広さに合わせて広げる（広い画面では一度に多く読める。狭い画面でも閉じるボタンと本文が画面に収まる）。
      // tolo-web の Dialog は広い画面で幅を sm:max-w-md に決めているので、sm: 以上の幅は sm: 付きで上書きする
      className="top-4 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] translate-y-0 flex-col gap-0 overflow-hidden rounded-md bg-card p-0 sm:top-[5dvh] sm:max-h-[90dvh] sm:max-w-3xl sm:rounded-md xl:max-w-5xl"
    >
      {/* 中身（ダイアログの中の section）は高さが決まらないので、ここにも同じ上限を付けて、本文だけをスクロールさせる */}
      <div className="flex max-h-[calc(100dvh-2rem)] min-h-0 flex-1 flex-col sm:max-h-[90dvh]">
        <div className="flex items-center gap-3 border-b px-4 py-4 sm:px-8 sm:py-6">
          <DialogTitle
            level={2}
            className="flex-1 text-2xl leading-normal font-normal tracking-[0.06em]"
          >
            {t("使い方")}
          </DialogTitle>
          <span className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground">
            Q&amp;A
          </span>
          <Button
            variant="ghost"
            size="icon"
            onPress={onClose}
            aria-label={t("閉じる")}
            className="ml-2 size-8 text-muted-foreground"
          >
            <X className="size-4" />
          </Button>
        </div>
        <div className="border-b px-4 py-3 sm:px-8 sm:py-4">
          <TextField
            type="search"
            // 開いたときに、すぐ知りたいことを入力できるようにする
            autoFocus
            value={query}
            onChange={setQuery}
            aria-label={t("知りたいことを入力")}
            className="flex items-center gap-2 rounded-md border border-input px-3"
          >
            <Search className="size-4 text-muted-foreground" />
            <Input
              placeholder={t(
                "知りたいことを入力（例：コピー、階段、そろえる）",
              )}
              className="h-9 flex-1 border-0 bg-transparent px-0 py-0 focus:ring-0 focus:ring-offset-0"
            />
          </TextField>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-8 sm:py-6">
          {sections.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t(
                "「{q}」に当てはまる質問がありません。別のことばで探してみてください。",
                { q: query },
              )}
            </p>
          ) : (
            sections.map((s) => (
              <section key={s.title} className="mb-8 last:mb-0">
                <h3 className="mb-2 font-mono text-[11px] font-normal tracking-[0.16em] text-muted-foreground">
                  {s.title}
                </h3>
                <div className="divide-y border-y">
                  {s.items.map((it) => (
                    // 探しているときは、当てはまる答えを開いておく（探し始め・やめたときに開き直す）
                    <AccordionItem
                      key={`${it.q}:${q ? "found" : "all"}`}
                      defaultExpanded={Boolean(q)}
                      className="min-w-0"
                    >
                      <AccordionTrigger className="gap-3 rounded-none px-1 py-3.5 text-left text-sm font-normal hover:bg-accent/60 hover:no-underline">
                        <span className="font-mono text-xs text-primary">
                          Q
                        </span>
                        <span className="flex-1">{it.q}</span>
                      </AccordionTrigger>
                      <AccordionContent>
                        <div className="studio-fade flex gap-3 px-1 pb-1 text-sm leading-loose text-muted-foreground">
                          <span className="font-mono text-xs leading-loose text-foreground">
                            A
                          </span>
                          <div className="flex-1">{it.a}</div>
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </Dialog>
  );
}
