"use client";

import * as React from "react";

// キーの見せ方を OS に合わせる：Mac は ⌘、それ以外（Windows など）は Ctrl。
// サーバーで描くときは OS が分からないので ⌘ で描き、ブラウザで開いたあとに合わせ直す（描き分けのずれを出さない）
const subscribe = () => () => {};
const detectMac = () =>
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");

export function useIsMac() {
  return React.useSyncExternalStore(subscribe, detectMac, () => true);
}

/** 文の中の ⌘ を、Mac 以外では Ctrl+ に置き換える（⌘⇧ は Ctrl+Shift+） */
export function toShortcutLabel(text: string, mac: boolean) {
  return mac
    ? text
    : text.replaceAll("⌘⇧", "Ctrl+Shift+").replaceAll("⌘", "Ctrl+");
}

/** 翻訳した文の ⌘ を、OS に合わせて見せる関数を返す */
export function useShortcutLabel() {
  const mac = useIsMac();
  return React.useCallback((text: string) => toShortcutLabel(text, mac), [mac]);
}
