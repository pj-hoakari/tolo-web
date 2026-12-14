"use client";

import type * as React from "react";
import { useIsMac } from "../hooks/useShortcutLabel";

// 使い方（Q&A）の 1 問と、そのまとまり。a（答え）は画面に出す文で、キーや画面の言葉を強調して書く
export type QA = { q: string; a: React.ReactNode; keywords?: string };
export type Section = { title: string; items: QA[] };

// キー。⌘ は Mac 以外では Ctrl と見せる
export const K = ({ children }: { children: React.ReactNode }) => {
  const mac = useIsMac();
  return (
    <kbd className="rounded-md border px-1 py-0.5 font-mono text-[11px]">
      {!mac && children === "⌘" ? "Ctrl" : children}
    </kbd>
  );
};
export const B = ({ children }: { children: React.ReactNode }) => (
  <b className="font-medium text-foreground">{children}</b>
);
