"use client";

import { EyeOff } from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import { useI18n } from "../../i18n/i18n";
import { InfoTip } from "./InfoTip";

// 案内から外すボタン（使っていない教室・テナント募集中など）。
// 外した場所は地図には出すが、お客さんの目的地には出さない（データでは closed）。
// 1 つ選んでいるときと、まとめて選んでいるとき（count＝外せる場所の数）の両方で使う
export function ExcludeToggle({
  excluded,
  onChange,
  count,
}: {
  /** 外しているか（まとめて選んでいるときは、全部外しているか） */
  excluded: boolean;
  onChange: (excluded: boolean) => void;
  /** まとめて選んでいるとき、外せる場所の数 */
  count?: number;
}) {
  const { t } = useI18n();
  const countLabel = count && count > 1 ? t("（{n}件）", { n: count }) : "";
  return (
    <div className="flex items-center gap-1">
      <Toggle
        variant="outline"
        isSelected={excluded}
        onChange={onChange}
        className="selected:border-primary selected:bg-accent selected:text-primary h-auto min-w-0 flex-1 justify-start gap-1.5 px-2 py-1.5 text-xs font-normal"
      >
        <EyeOff className="size-3.5" />
        {excluded
          ? t("案内から外しています（押すと案内に戻す）")
          : t("案内から外す")}
        {countLabel}
      </Toggle>
      {/* 説明はチップにたたむ（押すと開く） */}
      <InfoTip label={t("案内から外す")}>
        <p>
          {t(
            "使っていない教室・テナント募集中など、案内したくない場所に使います。",
          )}
        </p>
        <p>
          {t(
            "地図には出しますが、お客さんの目的地には出しません。誘導のプレビューとチェックでも使いません。",
          )}
        </p>
      </InfoTip>
    </div>
  );
}
