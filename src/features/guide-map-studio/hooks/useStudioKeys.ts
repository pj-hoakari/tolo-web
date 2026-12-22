"use client";

import * as React from "react";
import { TOOLS } from "../components/toolbar/tools";
import { GRID_SNAP } from "../utils/editing";
import type { StudioState } from "./useStudioState";

// キー操作（⌘Z・⌘C・道具のキー・矢印キーなど）、選択を外す（キャンバスの外の何もない所を触ったとき）、⌘ の押下
export function useStudioKeys(
  s: StudioState,
  x: {
    confirmOpen: boolean;
    check: unknown;
    /** 右上の「保存」と同じ（tolo-web に保存する） */
    saveToServer: () => Promise<void>;
    undo: () => void;
    redo: () => void;
    copySelected: (ids: string[]) => void;
    deleteSelected: (ids: string[]) => void;
    duplicateSelected: (ids: string[]) => void;
    pasteClipboard: () => void;
    toggleSide: (open?: boolean) => void;
    nudgeSelected: (ids: string[], dx: number, dy: number) => void;
  },
) {
  const {
    exportPicker,
    searchRef,
    historyList,
    setTool,
    selectedIds,
    setSelectedIds,
    setMenu,
    setDrawBox,
    linkOpen,
    listOpen,
    setShowInfo,
    setSpaceDown,
    helpOpen,
    setMetaDown,
    preview,
    objects,
    serverSave,
    hydrated,
  } = s;
  const {
    confirmOpen,
    check,
    saveToServer,
    undo,
    redo,
    copySelected,
    deleteSelected,
    duplicateSelected,
    pasteClipboard,
    toggleSide,
    nudgeSelected,
  } = x;
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // タブ・メニュー・選択欄など、React Aria の部品がもう受け取ったキー（矢印キーで項目を移るなど）は、地図の操作にしない
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        // ⌘S＝右上の「保存」と同じく tolo-web に保存する（ブラウザの「ページを保存」は出さない）。
        // 名前などを入力している途中でも保存できるよう、入力欄の判定より先に受け取る
        e.preventDefault();
        if (!hydrated || confirmOpen || serverSave === "saving") return;
        void saveToServer();
        return;
      }
      if (!hydrated) return;
      const el = document.activeElement;
      // スライダー（名前の大きさ・幅など）を動かした直後は、つまみ（type="range" の input）にフォーカスが残る。
      // 文字を打つ欄ではないので、⌘Z／⌘⇧Z はブラウザに任せず、地図の元に戻す／やり直しにする
      if (
        el instanceof HTMLInputElement &&
        !isTextEntry(el) &&
        (e.metaKey || e.ctrlKey) &&
        ["z", "y"].includes(e.key.toLowerCase()) &&
        !preview &&
        !confirmOpen
      ) {
        e.preventDefault();
        if (e.key.toLowerCase() === "y" || e.shiftKey) redo();
        else undo();
        return;
      }
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        // 右の設定で名前などを入力中でも、Esc で入力を終えて選択を外せる
        if (
          e.key === "Escape" &&
          el.closest("aside") &&
          selectedIds.length > 0
        ) {
          el.blur();
          setSelectedIds([]);
          setShowInfo(false);
          setMenu(null);
        }
        return;
      }
      if (
        helpOpen ||
        confirmOpen ||
        exportPicker ||
        check ||
        historyList ||
        listOpen ||
        linkOpen
      )
        return; // 使い方（Q&A）や書き出す選択などを開いている間は地図を操作しない
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        // ⌘F＝名前で探す
        e.preventDefault();
        searchRef.current?.querySelector("input")?.focus();
        return;
      }
      // プレビュー中は編集キーを無効化（Esc で情報カードを閉じるだけ）
      if (preview) {
        if (e.key === "Escape") {
          setShowInfo(false);
          setSelectedIds([]);
        }
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && (k === "z" || k === "y")) {
        e.preventDefault();
        if (k === "y" || e.shiftKey) redo();
        else undo();
      } else if (mod && k === "c") {
        if (selectedIds.length) {
          e.preventDefault();
          copySelected(selectedIds);
        }
      } else if (mod && k === "x") {
        if (selectedIds.length) {
          e.preventDefault();
          copySelected(selectedIds);
          deleteSelected(selectedIds);
        }
      } else if (mod && k === "v") {
        e.preventDefault();
        pasteClipboard();
      } else if (mod && k === "d") {
        e.preventDefault(); // ブラウザのブックマーク追加を止める
        if (selectedIds.length) duplicateSelected(selectedIds);
      } else if (mod && k === "a") {
        e.preventDefault();
        setSelectedIds(objects.filter((o) => !o.locked).map((o) => o.id));
      } else if (!mod && e.key === "\\") {
        // \ キーで右の設定を出す・しまう
        toggleSide();
      } else if (
        !mod &&
        !e.altKey &&
        TOOLS.some((x) => x.shortcut.toLowerCase() === k)
      ) {
        // 1文字のキーで道具を選ぶ（V＝選択、R＝部屋・区画、A＝範囲 など）
        const next = TOOLS.find((x) => x.shortcut.toLowerCase() === k);
        if (next) setTool(next.key);
      } else if (e.code === "Space") {
        e.preventDefault();
        setSpaceDown(true);
      } else if (e.key === "Escape") {
        setDrawBox(null);
        setSelectedIds([]);
        setMenu(null);
        setTool("select");
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        deleteSelected(selectedIds);
      } else if (
        selectedIds.length > 0 &&
        (e.key === "ArrowLeft" ||
          e.key === "ArrowRight" ||
          e.key === "ArrowUp" ||
          e.key === "ArrowDown")
      ) {
        e.preventDefault();
        // Alt を押しながらなら 1px ずつ（細かく合わせる）。Shift なら大きく
        const step = e.altKey ? 1 : (e.shiftKey ? 2 : 1) * GRID_SNAP;
        nudgeSelected(
          selectedIds,
          e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0,
          e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0,
        );
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  });
  // 選択中に、キャンバスの外の「何もない所」を触ったら選択を外す。
  // ボタン・入力欄・右の設定パネル・メニューは選択中の項目を操作するので外さない。
  React.useEffect(() => {
    if (selectedIds.length === 0) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      // React Aria の部品（タブ・メニューの項目など）は button ではないので、役割（role）でも見分ける。
      // メニューや選択欄を開いている間は、外側を押しても（閉じるだけで）選択は外さない
      if (
        !t ||
        t.closest(
          "[data-keep-selection], button, input, select, textarea, label, a, [role=tab], [role=menuitem], [role=option], [role=radio]",
        ) ||
        document.querySelector("[data-studio-popup]")
      )
        return;
      setSelectedIds([]);
      setShowInfo(false);
      setMenu(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [selectedIds.length, setSelectedIds, setMenu, setShowInfo]);
  // ⌘ の押下状態（入力欄にフォーカスがあっても・プレビュー中も追う）
  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "Meta") setMetaDown(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "Meta" || !e.metaKey) setMetaDown(false);
    };
    // ⌘+Tab などでウィンドウを離れると keyup が来ないので、離れた時点で解除する
    const reset = () => {
      setMetaDown(false);
      setSpaceDown(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
    };
  }, [setSpaceDown, setMetaDown]);
}

// 文字を打つ欄か（スライダー・チェックボックスなどは文字を打たないので、⌘Z を地図の元に戻すにしてよい）
const NON_TEXT_INPUTS = new Set([
  "range",
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "color",
  "file",
]);
function isTextEntry(el: HTMLInputElement) {
  return !NON_TEXT_INPUTS.has(el.type);
}
