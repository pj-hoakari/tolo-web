"use client";

import { Lightbulb } from "lucide-react";
import type * as React from "react";
import { useI18n } from "../../i18n/i18n";
import type { GuideMapDoc, MapObject } from "../../type";
import { BASE_COLORS, isConnector, PALETTE } from "../../utils/guideMapDoc";

// 作り方の見本のタブだけで出す「作り方」のカード。地図の物にカーソルを合わせると、
// その物を「どの道具で描き、右の設定で何を選んだか」を、カーソルのそばに出す。
// 位置は呼ぶ側が直接動かす（カーソルが動くたびに画面全体を描き直さないため）。
// 読み上げは、物を選んだときの右の設定で足りるので、このカードは読み上げない（マウスの人への手引き）

type HowTo = { title: string; steps: string[] };

/** その物の作り方（見出しと手順） */
export function useHowTo() {
  const { t, connectorName } = useI18n();
  return (o: MapObject, doc: GuideMapDoc): HowTo => {
    const name = "title" in o && o.title ? o.title : "";
    if (o.kind === "area") {
      if (o.color === "building")
        return {
          title: t("建物の外枠"),
          steps: [
            t("左の「範囲」（A）で、建物の形の角を順に押してなぞります"),
            t("右の設定の「用途」で「建物（外枠）」を選びます"),
            t("中が通路の床の色になり、縁が壁として太く描かれます"),
          ],
        };
      return {
        title: o.closed ? t("通行止めの区域") : t("区域"),
        steps: [
          t("左の「範囲」（A）で、角を順に押して形をなぞります"),
          t("右の設定の「用途」で「区域」を選び、「範囲の色」を選びます"),
          ...(o.closed
            ? [t("「通行止め」にチェックすると、道案内はここを避けます")]
            : []),
        ],
      };
    }
    if (o.kind === "text")
      return {
        title: t("文字"),
        steps: [
          t("左の「文字」（T）で、書きたい所を押して文字を入れます"),
          t("階の見出しなど、目的地ではない文字に使います"),
        ],
      };
    if (o.kind === "route")
      return {
        title: t("線"),
        steps: [t("道や順路を、線で描いています")],
      };
    if (isConnector(o)) {
      const kind = connectorName(o.connector);
      const floors = doc.objects
        .filter(
          (x) => x.kind === "place" && isConnector(x) && x.link === o.link,
        )
        .map((x) => doc.floors.find((f) => f.id === x.floor)?.name)
        .filter(Boolean);
      return {
        title: kind,
        steps: [
          t(
            "左の「階段・EV」（E）で置き、右の設定の「種類」で「{kind}」を選びます",
            {
              kind,
            },
          ),
          t(
            "「つながる階」で、同じ位置に置く階を選びます（この{kind}は {floors}）",
            { kind, floors: floors.join("・") },
          ),
          t(
            "お客さんの道案内で、階を移る所になります。混雑の情報と結び付けると、混んでいるときは避けて案内します",
          ),
        ],
      };
    }
    // ここから下は場所（部屋・目印）
    if (o.id === doc.startId)
      return {
        title: t("現在地（{name}）", { name }),
        steps: [
          t("左の「目印（ピン）」（P）で置いて、名前を付けます"),
          t(
            "右の「誘導」タブの「現在地」でこの場所を選ぶと、QR コードが分からないときの出発地になります",
          ),
        ],
      };
    if (o.closed)
      return {
        title: t("案内から外した場所（{name}）", { name }),
        steps: [
          t("左の「部屋・区画」（R）でドラッグして描き、名前を付けます"),
          t(
            "右の設定の「案内から外す」を押します。地図には出ますが、お客さんの目的地には出ません（使っていない教室など）",
          ),
        ],
      };
    const isKind = !(BASE_COLORS as readonly string[]).includes(o.color);
    const tool =
      o.shape === "pin"
        ? t("左の「目印（ピン）」（P）で置いて、名前を付けます")
        : o.shape === "circle"
          ? t("左の「丸い区画」（C）でドラッグして描き、名前を付けます")
          : t("左の「部屋・区画」（R）でドラッグして描き、名前を付けます");
    if (isKind) {
      const kindLabel =
        PALETTE[o.color as keyof typeof PALETTE]?.label ?? o.color;
      return {
        title: t("{name}（種類の色）", { name: name || t(kindLabel) }),
        steps: [
          tool,
          t("右の設定の「色」で「{kind}」を選びます", { kind: t(kindLabel) }),
          t("お客さんの画面でも、同じ色とマークで出ます"),
        ],
      };
    }
    return {
      title: name || t("部屋"),
      steps: [
        tool,
        t("名前を付けると、地図に名前が出て、お客さんが目的地に選べます"),
        t(
          "普通の部屋は「基本の色」のままでかまいません。トイレなどは、色で種類を選びます",
        ),
      ],
    };
  };
}

export function SampleHowTo({
  howTo,
  tipRef,
}: {
  howTo: HowTo;
  /** カーソルの位置へ、呼ぶ側が直接動かすための入れ物 */
  tipRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { t } = useI18n();
  return (
    <div
      ref={tipRef}
      aria-hidden
      data-sample-howto
      className="pointer-events-none fixed top-0 left-0 z-50 w-72 rounded-lg border border-l-4 border-l-primary bg-card px-3 py-2 text-xs shadow-[0_8px_24px_-12px_rgba(0,0,0,0.35)]"
    >
      <p className="flex items-center gap-1.5 font-medium">
        <Lightbulb className="size-3.5 shrink-0 text-primary" />
        <span className="min-w-0 truncate">
          {t("作り方：{title}", { title: howTo.title })}
        </span>
      </p>
      <ol className="mt-1 list-decimal space-y-0.5 pl-4 leading-relaxed text-muted-foreground">
        {howTo.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </div>
  );
}
