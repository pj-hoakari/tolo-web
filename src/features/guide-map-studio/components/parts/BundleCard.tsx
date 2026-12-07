"use client";

import { Group, MousePointerClick, Ungroup } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "../../i18n/i18n";
import { BUNDLE } from "../../utils/shared";

// グループ（並んだエレベーターなど）に入っている物を選んだときに、右の設定の上に出す印。
// 地図の上の囲みと同じ色にして、どのグループの設定を変えているかが分かるようにする。スタジオの中だけの機能
export function BundleCard({
  count,
  typeName,
  allSelected,
  onSelectAll,
  onUngroup,
}: {
  /** グループに入っている数（階段・エレベーターの組の数） */
  count: number;
  /** 種類の名前（エレベーターなど）。違う種類が混ざっているときは無し */
  typeName?: string;
  /** グループの全部を選んでいるか */
  allSelected: boolean;
  onSelectAll: () => void;
  onUngroup: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      className="mb-3 space-y-2 rounded-lg border-2 border-dashed p-2.5 text-xs"
      style={{ borderColor: BUNDLE }}
    >
      <div className="flex items-center gap-1.5 font-medium">
        <Group className="size-3.5" style={{ color: BUNDLE }} />
        {typeName
          ? t("グループ：{type} {n}つ", { type: typeName, n: count })
          : t("グループ：{n}つ", { n: count })}
      </div>
      <p className="leading-relaxed text-muted-foreground">
        {allSelected
          ? t(
              "まとめて動かせます。名前・種類・大きさなどの設定は、1 つを選んで変えると全部に反映されます。",
            )
          : t(
              "名前・種類・つながる階・大きさ・色・つなぎ（グラフとの結び付け）などは、グループの全部にまとめて反映します。位置は 1 つずつ変えられます。",
            )}
      </p>
      <p className="leading-relaxed text-muted-foreground">
        {t(
          "グループは編集のためだけの印で、保存してもお客さんの画面には出ません。",
        )}
      </p>
      <div className="flex flex-wrap gap-1">
        {!allSelected && (
          <Button
            variant="outline"
            size="sm"
            onPress={onSelectAll}
            className="h-auto gap-1 px-2 py-1 text-xs font-normal"
          >
            <MousePointerClick className="size-3.5" />
            {t("まとめて選ぶ")}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onPress={onUngroup}
          className="h-auto gap-1 px-2 py-1 text-xs font-normal"
        >
          <Ungroup className="size-3.5" />
          {t("グループを解く")}
        </Button>
      </div>
    </div>
  );
}
