"use client";

import * as React from "react";
import { useI18n } from "../i18n/i18n";
import type { GuideMapDoc, StudioPage } from "../type";
import { uniqueName } from "../utils/editing";
import { emptyDoc, genId } from "../utils/guideMapDoc";
import type { useHistory } from "./useHistory";
import type { RoutePreview } from "./useRoutePreview";
import type { StudioState } from "./useStudioState";

// マップのタブ（エクセルのシートのように、別々のマップを並べて作れる）：切り替え・新規・開く・複製・名前・並べ替え・削除と元に戻す
export function usePages(
  s: StudioState,
  x: {
    fitView: (d: GuideMapDoc, floorId?: string, keepZoom?: boolean) => void;
    switchPageHistory: ReturnType<typeof useHistory>["switchPageHistory"];
    forgetPageHistory: ReturnType<typeof useHistory>["forgetPageHistory"];
    setRouteGoal: RoutePreview["setRouteGoal"];
    setPreviewCrowd: RoutePreview["setPreviewCrowd"];
  },
) {
  const {
    doc,
    setDoc,
    pages,
    setPages,
    activePageId,
    setActivePageId,
    setPageMenu,
    deletedPage,
    setDeletedPage,
    setSelectedIds,
    setMarquee,
    setMenu,
    setFloorMenu,
    setDrawBox,
    setShowInfo,
    setNotice,
    setGuides,
    dragRef,
    setEditing,
  } = s;
  const {
    fitView,
    switchPageHistory,
    forgetPageHistory,
    setRouteGoal,
    setPreviewCrowd,
  } = x;
  const { t } = useI18n();
  // --- マップのタブ（エクセルのシートのように、別々のマップを並べて作れる） ---
  const pageName = (p: StudioPage, i: number) =>
    p.name || t("マップ{n}", { n: i + 1 });
  // 全部のタブ（表示中のタブは、いま編集している中身にする）
  const livePages = pages.map((p) =>
    p.id === activePageId ? { ...p, doc } : p,
  );
  // 名前の無いタブ（最初の「マップ1」など）は、並びの番号で名前を出している。
  // 並べ替え・削除・複製で番号がずれて名前が変わらないよう、その前にいまの名前で決めておく
  const withNames = (ps: StudioPage[]) =>
    ps.some((p) => !p.name)
      ? ps.map((p, i) => (p.name ? p : { ...p, name: pageName(p, i) }))
      : ps;
  const isBlank = (d: GuideMapDoc) =>
    d.objects.length === 0 && d.floors.length <= 1 && !d.floors[0]?.image;
  // 作業中の状態（選択・メニュー・道案内の選択など）を片付ける
  const resetWork = () => {
    setSelectedIds([]);
    setShowInfo(false);
    setDrawBox(null);
    setMarquee(null);
    setMenu(null);
    setFloorMenu(null);
    setGuides(null);
    setRouteGoal("");
    setPreviewCrowd({});
    dragRef.current = null;
    setEditing(false);
  };
  // タブを切り替える（list＝追加・削除したあとのタブ一覧）。表示中のマップは pages に書き戻し、履歴はタブごとに入れ替える
  const goPage = (id: string, list: StudioPage[] = pages) => {
    const base = list.map((p) => (p.id === activePageId ? { ...p, doc } : p));
    const target = base.find((p) => p.id === id);
    if (!target) return;
    setPages(base);
    setPageMenu(null);
    if (id === activePageId) return;
    switchPageHistory(id, activePageId); // 切り替えは「元に戻す」の対象にしない
    setActivePageId(id);
    setDoc(target.doc);
    resetWork();
    fitView(target.doc);
  };
  // 「マップ3」のように、まだ使っていない番号の名前
  const nextPageName = () => {
    const used = new Set(pages.map((p, i) => pageName(p, i)));
    let n = pages.length + 1;
    while (used.has(t("マップ{n}", { n }))) n++;
    return t("マップ{n}", { n });
  };
  // 新しいマップ。kind＝"building"（建物：1F から階を増やしていく）／"single"（会場：階の無い屋外などを1枚で作る）
  // どちらも書き出す形は同じで、「会場」は階が1つだけで名前が「会場」のマップ（tolo-web にはこの名前が出る）
  // 新規作成：白紙のマップを新しいタブで作る（建物でも屋外の会場でも同じ。階の名前・数はあとから変えられる）
  const newPage = () => {
    const id = genId("p");
    goPage(id, [...pages, { id, name: nextPageName(), doc: emptyDoc() }]);
  };
  // 見本・読み込んだファイルを開く。いまのタブが白紙ならそこへ入れ、何かあれば新しいタブにする。
  // 作り方の見本（sample）は、自分のマップと分けるため、いつも新しいタブで開く
  const openDoc = (
    d: GuideMapDoc,
    name: string,
    { sample = false }: { sample?: boolean } = {},
  ) => {
    if (!sample && isBlank(doc)) {
      setDoc(d); // 白紙からの置き換えは ⌘Z で戻せる
      resetWork();
      fitView(d);
      return;
    }
    const id = genId("p");
    const unique = uniqueName(
      name,
      pages.map((p, k) => pageName(p, k)),
      (n) => `${name} (${n})`,
    );
    goPage(id, [
      ...pages,
      { id, name: unique, doc: d, ...(sample ? { sample: true } : {}) },
    ]);
    setNotice(t("新しいタブ「{name}」で開きました", { name: unique }));
  };
  const duplicatePage = (id: string) => {
    const i = pages.findIndex((p) => p.id === id);
    if (i < 0) return;
    const src = id === activePageId ? doc : pages[i].doc;
    const used = pages.map((p, k) => pageName(p, k));
    const base0 = pageName(pages[i], i);
    const copy: StudioPage = {
      id: genId("p"),
      name: uniqueName(t("{name}（コピー）", { name: base0 }), used, (n) =>
        t("{name}（コピー{n}）", { name: base0, n }),
      ),
      doc: structuredClone(src),
    };
    const base = withNames(pages);
    goPage(copy.id, [...base.slice(0, i + 1), copy, ...base.slice(i + 1)]);
  };
  const renamePage = (id: string, name: string) =>
    setPages((ps) => ps.map((p) => (p.id === id ? { ...p, name } : p)));
  const movePage = (id: string, to: number) => {
    setPages((ps) => {
      const from = ps.findIndex((p) => p.id === id);
      if (from < 0) return ps;
      const next = [...withNames(ps)];
      const [p] = next.splice(from, 1);
      next.splice(
        Math.max(0, Math.min(next.length, to > from ? to - 1 : to)),
        0,
        p,
      );
      return next.every((x, i) => x === ps[i]) ? ps : next;
    });
    setPageMenu(null);
  };
  const deletePage = (id: string) => {
    setPageMenu(null);
    if (pages.length <= 1) return;
    const i = pages.findIndex((p) => p.id === id);
    if (i < 0) return;
    const d = id === activePageId ? doc : pages[i].doc;
    // 確認は出さず、消したあと数秒だけ「元に戻す」を出す
    setDeletedPage({
      page: { ...pages[i], name: pageName(pages[i], i), doc: d },
      index: i,
      wasActive: id === activePageId,
    });
    const rest = withNames(pages).filter((p) => p.id !== id);
    forgetPageHistory(id);
    if (id === activePageId) {
      // 消したタブの右（無ければ左）を表示する。消すタブの履歴は持ち越さない
      const target = rest[Math.min(i, rest.length - 1)];
      const nextId = target.id;
      switchPageHistory(nextId);
      setPages(rest);
      setActivePageId(nextId);
      setDoc(target.doc);
      resetWork();
      fitView(target.doc);
    } else setPages(rest);
  };
  // タブをまとめて消す（タブの整理から。確かめてから呼ぶので、元に戻すは出さない）。
  // 全部は消せない（1 つは残す）。表示中のタブを消すときは、残ったタブのうち近いものを表示する
  const deletePages = (ids: string[]) => {
    const drop = new Set(ids);
    const named = withNames(pages);
    const rest = named.filter((p) => !drop.has(p.id));
    if (rest.length === 0 || rest.length === pages.length) return;
    setPageMenu(null);
    setDeletedPage(null);
    for (const id of drop) forgetPageHistory(id);
    if (drop.has(activePageId)) {
      const i = pages.findIndex((p) => p.id === activePageId);
      const target =
        named.slice(i + 1).find((p) => !drop.has(p.id)) ??
        [...named.slice(0, i)].reverse().find((p) => !drop.has(p.id)) ??
        rest[0];
      switchPageHistory(target.id);
      setPages(rest);
      setActivePageId(target.id);
      setDoc(target.doc);
      resetWork();
      fitView(target.doc);
    } else setPages(rest);
    setNotice(t("{n}件のタブを削除しました", { n: drop.size }));
  };
  // 消したタブを元の位置に戻す
  const restorePage = () => {
    if (!deletedPage) return;
    const { page, index, wasActive } = deletedPage;
    setDeletedPage(null);
    const base = withNames(pages);
    const list = [...base.slice(0, index), page, ...base.slice(index)];
    if (wasActive) goPage(page.id, list);
    else setPages(list);
  };
  React.useEffect(() => {
    if (!deletedPage) return;
    const timer = window.setTimeout(() => setDeletedPage(null), 8000);
    return () => window.clearTimeout(timer);
  }, [deletedPage, setDeletedPage]);
  return {
    pageName,
    livePages,
    withNames,
    isBlank,
    resetWork,
    goPage,
    nextPageName,
    newPage,
    openDoc,
    duplicatePage,
    renamePage,
    movePage,
    deletePage,
    deletePages,
    restorePage,
  };
}
