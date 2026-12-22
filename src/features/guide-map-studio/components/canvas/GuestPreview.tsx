"use client";

import "@/features/guest/guest-theme.css";
import * as React from "react";
import { GuideMapContent } from "@/features/guest/info/GuideMap";
import type { GuestGuideMapGraph } from "@/features/guest/info/guideMapGraph";
import type { CrowdState } from "@/features/guest/info/guideMapLayout";
import type { GuideMapDoc } from "../../type";
import { dropDanglingStart } from "../../utils/editing";
import { toGuideMapLayout } from "../../utils/guideMapIO";

// プレビュー：お客さんの画面（ゲストページ）の「案内マップ」を、そのまま出す。
// ゲストページと同じ部品（GuideMapContent）に、編集中の地図を書き出しと同じ形にして渡すので、見た目も動き（目的地の選択・階の切り替え・道順・混雑）も同じになる。
// 階と場所の名前は、ゲストページと同じく、グラフ（ルート図）の名前で出す（グラフに無い階は、スタジオの階の名前）

/** 編集中の地図を、ゲストページが受け取る案内マップの形にする */
export function toGuestPreviewMap(doc: GuideMapDoc) {
  const layout = toGuideMapLayout(dropDanglingStart(doc));
  const pointIds = new Set(layout.objects.map((o) => o.pointId));
  const groupLabels = new Map(
    (doc.graph?.groups ?? []).map((g) => [g.id, g.labels]),
  );
  const graph: GuestGuideMapGraph = {
    points: (doc.graph?.points ?? [])
      .filter((p) => pointIds.has(p.id))
      .map((p) => ({ pointId: p.id, labels: p.labels })),
    groups: doc.floors.map((f) => ({
      groupId: f.groupId || f.id,
      labels: (f.groupId && groupLabels.get(f.groupId)) || { ja: f.name },
    })),
  };
  return { layout, graph };
}

export function GuestPreview({
  doc,
  crowd,
}: {
  doc: GuideMapDoc;
  /** 誘導タブの「混雑を試す」（キーはゲストページと同じ「pointId:…」「routeId:…」。地図の物だけのものは渡せない） */
  crowd: Record<string, CrowdState>;
}) {
  const guideMap = React.useMemo(() => toGuestPreviewMap(doc), [doc]);
  const entries = React.useMemo(
    () =>
      Object.entries(crowd)
        .filter(([k]) => !k.startsWith("object:"))
        .map(([id, st]) => ({ id, ...st })),
    [crowd],
  );
  return (
    <div
      data-guest-preview
      className="studio-thin-scroll absolute inset-0 z-40 overflow-auto bg-[var(--studio-map)]"
    >
      {/* ゲストページと同じ幅・下地で出す（スマホで見たときの見え方） */}
      <div className="guest-theme guest-glow mx-auto min-h-full w-full max-w-md px-4 py-6">
        <GuideMapContent guideMap={guideMap} crowd={entries} />
      </div>
    </div>
  );
}
