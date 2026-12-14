"use client";

// チェック（書き出す前にも出す）：行けない場所などの気になる所を、同じ種類ごとにまとめて並べる（階の結び付けを先に）。
// 「その場所を表示」で直す場所へ移り、地図の上でその場所に印を付ける。
// 意図してそうしている項目は「指摘を非表示」で消せる（消した項目は下にまとめ、「表示に戻す」で元に戻せる）。
// チェックの件数とは別に、混雑とのつなぎの状況（地図と結び付いているポイント・ルートの数）も出す

import {
  ArrowRight,
  Download,
  EyeOff,
  Link2,
  ListChecks,
  RotateCcw,
} from "lucide-react";
import type * as React from "react";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { useI18n } from "../../i18n/i18n";
import type { CheckMessage } from "../../utils/checkMessages";
import {
  CHECK_LEVEL_COLOR,
  CHECK_LEVELS,
  type CheckIssue,
  type CheckLevel,
  checkIssueKey,
  type GraphLinkStatus,
} from "../../utils/guideMapCheck";
import type { LinkTab } from "./GraphLinkDialog";
import { Modal, ModalTitle } from "./Modal";

type CheckDialogProps = {
  check: { issues: CheckIssue[] | null; forExport: boolean };
  pageLabel: string;
  /** 「指摘を非表示」で消した項目の鍵 */
  ignored: ReadonlySet<string>;
  /** 混雑とのつなぎの状況（グラフが無ければ null） */
  linkStatus: GraphLinkStatus | null;
  /** 結び付いていないものだけを、つなぎの画面で見る */
  onOpenUnlinked: (tab: LinkTab) => void;
  messageOf: (is: CheckIssue) => CheckMessage;
  onOpenIssue: (is: CheckIssue) => void;
  onIgnore: (is: CheckIssue) => void;
  onRestore: (is: CheckIssue) => void;
  onExportAnyway: () => void;
  onClose: () => void;
};

