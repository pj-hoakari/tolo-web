"use client";

import { Languages } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Selection } from "react-aria-components";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isLocale, type Locale, localeLabels, locales } from "@/i18n/locale";

/** ラベル言語メニューに渡す props（エディタ・ビューアのツールバー共通） */
export type LabelLocaleBindings = {
  /** ラベルの表示・編集対象の言語（ポイント・グループで共通） */
  labelLocale: Locale;
  onChangeLabelLocale: (locale: Locale) => void;
  /** ロケールごとの、ラベルが設定済みのポイント・グループ数 */
  labelCounts: Record<string, number>;
  /** ラベルを持つ要素（ポイント・グループ）の総数（設定状況の分母） */
  labelTargetCount: number;
};

/**
 * ラベル（ポイント・グループ共通）の表示・編集言語を切り替えるメニュー。
 * 各言語のラベル設定状況（設定済み数 / 要素総数）を並記する。
 * UI の表示言語（LocaleSelect）とは独立して切り替えられる。
 */
export function LabelLocaleMenu({
  labelLocale,
  onChangeLabelLocale,
  labelCounts,
  labelTargetCount,
}: LabelLocaleBindings) {
  const t = useTranslations("Graph.labelLanguage");

  const handleSelectionChange = (keys: Selection) => {
    if (keys === "all") return;
    const next = [...keys][0];
    if (typeof next !== "string" || !isLocale(next) || next === labelLocale) {
      return;
    }
    onChangeLabelLocale(next);
  };

  return (
    <DropdownMenuTrigger>
      <Button variant="outline" size="sm" className="gap-1.5">
        <Languages aria-hidden className="size-4 shrink-0" />
        <span>
          {t.rich("label", {
            language: localeLabels[labelLocale],
            lang: (chunks) => <span lang={labelLocale}>{chunks}</span>,
          })}
        </span>
      </Button>
      <DropdownMenu
        placement="bottom end"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[labelLocale]}
        onSelectionChange={handleSelectionChange}
      >
        {locales.map((item) => (
          <DropdownMenuItem key={item} id={item} textValue={localeLabels[item]}>
            <span className="flex w-full items-center justify-between gap-4">
              <span lang={item}>{localeLabels[item]}</span>
              <span className="text-xs text-muted-foreground">
                {t("labeledPointCount", {
                  count: labelCounts[item] ?? 0,
                  total: labelTargetCount,
                })}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenu>
    </DropdownMenuTrigger>
  );
}
