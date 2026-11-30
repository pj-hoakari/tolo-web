"use client";

import * as React from "react";
import { useI18n } from "../i18n/i18n";
import type { GuidanceGraph, GuideMapDoc } from "../type";
import { autoLinkGraph } from "../utils/graphAutoLink";
import { detectFile, labelOf } from "../utils/guideMapIO";
import type { StudioState } from "./useStudioState";

// tolo-web のグラフ（誘導グラフ）との結び付け：読み込む・階のグループ・自動の結び付け（utils/graphAutoLink.ts）
export function useGraphLink(
  s: StudioState,
  x: {
    notify: (message: string) => Promise<void>;
    skipNextHistory: () => void;
  },
) {
  const { doc, setDoc, setNotice, preview, dragRef } = s;
  const { notify, skipNextHistory } = x;
  const { t } = useI18n();
  // --- tolo-web のグラフとの結び付け ---
  // グラフのファイルを読み込んで、いまのタブの地図に結び付ける
  const loadGraphFile = async (file: File) => {
    try {
      const f = detectFile(JSON.parse(await file.text()));
      if (f.kind !== "graph") throw new Error("not graph");
      attachGraph(f.graph);
    } catch {
      void notify(
        t(
          "グラフを読み込めませんでした。グラフ編集で作ったグラフ（.json）を選んでください。",
        ),
      );
    }
  };
  // quiet＝開いたときに tolo-web のグラフを結び付けるとき（毎回お知らせを出さない）
  const attachGraph = (g: GuidanceGraph, { quiet = false } = {}) => {
    // すでにグループに結び付いている階は、tolo-web と同じくグループの名前にそろえる（tolo-web の形で読み込んだ地図は、ここで階の名前が付く）
    const named = (d: GuideMapDoc): GuideMapDoc => ({
      ...d,
      floors: d.floors.map((f) => {
        const grp = g.groups.find((x) => x.id === f.groupId);
        return grp && labelOf(grp.labels)
          ? { ...f, name: labelOf(grp.labels) }
          : f;
      }),
    });
    // 階・階段・エレベーターなどは、名前でグラフに自動で結び付ける（utils/graphAutoLink.ts）
    const attach = (d: GuideMapDoc) => autoLinkGraph(named({ ...d, graph: g }));
    // 開いたとき（quiet）は、直前に開いた地図にまだ画面が追いついていないので、最新の地図に結び付ける
    if (quiet) {
      setDoc(attach);
      return;
    }
    const linked = attach(doc);
    setDoc(linked);
    const n = linked.objects.filter(
      (o) =>
        o.graphPointId &&
        o.graphPointId !== doc.objects.find((x) => x.id === o.id)?.graphPointId,
    ).length;
    setNotice(
      t(
        "グラフを読み込みました（グループ {g}・ポイント {p}・ルート {r}）。名前の同じ {n} か所を自動で結び付けました",
        {
          g: g.groups.length,
          p: g.points.length,
          r: g.routes.length,
          n,
        },
      ),
    );
  };
  // 階をグラフのグループに結び付ける。tolo-web では階の名前にグループの名前が出るので、階の名前もそろえる
  const setFloorGroup = (floorId: string, groupId: string) =>
    setDoc((d) => ({
      ...d,
      floors: d.floors.map((f) => {
        if (f.id !== floorId) return f;
        const g = d.graph?.groups.find((x) => x.id === groupId);
        return {
          ...f,
          groupId: groupId || undefined,
          name: g ? labelOf(g.labels) || f.name : f.name,
        };
      }),
    }));
  // 新しく置いた階段・エレベーターや名前を変えた物を、グラフに自動で結び付ける。
  // 手を止めてから（チェックの数を数え直すより少し前に）。元に戻すの対象にはしない
  // biome-ignore lint/correctness/useExhaustiveDependencies: 地図が変わったときだけ調べる（skipNextHistory は毎回作り直す関数なので入れない）
  React.useEffect(() => {
    if (preview) return;
    const timer = window.setTimeout(() => {
      if (dragRef.current) return;
      const linked = autoLinkGraph(doc);
      if (linked === doc) return;
      skipNextHistory();
      setDoc(linked);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [doc, preview]);
  return {
    loadGraphFile,
    attachGraph,
    setFloorGroup,
  };
}