export function CheckDialog({
  check,
  pageLabel,
  ignored,
  linkStatus,
  onOpenUnlinked,
  messageOf,
  onOpenIssue,
  onIgnore,
  onRestore,
  onExportAnyway,
  onClose,
}: CheckDialogProps) {
  const { t } = useI18n();
  const levelName: Record<CheckLevel, string> = {
    error: t("直してください"),
    warn: t("確認してください"),
    info: t("念のため"),
  };
  const all = check.issues ?? [];
  const shown = all.filter((is) => !ignored.has(checkIssueKey(is)));
  const hidden = all.filter((is) => ignored.has(checkIssueKey(is)));
  const countOf = (lv: CheckLevel) =>
    shown.filter((is) => is.level === lv).length;
  // 同じ種類の指摘をまとめる。並びは KIND_ORDER（階の結び付けを先に）、同じ順なら重い方を先に
  const groupLabel: Record<CheckIssue["kind"], string> = {
    "no-graph": t("グラフ"),
    "floor-no-group": t("グラフの階との結び付け"),
    "floor-isolated": t("ほかの階とつながっていない階"),
    "empty-floor": t("何も無い階"),
    "connector-unlinked": t("ほかの階とつながっていない階段・エレベーター"),
    "connector-no-point": t("グラフに無い階段・エレベーター"),
    "bad-point": t("結び付け先がグラフに無い物"),
    "bad-route": t("結び付け先がグラフに無い通路"),
    unreachable: t("行けない場所"),
    "no-start": t("現在地"),
    unnamed: t("名前のない場所"),
    overlap: t("重なっている部屋・区画"),
  };
  const groups = KIND_ORDER.map((kind) => ({
    kind,
    issues: shown.filter((is) => is.kind === kind),
  }))
    .filter((g) => g.issues.length > 0)
    .map((g) => ({
      ...g,
      level: CHECK_LEVELS.find((lv) => g.issues.some((is) => is.level === lv)),
    }));
  const card = (is: CheckIssue) => (
    <li key={checkIssueKey(is)}>
      <IssueCard
        issue={is}
        levelName={levelName[is.level]}
        message={messageOf(is)}
        onOpen={() => onOpenIssue(is)}
        action={
          <Button
            variant="outline"
            size="sm"
            onPress={() => onIgnore(is)}
            aria-label={t("「{title}」の指摘を非表示にする", {
              title: messageOf(is).title,
            })}
            className="h-7 gap-1 px-2 text-xs"
          >
            <EyeOff className="size-3.5" />
            {t("指摘を非表示")}
          </Button>
        }
      />
    </li>
  );
  return (
    <Modal
      width="lg"
      className="flex max-h-[calc(80vh-2.5rem)] flex-col"
      onClose={onClose}
    >
      <ModalTitle>
        <ListChecks className="size-4" />
        {check.forExport ? t("書き出す前のチェック") : t("チェック")}
        {pageLabel && (
          <span className="text-xs text-muted-foreground">{pageLabel}</span>
        )}
      </ModalTitle>
      {check.issues === null ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("確認しています…")}
        </p>
      ) : (
        <>
          {shown.length === 0 ? (
            <p className="mt-4 text-sm">{t("問題は見つかりませんでした。")}</p>
          ) : (
            <>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  "気になる所が{n}件あります。「その場所を表示」で、地図の上の場所に印が付きます。意図してそうしている所は「指摘を非表示」で消せます。",
                  { n: shown.length },
                )}
              </p>
              {/* 重さごとの件数（色の見本を兼ねる） */}
              <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                {CHECK_LEVELS.map((lv) => (
                  <li key={lv} className="flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className="size-2.5 rounded-full"
                      style={{ background: CHECK_LEVEL_COLOR[lv] }}
                    />
                    {levelName[lv]}
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {countOf(lv)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {/* 混雑とのつなぎ：チェックの件数とは別に、地図と結び付いている数を出す */}
          {linkStatus && (
            <LinkStatusCard status={linkStatus} onOpen={onOpenUnlinked} />
          )}
          <div className="studio-thin-scroll mt-3 flex min-h-0 flex-col gap-3 overflow-auto">
            {groups.map((g) =>
              g.issues.length === 1 ? (
                <ul key={g.kind} className="flex flex-col gap-1.5">
                  {card(g.issues[0])}
                </ul>
              ) : (
                // 同じ種類が 2 件以上なら見出しでまとめる。多いとき（4 件以上）はたたんでおく
                <AccordionItem
                  key={g.kind}
                  defaultExpanded={g.issues.length <= 3}
                  className="min-w-0 rounded-md border border-l-4 px-2"
                  style={{
                    borderLeftColor: g.level
                      ? CHECK_LEVEL_COLOR[g.level]
                      : undefined,
                  }}
                >
                  <AccordionTrigger className="py-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="font-medium">{groupLabel[g.kind]}</span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {t("{n}件", { n: g.issues.length })}
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="text-xs">
                    <ul className="flex flex-col gap-1.5 pb-1">
                      {g.issues.map(card)}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              ),
            )}
            {/* 非表示にした指摘。開くと見られて、「表示に戻す」で一覧に戻せる */}
            {hidden.length > 0 && (
              <AccordionItem className="min-w-0 rounded-md border px-2">
                <AccordionTrigger className="py-2 text-xs text-muted-foreground">
                  {t("非表示にした指摘（{n}件）", { n: hidden.length })}
                </AccordionTrigger>
                <AccordionContent className="text-xs">
                  <ul className="flex flex-col gap-1.5 pb-1">
                    {hidden.map((is) => (
                      <li key={checkIssueKey(is)}>
                        <IssueCard
                          issue={is}
                          levelName={levelName[is.level]}
                          message={messageOf(is)}
                          muted
                          onOpen={() => onOpenIssue(is)}
                          action={
                            <Button
                              variant="ghost"
                              size="sm"
                              onPress={() => onRestore(is)}
                              aria-label={t("「{title}」の指摘を表示に戻す", {
                                title: messageOf(is).title,
                              })}
                              className="h-7 gap-1 px-2 text-xs"
                            >
                              <RotateCcw className="size-3.5" />
                              {t("表示に戻す")}
                            </Button>
                          }
                        />
                      </li>
                    ))}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            )}
          </div>
        </>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          // 開いたときにフォーカスを中へ移し、Esc で閉じられるようにする
          autoFocus
          onPress={onClose}
          className="h-8 px-3 text-xs"
        >
          {check.forExport ? t("キャンセル") : t("閉じる")}
        </Button>
        {check.forExport && check.issues && check.issues.length > 0 && (
          <Button
            size="sm"
            onPress={onExportAnyway}
            className="h-8 gap-1.5 px-3 text-xs"
          >
            <Download className="size-3.5" />
            {t("このまま書き出す")}
          </Button>
        )}
      </div>
    </Modal>
  );
}

// 指摘の種類のまとまりの並び。階とグラフの結び付けを先に（ほかの指摘の多くは、これを直すと消える）
const KIND_ORDER: CheckIssue["kind"][] = [
  "no-graph",
  "floor-no-group",
  "floor-isolated",
  "empty-floor",
  "connector-unlinked",
  "connector-no-point",
  "bad-point",
  "bad-route",
  "unreachable",
  "no-start",
  "unnamed",
  "overlap",
];

// 混雑とのつなぎの状況（ポイント・ルートのうち地図と結び付いている数）。結び付いていないものの一覧へ移れる
function LinkStatusCard({
  status,
  onOpen,
}: {
  status: GraphLinkStatus;
  onOpen: (tab: LinkTab) => void;
}) {
  const { t } = useI18n();
  const missingPoints = status.points.total - status.points.linked;
  const missingRoutes = status.routes.total - status.routes.linked;
  const missing = missingPoints + missingRoutes;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs leading-relaxed">
      <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="font-medium">{t("混雑とのつなぎ")}</span>{" "}
        {missing === 0
          ? t("ポイント・ルートは全部、地図と結び付いています。")
          : t(
              "地図と結び付いていないもの：ポイント {p}件・ルート {r}件（ここが混んでも避けられません。意図して結び付けないものもあります）",
              { p: missingPoints, r: missingRoutes },
            )}
      </span>
      {missing > 0 && (
        <Button
          variant="outline"
          size="sm"
          onPress={() => onOpen(missingPoints > 0 ? "points" : "routes")}
          className="h-7 gap-1 px-2 text-xs"
        >
          {t("結び付いていないものを見る")}
          <ArrowRight className="size-3.5" />
        </Button>
      )}
    </div>
  );
}

// チェックの 1 項目：左に重さの色の帯、題名・重さ・直し方、下に「その場所を表示」と、右に「指摘を非表示」（「表示に戻す」）
function IssueCard({
  issue,
  levelName,
  message,
  muted = false,
  onOpen,
  action,
}: {
  issue: CheckIssue;
  levelName: string;
  message: CheckMessage;
  muted?: boolean;
  onOpen: () => void;
  action: React.ReactNode;
}) {
  const color = CHECK_LEVEL_COLOR[issue.level];
  return (
    <div
      className="flex items-start gap-2.5 rounded-lg border border-l-4 px-3 py-2.5 text-xs leading-relaxed"
      style={{ borderLeftColor: muted ? "var(--studio-divider)" : color }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <span
            className={
              muted
                ? "min-w-0 flex-1 text-[13px] text-muted-foreground"
                : "min-w-0 flex-1 text-[13px] font-medium"
            }
          >
            {message.title}
          </span>
          <span
            className="shrink-0 rounded px-1.5 py-px text-[10px] font-medium"
            style={
              muted
                ? { border: "1px solid var(--studio-divider)" }
                : {
                    background: `color-mix(in srgb, ${color} 16%, transparent)`,
                    color: `color-mix(in srgb, ${color} 70%, var(--studio-text-primary))`,
                  }
            }
          >
            {levelName}
          </span>
        </div>
        {!muted && (
          <span className="mt-0.5 block text-muted-foreground">
            {message.hint}
          </span>
        )}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <Button
            variant="link"
            onPress={onOpen}
            className="h-auto gap-1 p-0 text-xs"
          >
            {message.go}
            <ArrowRight className="size-3" />
          </Button>
          {action}
        </div>
      </div>
    </div>
  );
}
