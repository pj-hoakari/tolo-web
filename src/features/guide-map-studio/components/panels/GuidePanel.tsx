"use client";

// 右の設定の「誘導」タブ：現在地・目的地を選び、混雑を試して、お客さんの画面と同じ道を確かめる

import { Check, RotateCcw, Route, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { RoutePreview } from "../../hooks/useRoutePreview";
import { useI18n } from "../../i18n/i18n";
import type { GuideMapDoc } from "../../type";
import { shortFloorNames } from "../../utils/editing";
import { GUIDE } from "../../utils/shared";
import { RoutePinSelect } from "../parts/Fields";
import { FoldSection } from "../parts/FoldSection";
import { Hint } from "../parts/Hint";
import { InfoTip } from "../parts/InfoTip";
import { ConnectorIcon } from "../parts/StudioIcons";
import { crowdColor, PREVIEW_CROWD_CHOICES } from "./PropertyPanel";

// 誘導プレビュー（ピン→ピンを、壁を避けた道なりでつなぐ）。右の設定の「誘導」タブの中身
type GuidePanelProps = {
  route: RoutePreview;
  doc: GuideMapDoc;
  goFloor: (id: string) => void;
  onStart: (id: string) => void;
};

export function GuidePanel({ route, doc, goFloor, onStart }: GuidePanelProps) {
  const { t, tg, connectorName } = useI18n();
  const shortFloors = shortFloorNames(doc.floors.map((f) => f.name));
  const {
    routeGoal,
    setRouteGoal,
    previewCrowd,
    setPreviewCrowd,
    trialLevel,
    setTrialLevel,
    floorName,
    titleOf,
    previewCrowdMap,
    pins,
    toloDefaultStart,
    routeResult,
    throughDanger,
    avoided,
    routeSteps,
    routeFloors,
    crowdTargets,
    crowdTargetName,
    carRows,
    isCarKey,
    trialState,
    toggleTrials,
    setCrowdTrial,
    resetRoutePreview,
  } = route;
  const routeStart = doc.startId ?? "";
  return (
    <div className="border-t py-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <h2 className="flex items-center gap-2 font-mono text-[11px] font-normal tracking-[0.16em] text-muted-foreground">
            <Route className="size-4" />
            {t("混雑を避けて誘導（プレビュー）")}
          </h2>
          {/* 説明はチップにたたむ（押すと開く） */}
          <InfoTip label={t("混雑を避けて誘導（プレビュー）")}>
            <p>
              {t(
                "お客さんの画面と同じ計算で、混んでいる所を避けて目的地へ誘導する道を出します。",
              )}
            </p>
            <p>
              {t(
                "お客さんの現在地は、読み取った QR コードの場所が先です。分からないときに、ここで選んだ場所が現在地になります。",
              )}
            </p>
          </InfoTip>
        </div>
        {(routeGoal || Object.keys(previewCrowd).length > 0) && (
          <Hint
            text={t(
              "目的地・混雑の試しを、はじめの状態に戻します（出発＝現在地はそのまま）",
            )}
          >
            <Button
              variant="ghost"
              size="sm"
              onPress={resetRoutePreview}
              className="-my-1 h-auto gap-1 px-1.5 py-1 text-xs font-normal text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="size-3.5" />
              {t("リセット")}
            </Button>
          </Hint>
        )}
      </div>
      {pins.length < 2 ? (
        <p className="text-xs text-muted-foreground">
          {t(
            "名前のある場所を2つ以上置くと、お客さんの画面と同じように、混雑を避けて目的地へ誘導する道を試せます。",
          )}
        </p>
      ) : (
        <div className="space-y-2 text-xs">
          <RoutePinSelect
            id="route-start"
            label={tg("currentLocation")}
            value={routeStart}
            pins={pins}
            floors={doc.floors}
            onChange={(id) => {
              onStart(id);
              const p = pins.find((x) => x.id === id);
              if (p && p.floor !== doc.activeFloorId) goFloor(p.floor);
            }}
          />
          {!pins.some((p) => p.id === routeStart) && toloDefaultStart && (
            <p className="-mt-1 pl-14 leading-relaxed text-primary">
              {t(
                "決めていないと、お客さんの画面では「{name}」が現在地になります。",
                { name: toloDefaultStart.label },
              )}{" "}
              <Button
                variant="link"
                onPress={() => onStart(toloDefaultStart.id)}
                className="h-auto p-0 text-xs font-normal underline underline-offset-2"
              >
                {t("ここにする")}
              </Button>
            </p>
          )}
          {/* tolo-web と同じく、現在地そのものは目的地に出さない */}
          <RoutePinSelect
            label={tg("destinationsLabel")}
            value={routeGoal}
            pins={pins.filter((p) => p.id !== routeStart)}
            floors={doc.floors}
            onChange={setRouteGoal}
          />

          {/* 混雑を試す。初めはたたんでおき、開くと度合いと階段・EV の表が出る（試している間は開いておく） */}
          <FoldSection
            defaultExpanded={Object.keys(previewCrowd).length > 0}
            title={t("混雑を試す（混んだときの道を確かめる）")}
          >
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">
                  {t("混ませる度合い")}
                </span>
                <span className="flex-1" />
                {/* 混ませる度合い（色の見本つき） */}
                <ToggleGroup
                  aria-label={t("混雑の度合い")}
                  selectionMode="single"
                  disallowEmptySelection
                  selectedKeys={[trialLevel]}
                  onSelectionChange={(keys) => {
                    const v = [...keys][0];
                    if (v) setTrialLevel(String(v));
                  }}
                  className="gap-0.5 rounded-md border p-0.5"
                >
                  {PREVIEW_CROWD_CHOICES.flatMap((c) =>
                    c.state ? [{ ...c, color: crowdColor(c.state) }] : [],
                  ).map((c) => (
                    <ToggleGroupItem
                      key={c.value}
                      id={c.value}
                      className="selected:bg-card selected:font-semibold selected:text-foreground selected:shadow-sm h-auto gap-1 rounded border border-transparent px-1.5 py-0.5 text-xs font-normal text-muted-foreground hover:bg-accent"
                      style={
                        trialLevel === c.value
                          ? {
                              borderColor: c.color,
                              boxShadow: `inset 0 -2px 0 ${c.color}`,
                            }
                          : undefined
                      }
                    >
                      {trialLevel === c.value ? (
                        <Check className="size-3" style={{ color: c.color }} />
                      ) : (
                        <span
                          className="size-2 rounded-sm"
                          style={{ background: c.color }}
                        />
                      )}
                      {t(c.label).replace(/^混雑：/, "")}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              <p className="flex items-center gap-1.5 leading-relaxed">
                <span
                  className="size-2.5 shrink-0 rounded-sm"
                  style={{ background: crowdColor(trialState) }}
                />
                {t("マスを押すと「{level}」で混ませます", {
                  level: t(
                    PREVIEW_CROWD_CHOICES.find((c) => c.value === trialLevel)
                      ?.label ?? "",
                  ).replace(/^混雑：/, ""),
                })}
              </p>

              {/* 階段・エレベーター：1台（1か所）＝1行、階＝1列。マスを押すとその台のその階だけ混む */}
              {carRows.length > 0 && (
                <div>
                  <div className="mb-1 flex items-center gap-1 text-muted-foreground">
                    <span>{t("階段・エレベーター")}</span>
                    <InfoTip label={t("階段・エレベーター")}>
                      <p>
                        {t(
                          "階段・エレベーター：マスを押すと、その台のその階だけ混みます。名前を押すとその台の全部の階、階を押すとその階の全部の台をまとめて混ませます。",
                        )}
                      </p>
                    </InfoTip>
                  </div>
                  <div className="studio-thin-scroll overflow-x-auto">
                    <table className="border-separate border-spacing-0.5">
                      <thead>
                        <tr>
                          <th />
                          {doc.floors.map((f, i) => {
                            const keys = carRows.flatMap((r) =>
                              r.objs
                                .filter((o) => o.floor === f.id)
                                .map((o) => `object:${o.id}`),
                            );
                            return (
                              <th key={f.id} className="p-0 font-normal">
                                <Hint
                                  text={t("{floor}の全部の台", {
                                    floor: f.name,
                                  })}
                                >
                                  <Button
                                    variant="ghost"
                                    isDisabled={keys.length === 0}
                                    onPress={() => toggleTrials(keys)}
                                    aria-label={t("{floor}の全部の台", {
                                      floor: f.name,
                                    })}
                                    className={cn(
                                      "block h-auto w-6 truncate rounded p-0 font-mono text-[10px] font-normal",
                                      keys.length > 0 &&
                                        keys.every((k) => previewCrowd[k]) &&
                                        "text-primary",
                                    )}
                                  >
                                    {shortFloors[i]}
                                  </Button>
                                </Hint>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {carRows.map((r) => {
                          const keys = r.objs.map((o) => `object:${o.id}`);
                          return (
                            <tr key={r.link}>
                              <th className="p-0 text-left font-normal">
                                <Hint
                                  text={t("{name}の全部の階", {
                                    name: r.label,
                                  })}
                                >
                                  <Button
                                    variant="ghost"
                                    onPress={() => toggleTrials(keys)}
                                    className={cn(
                                      "h-auto justify-start gap-1 rounded px-1 py-0.5 text-xs font-normal",
                                      keys.every((k) => previewCrowd[k]) &&
                                        "text-primary",
                                    )}
                                  >
                                    <ConnectorIcon
                                      type={r.ct}
                                      className="size-3.5 shrink-0"
                                    />
                                    {r.label}
                                  </Button>
                                </Hint>
                              </th>
                              {doc.floors.map((f) => {
                                const o = r.objs.find((x) => x.floor === f.id);
                                if (!o)
                                  return (
                                    <td
                                      key={f.id}
                                      className="text-center text-muted-foreground"
                                    >
                                      –
                                    </td>
                                  );
                                const st = previewCrowd[`object:${o.id}`];
                                return (
                                  <td key={f.id} className="p-0 text-center">
                                    <Hint
                                      text={t("{name}（{floor}）", {
                                        name: r.label,
                                        floor: f.name,
                                      })}
                                    >
                                      <Toggle
                                        isSelected={Boolean(st)}
                                        aria-label={t("{name}（{floor}）", {
                                          name: r.label,
                                          floor: f.name,
                                        })}
                                        onChange={() =>
                                          toggleTrials([`object:${o.id}`])
                                        }
                                        className="selected:bg-transparent size-5 rounded border p-0 hover:border-primary hover:bg-transparent"
                                        style={
                                          st
                                            ? {
                                                background: crowdColor(st),
                                                borderColor: crowdColor(st),
                                              }
                                            : undefined
                                        }
                                      />
                                    </Hint>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ほかの場所（部屋・廊下など。右の設定から混ませたもの）：外せるように並べる */}
              {Object.entries(previewCrowd)
                .filter(([k]) => !isCarKey(k))
                .map(([k, st]) => {
                  const linked = crowdTargets(k);
                  return (
                    <div
                      key={k}
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      <span
                        className="size-2.5 shrink-0 rounded-sm"
                        style={{ background: crowdColor(st) }}
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {crowdTargetName(k)}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {st.danger
                          ? t("危険")
                          : st.level === "high"
                            ? t("混雑：高")
                            : t("混雑：中")}
                      </span>
                      <Button
                        variant="ghost"
                        onPress={() => setCrowdTrial(k, undefined)}
                        aria-label={t("外す")}
                        className="size-auto shrink-0 p-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
                      >
                        <X className="size-3.5" />
                      </Button>
                      {linked.length === 0 && (
                        <span className="basis-full pl-4 text-primary">
                          {t(
                            "地図のどれとも結び付いていないので、道には影響しません",
                          )}
                        </span>
                      )}
                    </div>
                  );
                })}
              {Object.keys(previewCrowd).length > 0 && (
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => setPreviewCrowd({})}
                    className="h-7 shrink-0 px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
                  >
                    {t("すべて外す")}
                  </Button>
                </div>
              )}
            </div>
          </FoldSection>

          {routeResult && "error" in routeResult && (
            <p className="rounded-md border border-dashed p-2 text-muted-foreground">
              {routeResult.error === "no-connector"
                ? t(
                    "{floor}から別の階へ移れる{what}がありません。道具の「階段・EV」で置き、つながる階を選んでください。",
                    {
                      floor: floorName(
                        pins.find((p) => p.id === routeStart)?.floor ?? "",
                      ),
                      what: t("階段・エスカレーター・エレベーター"),
                    },
                  )
                : t(
                    "経路が見つかりません。通路がふさがっているか、エスカレーターの向きが合っていない可能性があります。",
                  )}
            </p>
          )}
          {/* お客さんの画面と同じお知らせ */}
          {routeSteps && previewCrowdMap.size > 0 && (
            <p
              role="status"
              className={cn(
                "flex items-start gap-1.5 rounded-md px-2 py-1.5 leading-relaxed",
                throughDanger ? "bg-primary/10 text-primary" : "bg-accent",
              )}
            >
              {throughDanger
                ? t(
                    "危険な所を通らないと行けないため、その道を案内しています。",
                  )
                : avoided
                  ? t(
                      "混雑を避けた道に変えて案内しています。灰色の点線は、混雑が無いときの道です。",
                    )
                  : t(
                      "混んでいる所を通らない道なので、そのまま案内しています。",
                    )}
            </p>
          )}
          {routeSteps && (
            <ol className="space-y-1">
              {routeSteps.map((st, i) =>
                st.kind === "walk" ? (
                  // biome-ignore lint/suspicious/noArrayIndexKey: 道の手順は順番そのものが意味で、並べ替えない
                  <li key={i}>
                    <Button
                      variant="outline"
                      onPress={() => goFloor(st.floor)}
                      className={cn(
                        "block h-auto w-full px-2 py-1.5 text-left text-xs font-normal whitespace-normal",
                        st.floor === doc.activeFloorId &&
                          "border-primary bg-accent",
                      )}
                    >
                      <span className="mr-1 text-muted-foreground">
                        {i + 1}.
                      </span>
                      {doc.floors.length > 1 && (
                        <b className="mr-1">{floorName(st.floor)}</b>
                      )}
                      {titleOf(st.fromId)} → {titleOf(st.toId)}
                    </Button>
                  </li>
                ) : (
                  // biome-ignore lint/suspicious/noArrayIndexKey: 道の手順は順番そのものが意味で、並べ替えない
                  <li key={i} className="flex items-center gap-1.5 px-2 py-1">
                    <span className="text-muted-foreground">{i + 1}.</span>
                    <ConnectorIcon
                      type={st.via}
                      className="size-3.5"
                      style={{ color: GUIDE }}
                    />
                    {/* お客さんの画面の道順と同じ言い方（例：エレベーターで 1F → 3F） */}
                    <span>
                      {tg("rideStep", {
                        via: connectorName(st.via),
                        from: floorName(st.fromFloor),
                        to: floorName(st.toFloor),
                      })}
                    </span>
                  </li>
                ),
              )}
            </ol>
          )}
          {routeSteps && routeFloors.size > 1 && (
            <p className="text-muted-foreground">
              {t(
                "手順を押すとその階を表示します。地図上の「〜へ」の目印からも移れます。",
              )}
            </p>
          )}
          <p className="text-muted-foreground">
            {t("範囲を「通行止め」にすると、その道は避けて再計算します。")}
          </p>
        </div>
      )}
    </div>
  );
}
