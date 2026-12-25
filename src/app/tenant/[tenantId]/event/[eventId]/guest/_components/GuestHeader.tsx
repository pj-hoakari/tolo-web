"use client";

import { useTranslations } from "next-intl";
import { LocaleSelect } from "@/components/locale-select";
import { PwaInstall } from "@/components/pwa/pwa-install";
import { ThemeToggle } from "@/components/theme-toggle";
import { StaffMessageBell } from "@/features/guest/info/StaffMessageBell";

export type GuestHeaderProps = {
  eventName?: string;
  tenantId: string;
  eventId: string;
  showStaffMessages: boolean;
};

/**
 * ゲストページのヘッダー。スクロールしても上に残し、iPhone のノッチ・左右の欠けの分だけ内側に寄せる。
 */
export function GuestHeader({
  eventName,
  tenantId,
  eventId,
  showStaffMessages,
}: GuestHeaderProps) {
  const t = useTranslations("Guest");

  return (
    <header className="sticky top-0 z-30 border-b border-primary/12 bg-secondary/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex w-full max-w-md items-center justify-between gap-2 py-2 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
        <div className="min-w-0 flex-1">
          {eventName && (
            <p className="text-xs font-medium tracking-wide text-primary/55">
              {t("pageSubtitle")}
            </p>
          )}
          {/* スマホでは右側のボタン群で幅が狭くなるため、長い名前は 2 行までで省略する */}
          <h1 className="line-clamp-2 text-lg font-bold wrap-break-word text-primary sm:text-xl">
            {eventName || t("pageSubtitle")}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <PwaInstall compact />
          {showStaffMessages && (
            <StaffMessageBell tenantId={tenantId} eventId={eventId} />
          )}
          <LocaleSelect className="bg-secondary" />
          <ThemeToggle className="bg-secondary" />
        </div>
      </div>
    </header>
  );
}
