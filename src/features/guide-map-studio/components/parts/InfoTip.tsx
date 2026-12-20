"use client";

import { Info } from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import { PopoverDialog } from "@/components/ui/popover-dialog";
import { useI18n } from "../../i18n/i18n";

// 説明のチップ（ⓘ）。長い説明文で右の設定の行を取らないよう、見出しの横に小さなボタンだけを置き、
// 押したときに説明を開く（もう一度押す・Esc・外を押すと閉じる）。キーボードでも開ける
export function InfoTip({
  label,
  children,
}: {
  /** 何の説明か（「色」など）。ボタン・開いた説明の読み上げ名（「色の説明」）と、説明の見出しに使う */
  label: string;
  /** 説明（文字だけでも、段落を並べてもよい） */
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <PopoverTrigger>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={t("{label}の説明", { label })}
        className="size-5 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
      >
        <Info className="size-3.5" />
      </Button>
      {/* 開いている間も、地図で選んでいる物を外さない（data-keep-selection） */}
      <Popover
        placement="bottom start"
        data-keep-selection
        data-studio-popup
        className="w-64 max-w-[calc(100vw-2rem)] gap-0 p-3 text-xs"
      >
        <PopoverDialog
          aria-label={t("{label}の説明", { label })}
          className="space-y-1.5 leading-relaxed text-muted-foreground"
        >
          <p className="font-medium text-foreground">{label}</p>
          {children}
        </PopoverDialog>
      </Popover>
    </PopoverTrigger>
  );
}
