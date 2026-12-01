"use client";

import type { CheckboxProps } from "react-aria-components";
import { composeRenderProps } from "react-aria-components";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

// チェックボックス（tolo-web の Checkbox）。
// 中の本物の <input> は、見えないように絶対配置（position: absolute）されている。
// 位置の基準（relative）が無いと、スクロールする箱の外（ページの下）に置かれ、
// 押してフォーカスが移ったときに、ブラウザがそこを見せようとして画面全体がずれる。
// そうならないよう、チェックボックス自身を基準にする
export function StudioCheckbox({ className, ...props }: CheckboxProps) {
  return (
    <Checkbox
      className={composeRenderProps(className, (c) => cn("relative", c))}
      {...props}
    />
  );
}
