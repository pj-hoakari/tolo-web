"use client";

import {
  BookmarkPlus,
  Download,
  FilePlus,
  Link2,
  ListChecks,
  Printer,
  Sparkles,
  Table2,
  Upload,
} from "lucide-react";
import type * as React from "react";
import { Button } from "@/components/ui/button";
import type { useCheck } from "../../hooks/useCheck";
import type { useExportImport } from "../../hooks/useExportImport";
import type { useHistory } from "../../hooks/useHistory";
import type { usePages } from "../../hooks/usePages";
import type { useSnapshots } from "../../hooks/useSnapshots";
import type { StudioState } from "../../hooks/useStudioState";
import type { useStudioStorage } from "../../hooks/useStudioStorage";
import { useI18n } from "../../i18n/i18n";
import {
  CHECK_LEVEL_COLOR,
  CHECK_LEVEL_ON_COLOR,
} from "../../utils/guideMapCheck";
import { Hint } from "../parts/Hint";
import { HeaderMenu } from "./HeaderMenu";
import { StudioHelpButton } from "./HelpButton";
import { PageTabs } from "./PageTabs";
import { SaveActions } from "./SaveActions";
import { StudioNotice } from "./StudioNotice";

// 上の帯（1段目）：（ページから渡された見出しなど）・マップのタブ・ファイルの操作・チェック・つなぎ・一覧・使い方・保存と書き出し。
// 下に、tolo-web から読めなかったとき・ブラウザに保存できなかったときのお知らせを出す
export function StudioHeader({
  s,
  pageName,
  isBlank,
  goPage,
  newPage,
  renamePage,
  movePage,
  loadSample,
  printFloors,
  syncWithServer,
  handleServerSave,
  unsavedToServer,
  openHistory,
  runCheck,
  needsLook,
  historyCount,
  undo,
  redo,
  handleExport,
  onManagePages,
  onClosePage,
  leading,
}: {
  s: StudioState;
  pageName: ReturnType<typeof usePages>["pageName"];
  isBlank: ReturnType<typeof usePages>["isBlank"];
  goPage: ReturnType<typeof usePages>["goPage"];
  newPage: ReturnType<typeof usePages>["newPage"];
  renamePage: ReturnType<typeof usePages>["renamePage"];
  movePage: ReturnType<typeof usePages>["movePage"];
  loadSample: ReturnType<typeof useExportImport>["loadSample"];
  printFloors: ReturnType<typeof useExportImport>["printFloors"];
  syncWithServer: ReturnType<typeof useStudioStorage>["syncWithServer"];
  handleServerSave: ReturnType<typeof useStudioStorage>["handleServerSave"];
  unsavedToServer: ReturnType<typeof useStudioStorage>["unsavedToServer"];
  openHistory: ReturnType<typeof useSnapshots>["openHistory"];
  runCheck: ReturnType<typeof useCheck>["runCheck"];
  needsLook: ReturnType<typeof useCheck>["needsLook"];
  historyCount: ReturnType<typeof useHistory>["historyCount"];
  undo: ReturnType<typeof useHistory>["undo"];
  redo: ReturnType<typeof useHistory>["redo"];
  handleExport: () => void;
  /** マップのタブの整理を開く */
  onManagePages: () => void;
  /** タブの右上の × で、そのタブを削除する（確かめてから） */
  onClosePage: (id: string) => void;
  leading?: React.ReactNode;
}) {
  const {
    doc,
    pages,
    activePageId,
    setPageMenu,
    editingPage,
    setEditingPage,
    saveFailed,
    setLinkOpen,
    setListOpen,
    setHelpOpen,
    exportDone,
    serverSave,
    serverLoad,
    importRef,
  } = s;
  const { t } = useI18n();
  return (
    <>
      {/* 上の帯（1段目）：（ページから渡された見出しなど）・マップのタブ・ファイルの操作・確かめる・書き出す・（言語やテーマなど） */}
      <div
        data-guide-map-toolbar
        className="z-30 flex min-h-14 shrink-0 border-b bg-card"
      >
        <div className="mx-auto flex w-full max-w-[1760px] min-w-0 flex-wrap items-center gap-2 px-3 py-2 min-[1280px]:flex-nowrap min-[1280px]:gap-2.5 min-[1280px]:px-4 min-[1280px]:py-0">
          {leading && (
            <>
              <div className="flex max-w-full shrink-0 items-center gap-2">
                {leading}
              </div>
              <span aria-hidden className="h-5 w-px shrink-0 bg-border" />
            </>
          )}
          {/* マップのタブ（エクセルのシートのように、別々のマップを切り替える） */}
          <PageTabs
            pages={pages}
            pageName={pageName}
            editingPageId={editingPage}
            onEdit={setEditingPage}
            onRename={renamePage}
            onMove={movePage}
            onMenu={(x, y, id) => {
              // 右クリックしたタブを表示してから、そのタブのメニューを出す
              goPage(id);
              setPageMenu({ x, y, id });
            }}
            onAdd={newPage}
            onManage={onManagePages}
            onClose={onClosePage}
          />

          <span className="hidden flex-1 min-[1280px]:block" />
          {/* ファイル：作る・開く・読み込む・残す・画像・印刷をひとまとめに */}
          <HeaderMenu
            label={t("ファイル")}
            icon={FilePlus}
            items={[
              {
                id: "new",
                icon: FilePlus,
                label: t("新規作成"),
                sub: t(
                  "白紙のマップを新しいタブで作ります（いまのマップはそのまま残ります）",
                ),
                run: newPage,
              },
              {
                id: "sample",
                icon: Sparkles,
                label: t("作り方の見本を見る"),
                sub: t(
                  "案内マップの作り方の例（KCG本館）を、新しいタブで開きます。部屋・階段・エレベーターの置き方や、名前・色の付け方の参考にしてください。いまのマップはそのまま残ります",
                ),
                run: () => void loadSample(),
              },
              {
                id: "import",
                icon: Upload,
                label: t("読み込む"),
                sub: t("書き出した地図・グラフのファイルを開きます"),
                run: () => importRef.current?.click(),
              },
              {
                id: "save-points",
                icon: BookmarkPlus,
                label: t("保存ポイント"),
                sub: t(
                  "いまの地図を保存ポイントにしたり、保存ポイントの状態に戻したりします",
                ),
                run: () => void openHistory(),
                group: "",
              },
              {
                id: "print",
                icon: Printer,
                label: t("印刷"),
                sub: t(
                  "全部の階を1ページずつ印刷します（PDF にも保存できます）",
                ),
                run: printFloors,
                group: "",
              },
            ]}
          />
          {/* チェック：まちがい（行けない場所など）が無いか調べる。要確認があれば数を出す */}
          <Button
            variant="outline"
            onPress={() => runCheck(activePageId, false)}
            aria-label={
              needsLook.n > 0
                ? t("チェック（要確認 {n}件）", { n: needsLook.n })
                : t("チェック")
            }
            className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
          >
            <ListChecks className="size-4" />
            <span className="hidden min-[1200px]:inline">{t("チェック")}</span>
            {needsLook.n > 0 && needsLook.level && (
              <span
                className="rounded-full px-1.5 font-mono text-[10px] leading-4"
                style={{
                  background: CHECK_LEVEL_COLOR[needsLook.level],
                  // 黄色の上は白い字が読みにくいので、黒に近い字にする
                  color: CHECK_LEVEL_ON_COLOR[needsLook.level],
                }}
              >
                {needsLook.n}
              </span>
            )}
          </Button>
          {/* つなぎ（グラフと地図の結び付け）・一覧：よく使うので、メニューにしまわずに並べる */}
          <Hint text={t("グラフと地図を結び付ける")}>
            <Button
              variant="outline"
              onPress={() => setLinkOpen(true)}
              aria-label={t("つなぎ")}
              className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
            >
              <Link2 className="size-4" />
              <span className="hidden min-[1200px]:inline">{t("つなぎ")}</span>
            </Button>
          </Hint>
          <Hint text={t("部屋・目印を表で見て、名前や色を直す")}>
            <Button
              variant="outline"
              onPress={() => setListOpen(true)}
              aria-label={t("一覧")}
              className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
            >
              <Table2 className="size-4" />
              <span className="hidden min-[1200px]:inline">{t("一覧")}</span>
            </Button>
          </Hint>
          <StudioHelpButton onClick={() => setHelpOpen(true)} compact />
          <SaveActions
            canUndo={historyCount.past > 0}
            canRedo={historyCount.future > 0}
            onUndo={undo}
            onRedo={redo}
            serverSave={serverSave}
            unsavedToServer={unsavedToServer}
            onServerSave={handleServerSave}
            exportDone={exportDone}
            onExport={handleExport}
          />
        </div>
      </div>
      {serverLoad === "failed" && (
        <StudioNotice
          title={t("tolo-web から読み込めませんでした。")}
          message={t(
            "保存した地図やグラフが出ていない可能性があります。通信の状態を確かめて、もう一度読み込んでください。",
          )}
        >
          <Button
            size="sm"
            onPress={() => void syncWithServer(isBlank(doc) ? null : doc)}
            className="h-8 shrink-0 px-3 text-xs"
          >
            {t("もう一度読み込む")}
          </Button>
        </StudioNotice>
      )}
      {saveFailed && (
        <StudioNotice
          title={t("ブラウザに保存できませんでした。")}
          message={t(
            "保存できる量を超えています。このまま閉じると最後の変更が消えます。「書き出す」でファイルに保存するか、使っていないタブを減らしてください。",
          )}
        >
          <Button
            size="sm"
            onPress={handleExport}
            className="h-8 shrink-0 gap-1.5 px-3 text-xs"
          >
            <Download className="size-3.5" />
            {t("書き出す")}
          </Button>
        </StudioNotice>
      )}
    </>
  );
}
