"use client";

// 上の帯の「使い方」ボタン（使い方の中身は、開いたときに読み込む）

import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "../../i18n/i18n";
import { Hint } from "../parts/Hint";

// compact＝スタジオの上の帯用（小さめ。狭い画面では「？」だけ）
export function StudioHelpButton({
  onClick,
  compact = false,
}: {
  onClick: () => void;
  compact?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Hint text={t("使い方")}>
      <Button
        variant="outline"
        onPress={onClick}
        aria-label={t("使い方")}
        className={
          compact
            ? "h-8 shrink-0 gap-1.5 px-2.5 text-xs"
            : "h-9 gap-1.5 px-3 text-sm"
        }
      >
        <HelpCircle className="size-4" />
        <span className={compact ? "hidden min-[1680px]:inline" : undefined}>
          {t("使い方")}
        </span>
      </Button>
    </Hint>
  );
}
