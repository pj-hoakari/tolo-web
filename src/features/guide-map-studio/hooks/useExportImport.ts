"use client";

import * as React from "react";
import { useI18n } from "../i18n/i18n";
import type { GuidanceGraph, GuideMapDoc, StudioPage } from "../type";
import { dropDanglingStart } from "../utils/editing";
import { autoLinkGraph } from "../utils/graphAutoLink";
import { normalizeDoc } from "../utils/guideMapDoc";
import {
  detectFile,
  fromGuideMapLayout,
  sampleGuideMapDoc,
  toGuideMapLayout,
} from "../utils/guideMapIO";
import { floorSvg, resolveMapColors } from "../utils/guideMapSvg";
import type { StudioState } from "./useStudioState";

// 書き出し・読み込み・見本・印刷（グリッドは含まれない＝tolo-web には出ない）
export function useExportImport(
  s: StudioState,
  x: {
    pageName: (p: StudioPage, i: number) => string;
    openDoc: (
      d: GuideMapDoc,
      name: string,
      options?: { sample?: boolean },
    ) => void;
    attachGraph: (g: GuidanceGraph, opts?: { quiet?: boolean }) => void;
    notify: (message: string) => Promise<void>;
  },
) {
  const { doc, pages, activePageId, exportDone, setExportDone } = s;
  const { pageName, openDoc, attachGraph, notify } = x;
  const { t } = useI18n();
  // --- 書き出し・読み込み（グリッドは含まれない＝tolo-web には出ない） ---
  // ファイル名の日付は、この端末の日付（toISOString は世界標準時なので、日本の朝だと前の日になってしまう）
  const localDate = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  // 書き出すのは1つのマップ（GuideMapDoc）だけ。タブが2つ以上のときは、どれを書き出すか先に選んでもらう
  // tolo-web の案内マップの形（groups・groupId・pointId・言語ごとの名前）で書き出す。末尾の改行まで付け、整形チェックが通るようにする
  const exportDoc = (d: GuideMapDoc, name?: string) => {
    const out = toGuideMapLayout(dropDanglingStart(d));
    const blob = new Blob([`${JSON.stringify(out, null, 2)}\n`], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safe = name?.replace(/[\\/:*?"<>|\s]+/g, "_");
    a.download = `guide-map-layout-${safe ? `${safe}-` : ""}${localDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportDone(true);
  };
  // そのタブの地図を書き出す（タブが2つ以上なら、ファイル名にタブの名前を入れる）
  const exportPageDoc = (pageId: string) => {
    const i = pages.findIndex((p) => p.id === pageId);
    if (i < 0) return;
    exportDoc(
      pageId === activePageId ? doc : pages[i].doc,
      pages.length > 1 ? pageName(pages[i], i) : undefined,
    );
  };
  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const f = detectFile(JSON.parse(await file.text()));
      if (f.kind === "graph") {
        // グラフ（tolo-web のグラフ編集の JSON）は、いまのタブの地図に結び付ける
        attachGraph(f.graph);
        return;
      }
      const d =
        f.kind === "guideMap"
          ? fromGuideMapLayout(f.layout, doc.graph)
          : normalizeDoc(f.doc);
      // いまのタブが空ならそこへ、何か描いてあれば新しいタブで開く（作りかけのマップは消さない）
      openDoc(autoLinkGraph(d), file.name.replace(/\.json$/i, ""));
    } catch {
      void notify(
        t(
          "ファイルを読み込めませんでした。この画面で書き出した案内マップか、グラフ（.json）を選んでください。",
        ),
      );
    }
  };
  // 作り方の見本は、自分のマップと分けるため、いつも新しいタブ（見本の印付き）で開く
  // 見本の地図とグラフは、押したときに読み込む
  const loadSample = async () => {
    const d = await sampleGuideMapDoc(); // 見本は tolo-web のモックのグラフに結び付いている
    openDoc(d, t("見本（KCG本館）"), { sample: true });
  };
  // --- 印刷 ---
  const svgLabels = { untitled: t("（無題）") };
  // 全部の階を1ページずつ印刷する（印刷画面で「PDF に保存」も選べる）
  const printFloors = () => {
    const i = pages.findIndex((p) => p.id === activePageId);
    const name = pageName(pages[i], i);
    // 印刷はいつもライトの色（地図の色は globals.css の値に置き換える。印刷の画面では CSS の変数が効かないため）
    const parts = doc.floors.map((f) =>
      resolveMapColors(
        floorSvg(doc, f.id, { ...svgLabels, title: `${name}　${f.name}` }).svg,
        "light",
      ),
    );
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText =
      "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(frame);
    const w = frame.contentWindow;
    if (!w) return;
    w.document.open();
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${name.replace(/</g, "&lt;")}</title><style>@page{margin:12mm}body{margin:0}section{break-after:page;display:flex;align-items:center;justify-content:center;height:100vh}section:last-child{break-after:auto}svg{max-width:100%;max-height:100%;width:auto;height:auto}</style></head><body>${parts.map((p) => `<section>${p}</section>`).join("")}</body></html>`,
    );
    w.document.close();
    window.setTimeout(() => {
      w.focus();
      w.print();
      window.setTimeout(() => frame.remove(), 1000);
    }, 200);
  };
  React.useEffect(() => {
    if (!exportDone) return;
    const t = window.setTimeout(() => setExportDone(false), 1500);
    return () => window.clearTimeout(t);
  }, [exportDone, setExportDone]);
  return {
    exportPageDoc,
    handleImport,
    loadSample,
    printFloors,
  };
}
