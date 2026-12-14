"use client";

// つなぎ：tolo-web のグラフ（階＝グループ・ポイント・ルート）と、地図の階・物を結び付ける。
// 結び付けると、お客さんの画面でその場所の混雑を受け取って避けられる

import { Link2, Upload, X } from "lucide-react";
import { FileTrigger } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useI18n } from "../../i18n/i18n";
import type { GuideMapDoc, MapObject } from "../../type";
import { bundleMembersOf, isConnector } from "../../utils/guideMapDoc";
import { labelOf } from "../../utils/guideMapIO";
import { Hint } from "../parts/Hint";
import { StudioSelect } from "../parts/StudioSelect";
import { Modal, ModalAbout, ModalTitle } from "./Modal";

export type LinkTab = "floors" | "points" | "routes";

type GraphLinkDialogProps = {
  doc: GuideMapDoc;
  selected: MapObject | null;
  floorName: (id: string) => string;
  tab: LinkTab;
  onTab: (tab: LinkTab) => void;
  unlinkedOnly: boolean;
  onUnlinkedOnly: (on: boolean) => void;
  onLoadGraph: (file: File) => void;
  onFloorGroup: (floorId: string, groupId: string) => void;
  /** 地図の物（グループならグループの全部）の結び付けを変える */
  onPatch: (ids: string[], patch: Partial<MapObject>) => void;
  onShow: (id: string) => void;
  onClose: () => void;
};

