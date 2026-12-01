"use client";

import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";
import { useI18n } from "../../i18n/i18n";
import type { PaletteKey } from "../../type";
import { PALETTE } from "../../utils/guideMapDoc";
import { Hint } from "./Hint";
import { KindIcon } from "./StudioIcons";

// 色（場所の種類）えらびのボタン（tolo-web の Toggle）。種類にはマークを重ね、選んでいるときは枠を光らせる。
// 大きさは className で決める
export function ColorSwatch({
  k,
  selected = false,
  onPick,
  className,
}: {
  k: PaletteKey;
  selected?: boolean;
  onPick: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  const label = t(PALETTE[k].label);
  return (
    <Hint text={label}>
      <Toggle
        isSelected={selected}
        // 選んでいる色をもう一度押しても、外さずにその色のままにする
        onChange={onPick}
        aria-label={label}
        className={cn(
          "selected:bg-transparent h-auto rounded-md border p-0 hover:bg-transparent",
          className,
          "selected:ring-2 selected:ring-primary selected:ring-offset-1",
        )}
        style={{ background: PALETTE[k].fill }}
      >
        <KindIcon kind={k} />
      </Toggle>
    </Hint>
  );
}
