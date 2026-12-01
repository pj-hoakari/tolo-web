import type * as React from "react";

// マウスを重ねたときに出す短い説明（ブラウザの title）。
// tolo-web のボタン（React Aria）は title を受け取らないので、外側の要素に付ける。
// display: contents なので、並べ方には影響しない。text が無ければ何も付けない。
// （src/components/ui に Tooltip が入ったら、そちらに置き換える）
export function Hint({
  text,
  children,
}: {
  text: string | undefined;
  children: React.ReactNode;
}) {
  if (!text) return <>{children}</>;
  return (
    <span title={text} className="contents">
      {children}
    </span>
  );
}
