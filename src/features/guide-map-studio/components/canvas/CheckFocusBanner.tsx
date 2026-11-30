"use client";

import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { useCheck } from "../../hooks/useCheck";
import type { StudioState } from "../../hooks/useStudioState";
import { useI18n } from "../../i18n/i18n";

// チェックで移った項目：何が気になるのかを地図の上に出しておく（チェックに戻る・つなぎを開く・OK・閉じる）
export function CheckFocusBanner({
  s,
  runCheck,
  setCheckIgnored,
  checkFocus,
  setCheckFocus,
  focusMark,
}: {
  s: StudioState;
  runCheck: ReturnType<typeof useCheck>["runCheck"];
  setCheckIgnored: ReturnType<typeof useCheck>["setIgnored"];
  checkFocus: ReturnType<typeof useCheck>["focus"];
  setCheckFocus: ReturnType<typeof useCheck>["setFocus"];
  focusMark: ReturnType<typeof useCheck>["focusMark"];
}) {
  const {
    activePageId,
    setLinkOpen,
    setLinkTab,
    setLinkUnlinkedOnly,
    preview,
  } = s;
  const { t } = useI18n();
  return (
    <>
      {/* チェックで移った項目：何が気になるのかを地図の上に出しておく（閉じる・OK まで） */}
      {focusMark && !preview && (
        <div
          role="status"
          className="studio-fade absolute top-3 left-1/2 z-40 flex w-[min(34rem,calc(100%-2rem))] -translate-x-1/2 items-start gap-2 rounded-lg border border-l-4 bg-card px-3 py-2 text-xs shadow-[0_8px_24px_-12px_rgba(0,0,0,0.35)]"
          style={{ borderLeftColor: focusMark.color }}
        >
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{focusMark.message.title}</span>
            <span className="mt-0.5 block leading-relaxed text-muted-foreground">
              {focusMark.message.hint}
            </span>
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onPress={() => {
                  setCheckFocus(null);
                  runCheck(activePageId, false);
                }}
                className="h-7 px-2 text-xs"
              >
                {t("チェックに戻る")}
              </Button>
              {focusMark.linkTab && (
                <Button
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setLinkTab(focusMark.linkTab ?? "points");
                    setLinkUnlinkedOnly(false);
                    setLinkOpen(true);
                  }}
                  className="h-7 px-2 text-xs"
                >
                  {t("「つなぎ」を開く")}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onPress={() => {
                  if (checkFocus)
                    setCheckIgnored(checkFocus.pageId, checkFocus.issue, true);
                  setCheckFocus(null);
                }}
                className="h-7 gap-1 px-2 text-xs"
              >
                <Check className="size-3.5" />
                {t("OK（このままでよい）")}
              </Button>
            </span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            onPress={() => setCheckFocus(null)}
            aria-label={t("閉じる")}
            className="size-7 shrink-0 text-muted-foreground"
          >
            <X className="size-4" />
          </Button>
        </div>
      )}
    </>
  );
}