export function GraphLinkDialog({
  doc,
  selected,
  floorName,
  tab,
  onTab,
  unlinkedOnly,
  onUnlinkedOnly,
  onLoadGraph,
  onFloorGroup,
  onPatch,
  onShow,
  onClose,
}: GraphLinkDialogProps) {
  const { t, lang, connectorName } = useI18n();
  const g = doc.graph;
  const sel =
    selected &&
    (selected.kind === "place" ||
      selected.kind === "area" ||
      selected.kind === "route")
      ? selected
      : null;
  // グループ（並んだエレベーターなど）は 1 つとして扱う：同じ階のグループの物をまとめて結び付ける・外す
  const membersOf = (o: MapObject) => bundleMembersOf(doc.objects, o);
  const selMembers = sel ? membersOf(sel) : [];
  // 範囲は名前を持たないので「範囲（1F）」のように示す。グループは「グループ：エレベーター 3つ（1F）」
  const objName = (o: MapObject) => {
    const members = membersOf(o);
    const name =
      members.length > 1 && isConnector(o)
        ? t("グループ：{type} {n}つ", {
            type: connectorName(o.connector),
            n: members.length,
          })
        : o.kind === "area"
          ? t("範囲")
          : o.title || t("（無題）");
    return `${name}（${floorName(o.floor)}）`;
  };
  // 結び付いている地図の物。グループは 1 つにまとめて出す
  const linkedTo = (key: "graphPointId" | "graphRouteId", id: string) => {
    const seen = new Set<string>();
    return doc.objects.filter((o) => {
      if (o[key] !== id || seen.has(o.id)) return false;
      for (const m of membersOf(o)) seen.add(m.id);
      return true;
    });
  };
  const rows = !g
    ? []
    : tab === "points"
      ? g.points
          .filter((p) => p.nodeType !== "EXTERNAL")
          .map((p) => ({
            id: p.id,
            name: labelOf(p.labels, lang) || p.id,
            sub: labelOf(
              g.groups.find((x) => x.id === p.groupId)?.labels,
              lang,
            ),
            linked: linkedTo("graphPointId", p.id),
            key: "graphPointId" as const,
          }))
      : tab === "routes"
        ? g.routes.map((r) => ({
            id: r.id,
            name: labelOf(r.labels, lang) || r.id,
            sub: labelOf(
              g.groups.find(
                (x) =>
                  x.id === g.points.find((p) => p.id === r.source)?.groupId,
              )?.labels,
              lang,
            ),
            linked: linkedTo("graphRouteId", r.id),
            key: "graphRouteId" as const,
          }))
        : [];
  const shown = rows.filter((r) => !unlinkedOnly || r.linked.length === 0);
  const canLink = (key: "graphPointId" | "graphRouteId") =>
    Boolean(sel && (key === "graphPointId" || sel.kind !== "place"));
  return (
    <Modal
      width="4xl"
      className="flex h-[calc(85vh-2.5rem)] flex-col"
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center gap-2">
        <ModalTitle>
          <Link2 className="size-4" />
          {t("混雑とのつなぎ")}
        </ModalTitle>
        <span className="flex-1" />
        {g && (
          <span className="font-mono text-[11px] text-muted-foreground">
            {t("グループ {g}・ポイント {p}・ルート {r}", {
              g: g.groups.length,
              p: g.points.length,
              r: g.routes.length,
            })}
          </span>
        )}
        <FileTrigger
          acceptedFileTypes={["application/json", ".json"]}
          onSelect={(files) => {
            const f = files?.[0];
            if (f) onLoadGraph(f);
          }}
        >
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 px-2.5 text-xs font-normal"
          >
            <Upload className="size-3.5" />
            {g ? t("グラフを読み直す") : t("グラフを読み込む")}
          </Button>
        </FileTrigger>
      </div>
      <ModalAbout>
        {t(
          "お客さんの画面は、混雑の情報をグラフのポイント・ルートごとに受け取り、結び付いた地図の場所・範囲を避けて案内します。階・階段・エレベーターなどは、名前の同じポイントに自動で結び付きます。自動で決まらなかった物だけ、地図の物を選んでからここで結び付けてください。",
        )}
      </ModalAbout>
      {!g ? (
        <p className="mt-6 text-sm">
          {t(
            "まだグラフがありません。グラフ編集で作ったグラフ（.json）を読み込んでください。",
          )}
        </p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <ToggleGroup
              aria-label={t("結び付けるもの")}
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[tab]}
              onSelectionChange={(keys) => {
                const k = [...keys][0];
                if (k) onTab(k as LinkTab);
              }}
              className="gap-2"
            >
              {(["floors", "points", "routes"] as const).map((k) => (
                <ToggleGroupItem
                  key={k}
                  id={k}
                  variant="outline"
                  size="sm"
                  className="selected:border-primary selected:bg-accent selected:text-primary h-auto px-2.5 py-1 text-xs font-normal"
                >
                  {k === "floors"
                    ? t("階（グループ）")
                    : k === "points"
                      ? t("ポイント（場所）")
                      : t("ルート（通路）")}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {tab !== "floors" && (
              <CheckboxField
                isSelected={unlinkedOnly}
                onChange={onUnlinkedOnly}
                className="ml-2 w-auto gap-x-1"
                labelClassName="text-xs font-normal"
              >
                {t("結び付いていないものだけ")}
              </CheckboxField>
            )}
            {/* 選んでいる物：長い名前でも 1 行に収め、表の上で行が崩れないようにする */}
            <span className="ml-auto max-w-full min-w-0 truncate rounded-md bg-muted px-2 py-1 text-muted-foreground">
              {sel
                ? t("選んでいる物：{name}", { name: objName(sel) })
                : t("地図の物を選んでいません")}
            </span>
          </div>
          <div className="studio-thin-scroll mt-3 min-h-0 flex-1 overflow-auto rounded-md border">
            {tab === "floors" ? (
              <table className="w-full border-collapse text-xs">
                <tbody>
                  {doc.floors.map((f) => (
                    <tr key={f.id} className="border-b last:border-b-0">
                      <td className="w-40 px-3 py-2 font-mono">{f.name}</td>
                      <td className="px-3 py-1.5">
                        <StudioSelect
                          label={t("{floor}の結び付け先", { floor: f.name })}
                          value={f.groupId ?? ""}
                          onChange={(id) => onFloorGroup(f.id, id)}
                          choices={[
                            { id: "", label: t("（結び付けない）") },
                            ...g.groups.map((x) => ({
                              id: x.id,
                              label: labelOf(x.labels, lang) || x.id,
                            })),
                          ]}
                          className="inline-block w-64"
                        />
                        {!f.groupId && (
                          <span className="ml-2 text-primary">
                            {t("未設定")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-card text-left text-muted-foreground">
                  <tr className="border-b">
                    <th className="px-3 py-2 font-normal">
                      {tab === "points" ? t("ポイント") : t("ルート")}
                    </th>
                    <th className="w-20 px-3 py-2 font-normal">{t("階")}</th>
                    <th className="px-3 py-2 font-normal">
                      {t("結び付いている地図の物")}
                    </th>
                    <th className="w-px px-3 py-2 font-normal" />
                  </tr>
                </thead>
                <tbody>
                  {shown.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-6 text-center text-muted-foreground"
                      >
                        {t("当てはまるものがありません")}
                      </td>
                    </tr>
                  )}
                  {shown.map((r) => (
                    <tr
                      key={r.id}
                      className="border-b align-top last:border-b-0 hover:bg-accent/40"
                    >
                      <td className="w-48 px-3 py-2">
                        <span className="block">{r.name}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {r.id}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                        {r.sub}
                      </td>
                      <td className="px-3 py-1.5">
                        {r.linked.length === 0 ? (
                          <span className="text-primary">
                            {t("なし（ここが混んでも避けられません）")}
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {r.linked.map((o) => (
                              <span
                                key={o.id}
                                className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5"
                              >
                                {/* 地図の物の名前を押したら、その場所へ移る */}
                                <Button
                                  variant="link"
                                  onPress={() => onShow(o.id)}
                                  className="h-auto p-0 text-xs font-normal text-foreground"
                                >
                                  {objName(o)}
                                </Button>
                                <Hint text={t("結び付きを外す")}>
                                  <Button
                                    variant="ghost"
                                    onPress={() =>
                                      // "" は「手で外した」印。自動の結び付けで付け直さないようにする
                                      onPatch(
                                        membersOf(o).map((m) => m.id),
                                        { [r.key]: "" } as Partial<MapObject>,
                                      )
                                    }
                                    aria-label={t("結び付きを外す")}
                                    className="size-auto p-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
                                  >
                                    <X className="size-3" />
                                  </Button>
                                </Hint>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap">
                        <Hint
                          text={
                            !sel
                              ? t("先に地図の物を選んでください")
                              : !canLink(r.key)
                                ? t("ルートは範囲か線に結び付けます")
                                : undefined
                          }
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            isDisabled={
                              !canLink(r.key) ||
                              (selMembers.length > 0 &&
                                selMembers.every((m) => m[r.key] === r.id))
                            }
                            onPress={() =>
                              sel &&
                              onPatch(
                                selMembers.map((m) => m.id),
                                { [r.key]: r.id } as Partial<MapObject>,
                              )
                            }
                            className="h-7 px-2 text-xs font-normal disabled:opacity-40"
                          >
                            {t("選んでいる物に結び付ける")}
                          </Button>
                        </Hint>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
      <div className="mt-4 flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onPress={onClose}
          className="h-8 px-3 text-xs font-normal"
        >
          {t("閉じる")}
        </Button>
      </div>
    </Modal>
  );
}
