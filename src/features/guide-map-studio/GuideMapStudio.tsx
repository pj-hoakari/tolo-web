"use client";

import * as React from "react";
import { useStaffStorageScope } from "@/components/pwa/staff-storage-provider";
import { ManagementMain } from "@/features/tenant/management/components/ManagementShell";
import { scopeStaffStorageKey } from "@/lib/pwa/staff-storage";
import { useCanvasPointer } from "./hooks/useCanvasPointer";
import { useEditOps } from "./hooks/useEditOps";
import { useExportImport } from "./hooks/useExportImport";
import { useFloorOps } from "./hooks/useFloorOps";
import { useGraphLink } from "./hooks/useGraphLink";
import { usePages } from "./hooks/usePages";
import { useSnapshots } from "./hooks/useSnapshots";
import { useStudioKeys } from "./hooks/useStudioKeys";
import { useStudioState } from "./hooks/useStudioState";
import { useStudioStorage } from "./hooks/useStudioStorage";
import { useViewport } from "./hooks/useViewport";
import "./studio-theme.css";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { FileTrigger } from "react-aria-components";
import { browser } from "react-dom";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { MiniMap, Rulers } from "./components/canvas/CanvasParts";
import { CheckFocusBanner } from "./components/canvas/CheckFocusBanner";
import { FloorBar } from "./components/canvas/FloorBar";
import { GuestPreview } from "./components/canvas/GuestPreview";
import { MapObjectLayer } from "./components/canvas/MapObjectLayer";
import { MapStatusBar } from "./components/canvas/MapStatusBar";
import { MapZoneLayer } from "./components/canvas/MapZoneLayer";
import { SampleHowTo, useHowTo } from "./components/canvas/SampleHowTo";
import { StartCard } from "./components/canvas/StartCard";
import { CheckDialog } from "./components/dialogs/CheckDialog";
import { useConfirm } from "./components/dialogs/ConfirmDialog";
import { ExportPickerDialog } from "./components/dialogs/ExportPickerDialog";
import { GraphLinkDialog } from "./components/dialogs/GraphLinkDialog";
import { PagesManageDialog } from "./components/dialogs/PagesManageDialog";
import { PlacesListDialog } from "./components/dialogs/PlacesListDialog";
import { SnapshotsDialog } from "./components/dialogs/SnapshotsDialog";
import { StudioHeader } from "./components/header/StudioHeader";
import { ObjectMenu } from "./components/menus/ObjectMenu";
import { TabMenu } from "./components/menus/TabMenu";
import { SidePanel } from "./components/panels/SidePanel";
import { ToolRail } from "./components/toolbar/ToolRail";
import { useCheck } from "./hooks/useCheck";
import { useHistory } from "./hooks/useHistory";
import { useRoutePreview } from "./hooks/useRoutePreview";
import { useI18n } from "./i18n/i18n";
import type { MapObject, PlaceObject } from "./type";
import { type CheckIssue, graphLinkStatus } from "./utils/guideMapCheck";
import { AREA_PALETTE_KEYS, isConnector } from "./utils/guideMapDoc";
import { boxOf, unionBox } from "./utils/guideMapSnap";
import { SVG_DARK, SVG_LIGHT } from "./utils/guideMapSvg";
import { PAN_PAD } from "./utils/shared";

// 使い方（Q&A）の中身は大きいので、開いたときに読み込む
const StudioHelpDialog = dynamic(() =>
  import("./help/StudioHelp").then((m) => m.StudioHelpDialog),
);

// eventId＝このイベントの案内マップ（ブラウザへの保存もイベントごとに分ける）。
// leading は編集ツールバーの左端に置く画面の見出しと戻るリンク。
// 帯を 1 段にまとめて、地図を広く使えるようにする
type GuideMapStudioProps = {
  eventId: string;
  leading?: React.ReactNode;
};

export function GuideMapStudio({ eventId, leading }: GuideMapStudioProps) {
  // スタジオはブラウザだけで描く（ページ側の <Suspense> の中）。地図はブラウザの保存（localStorage・IndexedDB）から読むので、
  // サーバーで描いても空の枠しか出ない。サーバーで描く途中に React Aria の TabPanel などで止まること（開発サーバーの起動直後の HTTP 500）も避ける
  React.use(
    browser(
      "案内マップ・スタジオは、ブラウザに保存した地図を読むので、ブラウザだけで描く",
    ),
  );
  const storageScope = useStaffStorageScope();
  const storageId = scopeStaffStorageKey(eventId, storageScope);
  const { t } = useI18n();
  // 画面の状態（hooks/useStudioState.ts）。操作は役目ごとのフックに分けてある
  const s = useStudioState();
  // マップのタブの整理（一覧で選んでまとめて削除）を開いているか
  const [pagesManageOpen, setPagesManageOpen] = React.useState(false);
  const {
    showMini,
    setShowMini,
    showRulers,
    setShowRulers,
    showGrid,
    setShowGrid,
    sideOpen,
    setSideOpen,
    saveViewPrefs,
    doc,
    setDoc,
    pages,
    setPages,
    activePageId,
    pageMenu,
    setPageMenu,
    setEditingPage,
    exportPicker,
    setExportPicker,
    deletedPage,
    deletedFloor,
    historyList,
    setHistoryList,
    setSideTab,
    historyNow,
    tool,
    setTool,
    color,
    setColor,
    areaColor,
    setAreaColor,
    selectedIds,
    setSelectedIds,
    setMarquee,
    menu,
    setMenu,
    floorMenu,
    setFloorMenu,
    setEditingFloor,
    setDrawBox,
    zoom,
    setZoom,
    linkOpen,
    setLinkOpen,
    linkTab,
    setLinkTab,
    linkUnlinkedOnly,
    setLinkUnlinkedOnly,
    listOpen,
    setListOpen,
    listFilter,
    setListFilter,
    view,
    setShowInfo,
    notice,
    setNotice,
    helpOpen,
    setHelpOpen,
    setGuides,
    preview,
    setPreview,
    scrollerRef,
    worldRef,
    dragRef,
    hydrated,
    startClosed,
    setStartClosed,
    importRef,
    floor,
    worldW,
    worldH,
    objects,
    lockedIds,
    selected,
    selectedColor,
    editing,
    setEditing,
  } = s;
  // 確かめる・知らせる小さな画面（window.confirm / alert の代わり）
  const {
    confirm,
    notify,
    dialog: confirmDialog,
    open: confirmOpen,
  } = useConfirm();
  const { resolvedTheme } = useTheme();
  // 元に戻す／やり直し（⌘Z／⌘⇧Z）。戻した・やり直した後は、無くなった物の選択やメニューを片付ける
  const {
    historyCount,
    commitHistory,
    undo,
    redo,
    skipNextHistory,
    breakHistoryMerge,
    switchPageHistory,
    forgetPageHistory,
  } = useHistory({
    doc,
    setDoc,
    dragRef,
    onJump: (next) => {
      setSelectedIds((ids) =>
        ids.filter((id) => next.objects.some((o) => o.id === id)),
      );
      setMenu(null);
      setGuides(null);
    },
  });
  const route = useRoutePreview(doc, editing);
  const {
    setRouteGoal,
    previewCrowd,
    setPreviewCrowd,
    floorName,
    shownName,
    previewCrowdMap,
    plainSteps,
    avoided,
    routeSteps,
    routeMarks,
    routeFloors,
    titleOf,
  } = route;
  const setRouteStart = React.useCallback(
    (id: string) => setDoc((d) => ({ ...d, startId: id || undefined })),
    [setDoc],
  );
  const { fitView, focusObject, zoomBy } = useViewport(s);
  const {
    updateObject,
    addObject,
    deleteObject,
    deleteSelected,
    colorSelected,
    setGeometry,
    lockSelected,
    patchSelected,
    nudgeSelected,
    sizeSelected,
    duplicateSelected,
    setConnectorGroup,
    changeConnectorType,
    makeConnector,
    unmakeConnector,
    copySelected,
    copyToFloor,
    pasteClipboard,
    toggleConnectorFloor,
    bundleConnectors,
    unbundleConnectors,
  } = useEditOps(s);
  const {
    goFloor,
    addFloor,
    renameFloor,
    duplicateFloor,
    addFloorWithOutline,
    outlinesOf,
    moveFloor,
    deleteFloor,
    restoreFloor,
  } = useFloorOps(s, { fitView, confirm });
  const { loadGraphFile, attachGraph, setFloorGroup } = useGraphLink(s, {
    notify,
    skipNextHistory,
  });
  const {
    pageName,
    livePages,
    isBlank,
    resetWork,
    goPage,
    newPage,
    openDoc,
    duplicatePage,
    renamePage,
    movePage,
    deletePage,
    deletePages,
    restorePage,
  } = usePages(s, {
    fitView,
    switchPageHistory,
    forgetPageHistory,
    setRouteGoal,
    setPreviewCrowd,
  });
  // タブの右上の × ／タブで Delete：確かめてから、そのタブを削除する（消したあとは数秒だけ「元に戻す」も出る）
  const closePage = async (id: string) => {
    const i = pages.findIndex((p) => p.id === id);
    if (i < 0 || pages.length <= 1) return;
    const name = pageName(pages[i], i);
    if (
      !(await confirm(
        t("「{name}」のタブを削除します。よろしいですか？", { name }),
        { confirmLabel: t("削除する"), destructive: true },
      ))
    )
      return;
    deletePage(id);
  };
  const { exportPageDoc, handleImport, loadSample, printFloors } =
    useExportImport(s, { pageName, openDoc, attachGraph, notify });
  // チェック（一覧・地図の上の印・上の帯の数）
  const {
    check,
    checkDoc,
    closeCheck,
    runCheck,
    messageOf: checkMessageOf,
    setIgnored: setCheckIgnored,
    focus: checkFocus,
    setFocus: setCheckFocus,
    focusMark,
    needsLook,
  } = useCheck({
    doc,
    setDoc,
    pages,
    setPages,
    activePageId,
    preview,
    isBlank,
    onExport: exportPageDoc,
  });
  // 作り方の見本のタブか（見本は「このように作る」を見せるためのもので、そのまま使う地図ではない）
  const isSamplePage = (id: string) =>
    Boolean(pages.find((p) => p.id === id)?.sample);
  const activeIsSample = isSamplePage(activePageId);
  // 見本のタブを書き出す前に確かめる（書き出したファイルを tolo-web に読み込むと、お客さんの画面に見本が出るため）
  const confirmSampleExport = async (id: string) =>
    !isSamplePage(id) ||
    (await confirm(
      t(
        "これは作り方の見本です。書き出したファイルを tolo-web に読み込むと、お客さんの画面に KCG本館の地図が出ます。書き出しますか？",
      ),
      { confirmLabel: t("書き出す") },
    ));
  // 書き出す前に、行けない場所などが無いかチェックする（問題が無ければそのまま書き出す）
  const handleExport = async () => {
    if (pages.length > 1) {
      setExportPicker(true);
      return;
    }
    if (await confirmSampleExport(activePageId)) runCheck(activePageId, true);
  };
  const exportPage = async (id: string) => {
    setExportPicker(false);
    if (await confirmSampleExport(id)) runCheck(id, true);
  };
  const exportAnyway = () => {
    if (!check) return;
    exportPageDoc(check.pageId);
    closeCheck();
  };
  const { syncWithServer, handleServerSave, unsavedToServer } =
    useStudioStorage(s, {
      eventId,
      storageId,
      skipNextHistory,
      fitView,
      attachGraph,
      openDoc,
      isBlank,
      notify,
      confirm,
    });
  // 右上の「保存」・⌘S：見本のタブのときは、お客さんの画面に見本が出てしまうので確かめてから保存する
  const saveToServer = async () => {
    if (
      activeIsSample &&
      !(await confirm(
        t(
          "これは作り方の見本です。このまま保存すると、お客さんの画面に KCG本館の地図が出ます。保存しますか？",
        ),
        { confirmLabel: t("保存する") },
      ))
    )
      return;
    await handleServerSave();
  };
  const {
    openHistory,
    saveManualSnapshot,
    renameSnapshotTo,
    removeSnapshot,
    restoreSnapshot,
    openSnapshotInTab,
  } = useSnapshots(s, {
    storageId,
    pageName,
    notify,
    breakHistoryMerge,
    resetWork,
    fitView,
    goPage,
  });

  // 編集 ⇄ プレビュー 切り替え（作業中の状態はリセット）
  const switchPreview = (on: boolean) => {
    setPreview(on);
    setSelectedIds([]);
    setShowInfo(false);
    setDrawBox(null);
    setMarquee(null);
    setMenu(null);
    setTool("select");
    dragRef.current = null;
    setEditing(false);
  };

  // チェックの項目を押したら、そのタブ・階・場所を表示する
  // 別のタブの項目なら、そのタブに切り替えてから、そのタブの地図で場所を探す
  const openIssue = (is: CheckIssue) => {
    const target = checkDoc;
    if (!check || !target) return;
    const pageId = check.pageId;
    if (pageId !== activePageId) goPage(pageId);
    closeCheck();
    window.setTimeout(() => {
      switch (is.kind) {
        case "no-start":
          // 右の「誘導」の「現在地」を開いて、選べるようにする
          setSelectedIds([]);
          setSideOpen(true);
          setSideTab("guide");
          window.setTimeout(() => {
            const el = document.getElementById("route-start");
            el?.scrollIntoView({ block: "center", behavior: "smooth" });
            el?.focus();
          }, 80);
          return;
        case "no-graph":
          setLinkOpen(true);
          return;
        case "floor-no-group":
          if (is.floorId) goFloor(is.floorId, target);
          setLinkTab("floors");
          setLinkOpen(true);
          return;
      }
      if (is.objectId) {
        setSideOpen(true);
        focusObject(is.objectId, target);
        // 重なっているものは、2つとも選ぶ
        if (is.otherId) setSelectedIds([is.objectId, is.otherId]);
        // 地図の上で、その場所を光らせる
        setCheckFocus({ pageId, issue: is });
      } else if (is.floorId) {
        setSelectedIds([]);
        goFloor(is.floorId, target);
        fitView(target, is.floorId);
        // 階の問題は、その階のタブを光らせる
        setCheckFocus({ pageId, issue: is });
      }
    }, 0);
  };

  // 地図の物を選んだら、右の設定を「設定」のタブにする（誘導のタブを見ていても、選んだ物の設定がすぐ出るように）
  const selectedCount = selectedIds.length;
  React.useEffect(() => {
    if (selectedCount > 0) setSideTab("settings");
  }, [selectedCount, setSideTab]);
  // 右の設定を出す・しまう（地図を広く使いたいとき）
  const toggleSide = (open: boolean = !sideOpen) => {
    setSideOpen(open);
    saveViewPrefs({ side: open });
  };
  const {
    objectAt,
    onWorldDown,
    onWorldContextMenu,
    onVertexDown,
    onResizeDown,
    onMove,
    onUp,
    rulersOn,
    rulerXRef,
    rulerYRef,
    coordRef,
    showCursor,
    worldCursor,
    resizable,
  } = useCanvasPointer(s, { addObject, commitHistory });
  // 作り方の見本のタブだけ：カーソルを合わせた物の「作り方」を、カーソルのそばに出す（マウスのとき・編集中だけ）。
  // カードの位置は、カーソルが動くたびに直接動かす（画面全体を描き直さないため）
  // 左の「色」に範囲の色を並べるか：範囲の道具のとき、または選択の道具で、選んでいる物が全部区域（建物の外枠ではない範囲）のとき。
  // 部屋・目印などの道具のときは、次に描く物の色なので、区域を選んでいても部屋の色を並べる
  const selectedObjects = objects.filter((o) => selectedIds.includes(o.id));
  const railAreaMode =
    tool === "area" ||
    (tool === "select" &&
      selectedObjects.length > 0 &&
      selectedObjects.every(
        (o) => o.kind === "area" && o.color !== "building",
      ));
  const howToOf = useHowTo();
  const [howToId, setHowToId] = React.useState<string | null>(null);
  const howToRef = React.useRef<HTMLDivElement>(null);
  const howToPos = React.useRef({ x: 0, y: 0 });
  const placeHowTo = () => {
    const el = howToRef.current;
    if (!el) return;
    const { x, y } = howToPos.current;
    const gap = 16;
    const left =
      x + gap + el.offsetWidth > window.innerWidth
        ? x - gap - el.offsetWidth
        : x + gap;
    const top =
      y + gap + el.offsetHeight > window.innerHeight
        ? y - gap - el.offsetHeight
        : y + gap;
    el.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: 出す物が変わったとき（カードの大きさが変わる）に置き直す
  React.useLayoutEffect(() => {
    placeHowTo();
  }, [howToId]);
  const onCanvasMove = (e: React.PointerEvent) => {
    onMove(e);
    if (
      !activeIsSample ||
      preview ||
      dragRef.current ||
      e.pointerType !== "mouse"
    ) {
      if (howToId) setHowToId(null);
      return;
    }
    howToPos.current = { x: e.clientX, y: e.clientY };
    const id = objectAt(e) ?? null;
    if (id !== howToId) setHowToId(id);
    else placeHowTo();
  };
  const howToObject =
    howToId && activeIsSample && !preview
      ? doc.objects.find((o) => o.id === howToId)
      : undefined;
  useStudioKeys(s, {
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
  });
  React.useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2400);
    return () => window.clearTimeout(t);
  }, [notice, setNotice]);
  // 右クリックの「案内から外す」の対象：選んでいる物のうち、部屋・区画・目印（右の設定の「案内から外す」と同じ）
  const selectedSet = new Set(selectedIds);
  const menuExcludable = menu
    ? doc.objects.filter(
        (o): o is PlaceObject =>
          selectedSet.has(o.id) && o.kind === "place" && !isConnector(o),
      )
    : [];
  // 右クリックの「色を変える」：範囲（区域）だけを選んでいるときは、範囲だけの色を出す
  const menuAreasOnly =
    menu !== null &&
    doc.objects.some((o) => selectedSet.has(o.id)) &&
    doc.objects
      .filter((o) => selectedSet.has(o.id))
      .every((o) => o.kind === "area" && o.color !== "building");

  return (
    <div className="guide-map-studio relative flex h-full min-h-[560px] flex-col overflow-hidden bg-muted">
      {confirmDialog}
      {/* 読み込むファイルを選ぶ（「ファイル」→「読み込む」と始め方のカードから、importRef で開く）。
          FileTrigger は押す部品を中に置く決まりなので、見えないボタンを置く（押すのはメニューとカードのほう）。
          <Tabs> の外に置く（Tabs は中身をもう一度隠れた所に描いてタブを集めるので、中に置くと二重になる） */}
      <FileTrigger
        ref={importRef}
        acceptedFileTypes={["application/json", ".json"]}
        onSelect={(files) => void handleImport(files?.[0])}
      >
        <Button className="hidden" aria-hidden>
          {t("読み込む")}
        </Button>
      </FileTrigger>
      {/* マップのタブ：押す（矢印キーで移って Enter）とそのマップを表示する（タブは上の帯、中身は作業場） */}
      <Tabs
        selectedKey={activePageId}
        onSelectionChange={(key) => goPage(String(key))}
        keyboardActivation="manual"
        className={cn("min-h-0 flex-1 gap-0", !hydrated && "invisible")}
      >
        <StudioHeader
          s={s}
          pageName={pageName}
          isBlank={isBlank}
          goPage={goPage}
          newPage={newPage}
          renamePage={renamePage}
          movePage={movePage}
          loadSample={loadSample}
          printFloors={printFloors}
          syncWithServer={syncWithServer}
          handleServerSave={saveToServer}
          unsavedToServer={unsavedToServer}
          openHistory={openHistory}
          runCheck={runCheck}
          needsLook={needsLook}
          historyCount={historyCount}
          undo={undo}
          redo={redo}
          handleExport={handleExport}
          onManagePages={() => setPagesManageOpen(true)}
          onClosePage={(id) => void closePage(id)}
          leading={leading}
        />
        {/* 作業場：道具・地図・右の設定。画面いっぱいに広げるが、大きな画面では広がりすぎないよう最大幅を決める */}
        <TabsContent
          // いま表示しているマップのタブの中身（id が選んでいるタブと同じときだけ描かれる）
          id={activePageId}
          // relative：狭い画面では、右の設定をこの中で地図に重ねて出す
          className="relative mx-auto mt-0 flex min-h-0 w-full max-w-[1760px] flex-1 gap-3 overflow-x-auto p-3 focus-visible:ring-0 focus-visible:ring-offset-0 lg:overflow-visible"
        >
          {/* 道具の列（細め：アイコン＋小さな名前。使い方とキーはマウスを置くと出る） */}
          <ToolRail
            tool={tool}
            onTool={setTool}
            areaMode={railAreaMode}
            color={railAreaMode ? areaColor : color}
            onColor={(k) => {
              // 範囲の色は区域だけに、部屋の色は範囲以外だけに付ける（建物の外枠の色が変わって外枠でなくなるのも防ぐ）
              const targets = objects
                .filter((o) => selectedIds.includes(o.id))
                .filter((o) =>
                  railAreaMode
                    ? o.kind === "area" && o.color !== "building"
                    : o.kind !== "area",
                )
                .map((o) => o.id);
              if (railAreaMode) setAreaColor(k);
              else setColor(k);
              if (targets.length) colorSelected(targets, k);
            }}
            hasSelection={selectedIds.length > 0}
            disabled={preview}
          />
          {/* @container：地図の下の帯が、地図の枠の幅で並べ方を変える（MapStatusBar） */}
          <ManagementMain className="@container flex min-w-64 flex-col overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_-18px_rgba(0,0,0,0.25)] lg:min-w-0">
            {/* 階のタブ：押す（矢印キーで移って Enter）とその階を表示する。切り替えは重いので、矢印キーで移っただけでは切り替えない */}
            <Tabs
              selectedKey={doc.activeFloorId}
              onSelectionChange={(key) => goFloor(String(key))}
              keyboardActivation="manual"
              className="contents"
            >
              <FloorBar
                s={s}
                focusObject={focusObject}
                goFloor={goFloor}
                addFloor={addFloor}
                renameFloor={renameFloor}
                moveFloor={moveFloor}
                floorName={floorName}
                routeFloors={routeFloors}
                titleOf={titleOf}
                focusMark={focusMark}
                switchPreview={switchPreview}
                toggleSide={toggleSide}
              />
              {/* 表示中の階の地図（階のタブが指す中身） */}
              <TabsContent
                id={doc.activeFloorId}
                className="relative mt-0 min-h-0 flex-1 focus-visible:ring-0 focus-visible:ring-offset-0"
              >
                <div
                  ref={scrollerRef}
                  className="studio-thin-scroll absolute inset-0 overflow-auto bg-[var(--studio-map)]"
                >
                  {/* biome-ignore lint/a11y/noStaticElementInteractions: 地図の上で描く・動かす操作（マウス・ペン）。キーボードでは道具のキーと矢印キーで操作する */}
                  <div
                    style={{
                      width: worldW * zoom + PAN_PAD * 2,
                      height: worldH * zoom + PAN_PAD * 2,
                      ...(showGrid && !preview
                        ? {
                            backgroundImage:
                              "linear-gradient(to right, color-mix(in srgb, var(--foreground) 16%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--foreground) 16%, transparent) 1px, transparent 1px), linear-gradient(to right, color-mix(in srgb, var(--foreground) 7%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--foreground) 7%, transparent) 1px, transparent 1px)",
                            backgroundSize: `${200 * zoom}px ${200 * zoom}px, ${200 * zoom}px ${200 * zoom}px, ${40 * zoom}px ${40 * zoom}px, ${40 * zoom}px ${40 * zoom}px`,
                            backgroundPosition: `${PAN_PAD}px ${PAN_PAD}px`,
                          }
                        : {}),
                    }}
                    // 地図の外側の余白（グリッドが見えている所）でも、置く・選ぶ・動かすができるように、操作はこの広い面で受ける。
                    // 座標は地図（worldRef）の左上を基準に計算するので、余白ではマイナスの位置になる
                    data-keep-selection
                    onPointerDown={(e) => {
                      setHowToId(null);
                      onWorldDown(e);
                    }}
                    onPointerMove={onCanvasMove}
                    onPointerUp={onUp}
                    onPointerCancel={onUp}
                    onPointerLeave={() => {
                      if (rulersOn) showCursor(null);
                      setHowToId(null);
                    }}
                    onContextMenu={onWorldContextMenu}
                    className={cn("touch-none select-none", worldCursor)}
                  >
                    <div
                      ref={worldRef}
                      data-keep-selection
                      className="relative"
                      style={{
                        width: worldW,
                        height: worldH,
                        transform: `translate(${PAN_PAD}px, ${PAN_PAD}px) scale(${zoom})`,
                        transformOrigin: "0 0",
                      }}
                    >
                      <MapZoneLayer
                        s={s}
                        onVertexDown={onVertexDown}
                        previewCrowdMap={previewCrowdMap}
                        plainSteps={plainSteps}
                        avoided={avoided}
                        routeSteps={routeSteps}
                      />

                      <MapObjectLayer
                        s={s}
                        goFloor={goFloor}
                        onResizeDown={onResizeDown}
                        resizable={resizable}
                        floorName={floorName}
                        routeMarks={routeMarks}
                        focusMark={focusMark}
                      />
                    </div>
                  </div>
                </div>
                {/* 始め方のカード：白紙の地図のときだけ。何かを描く・閉じると消える */}
                {hydrated &&
                  !preview &&
                  isBlank(doc) &&
                  !startClosed.has(activePageId) && (
                    <StartCard
                      onBlank={() => {
                        setStartClosed((s) => new Set(s).add(activePageId));
                        setTool("rect");
                      }}
                      onImport={() => importRef.current?.click()}
                      onHelp={() => setHelpOpen(true)}
                      onClose={() =>
                        setStartClosed((s) => new Set(s).add(activePageId))
                      }
                    />
                  )}
                {howToObject && (
                  <SampleHowTo
                    howTo={howToOf(howToObject, doc)}
                    tipRef={howToRef}
                  />
                )}
                <CheckFocusBanner
                  s={s}
                  runCheck={runCheck}
                  setCheckIgnored={setCheckIgnored}
                  checkFocus={checkFocus}
                  setCheckFocus={setCheckFocus}
                  focusMark={focusMark}
                />
                {/* 定規（上と左）：地図の座標の目盛り・マウスの位置・選んでいるものの範囲 */}
                {rulersOn && (
                  <Rulers
                    zoom={zoom}
                    view={view}
                    selBox={
                      selectedIds.length
                        ? unionBox(
                            objects
                              .filter((o) => selectedIds.includes(o.id))
                              .map(boxOf),
                          )
                        : null
                    }
                    markXRef={rulerXRef}
                    markYRef={rulerYRef}
                  />
                )}
                {/* 全体図（ミニマップ）：いま見ている範囲を枠で示す。押した所へ移動 */}
                {showMini && floor && (
                  <MiniMap
                    doc={doc}
                    floor={floor}
                    zoom={zoom}
                    view={view}
                    onJump={(x, y) => {
                      const sc = scrollerRef.current;
                      if (sc)
                        sc.scrollTo({
                          left: PAN_PAD + x * zoom - sc.clientWidth / 2,
                          top: PAN_PAD + y * zoom - sc.clientHeight / 2,
                        });
                    }}
                  />
                )}
                {/* プレビュー：ゲストページの「案内マップ」を、そのまま重ねて出す（スタジオの地図は残しておき、編集に戻ると元の位置のまま） */}
                {preview && <GuestPreview doc={doc} crowd={previewCrowd} />}
              </TabsContent>
              {/* 地図の下の細い帯：マウスの位置・定規・全体図・拡大縮小（プレビュー中は、ゲストページの地図の中で拡大するので出さない） */}
              {!preview && (
                <MapStatusBar
                  coordRef={coordRef}
                  showCoords={rulersOn}
                  showRulerToggle={!preview}
                  showGrid={showGrid}
                  onToggleGrid={() => {
                    setShowGrid(!showGrid);
                    saveViewPrefs({ grid: !showGrid });
                  }}
                  showRulers={showRulers}
                  onToggleRulers={() => {
                    setShowRulers(!showRulers);
                    saveViewPrefs({ rulers: !showRulers });
                  }}
                  showMini={showMini}
                  onToggleMini={() => {
                    setShowMini(!showMini);
                    saveViewPrefs({ showMini: !showMini });
                  }}
                  zoom={zoom}
                  onFit={() => fitView(doc)}
                  onZoomBy={zoomBy}
                  onZoomReset={() => setZoom(1)}
                />
              )}
            </Tabs>
          </ManagementMain>

          {/* プロパティ */}
          {/* 右の設定：「設定」「誘導」のタブで分け、中だけスクロールする。\ キーでしまえる */}
          {sideOpen && (
            <SidePanel
              s={s}
              updateObject={updateObject}
              deleteObject={deleteObject}
              deleteSelected={deleteSelected}
              colorSelected={colorSelected}
              setGeometry={setGeometry}
              lockSelected={lockSelected}
              patchSelected={patchSelected}
              sizeSelected={sizeSelected}
              duplicateSelected={duplicateSelected}
              setConnectorGroup={setConnectorGroup}
              changeConnectorType={changeConnectorType}
              makeConnector={makeConnector}
              unmakeConnector={unmakeConnector}
              copyToFloor={copyToFloor}
              toggleConnectorFloor={toggleConnectorFloor}
              bundleConnectors={bundleConnectors}
              unbundleConnectors={unbundleConnectors}
              goFloor={goFloor}
              renameFloor={renameFloor}
              duplicateFloor={duplicateFloor}
              addFloorWithOutline={addFloorWithOutline}
              outlinesOf={outlinesOf}
              deleteFloor={deleteFloor}
              setFloorGroup={setFloorGroup}
              previewCrowd={previewCrowd}
              shownName={shownName}
              route={route}
              toggleSide={toggleSide}
              setRouteStart={setRouteStart}
            />
          )}
        </TabsContent>
      </Tabs>
      {!hydrated && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          {leading}
          <p role="status">{t("tolo-web から地図を読み込んでいます…")}</p>
        </div>
      )}

      {helpOpen && <StudioHelpDialog onClose={() => setHelpOpen(false)} />}
      {notice && (
        <div
          role="status"
          className="studio-fade fixed bottom-8 left-1/2 z-[60] -translate-x-1/2 rounded-md bg-primary px-5 py-2.5 text-sm tracking-[0.04em] text-primary-foreground"
        >
          {notice}
        </div>
      )}

      {/* 新規作成：どんなマップを作るか選ぶ */}

      {/* tolo-web のグラフとのつなぎ */}
      {linkOpen && (
        <GraphLinkDialog
          doc={doc}
          selected={selected}
          floorName={floorName}
          tab={linkTab}
          onTab={setLinkTab}
          unlinkedOnly={linkUnlinkedOnly}
          onUnlinkedOnly={setLinkUnlinkedOnly}
          onLoadGraph={(f) => void loadGraphFile(f)}
          onFloorGroup={setFloorGroup}
          onPatch={patchSelected}
          onShow={(id) => {
            setLinkOpen(false);
            focusObject(id);
          }}
          onClose={() => setLinkOpen(false)}
        />
      )}

      {/* 場所の一覧表 */}
      {listOpen && (
        <PlacesListDialog
          doc={doc}
          floorName={floorName}
          filter={listFilter}
          onFilter={setListFilter}
          onChange={updateObject}
          onShow={(id) => {
            setListOpen(false);
            focusObject(id);
          }}
          onClose={() => setListOpen(false)}
        />
      )}

      {/* 保存ポイント */}
      {historyList && (
        <SnapshotsDialog
          list={historyList}
          now={historyNow}
          activeFloorId={doc.activeFloorId}
          theme={resolvedTheme === "dark" ? SVG_DARK : SVG_LIGHT}
          onSave={(label) => saveManualSnapshot(label)}
          onRename={renameSnapshotTo}
          onRestore={restoreSnapshot}
          onRemove={(id) => void removeSnapshot(id)}
          onOpenInTab={openSnapshotInTab}
          onClose={() => setHistoryList(null)}
        />
      )}

      {/* タブ・階を消した直後だけ「元に戻す」（数秒で消える） */}
      {deletedPage ? (
        <UndoToast
          message={t("タブ「{name}」を削除しました", {
            name: deletedPage.page.name,
          })}
          undoLabel={t("元に戻す")}
          onUndo={restorePage}
        />
      ) : (
        deletedFloor &&
        deletedFloor.pageId === activePageId && (
          <UndoToast
            message={t("階「{name}」を削除しました", {
              name: deletedFloor.floor.name,
            })}
            undoLabel={t("元に戻す")}
            onUndo={restoreFloor}
          />
        )
      )}

      {/* 書き出す前のチェック */}
      {check && (
        <CheckDialog
          check={check}
          pageLabel={
            pages.length > 1
              ? (() => {
                  const i = pages.findIndex((p) => p.id === check.pageId);
                  return i >= 0 ? pageName(pages[i], i) : "";
                })()
              : ""
          }
          ignored={new Set(checkDoc?.checkIgnored ?? [])}
          linkStatus={checkDoc ? graphLinkStatus(checkDoc) : null}
          onOpenUnlinked={(tab) => {
            closeCheck();
            setLinkTab(tab);
            setLinkUnlinkedOnly(true);
            setLinkOpen(true);
          }}
          messageOf={checkMessageOf}
          onOpenIssue={openIssue}
          onIgnore={(is) => setCheckIgnored(check.pageId, is, true)}
          onRestore={(is) => setCheckIgnored(check.pageId, is, false)}
          onExportAnyway={exportAnyway}
          onClose={closeCheck}
        />
      )}

      {/* マップタブの右クリックメニュー */}
      {pageMenu && (
        <TabMenu
          x={pageMenu.x}
          y={pageMenu.y}
          label={t("マップのタブのメニュー")}
          index={pages.findIndex((p) => p.id === pageMenu.id)}
          count={pages.length}
          deleteBlockedTitle={t("最後の1つのタブは削除できません")}
          onClose={() => setPageMenu(null)}
          onRename={() => {
            setEditingPage(pageMenu.id);
            setPageMenu(null);
          }}
          onMove={(to) => movePage(pageMenu.id, to)}
          onDuplicate={() => duplicatePage(pageMenu.id)}
          onDelete={() => deletePage(pageMenu.id)}
        />
      )}

      {/* 書き出すマップを選ぶ（タブが2つ以上のときだけ） */}
      {pagesManageOpen && (
        <PagesManageDialog
          pages={livePages}
          activePageId={activePageId}
          pageName={pageName}
          onDelete={deletePages}
          onClose={() => setPagesManageOpen(false)}
        />
      )}
      {exportPicker && (
        <ExportPickerDialog
          pages={livePages}
          activePageId={activePageId}
          pageName={pageName}
          onPick={exportPage}
          onClose={() => setExportPicker(false)}
        />
      )}

      {/* フロアタブの右クリックメニュー */}
      {floorMenu && (
        <TabMenu
          x={floorMenu.x}
          y={floorMenu.y}
          label={t("階のタブのメニュー")}
          index={doc.floors.findIndex((f) => f.id === floorMenu.id)}
          count={doc.floors.length}
          deleteBlockedTitle={t("最後の1フロアは削除できません")}
          onClose={() => setFloorMenu(null)}
          onRename={() => {
            setEditingFloor(floorMenu.id);
            setFloorMenu(null);
          }}
          onMove={(to) => moveFloor(floorMenu.id, to)}
          onDuplicate={() => duplicateFloor(floorMenu.id)}
          onAddWithOutline={
            outlinesOf(floorMenu.id).length > 0
              ? () => addFloorWithOutline(floorMenu.id)
              : undefined
          }
          onDelete={() => deleteFloor(floorMenu.id)}
        />
      )}

      {/* 右クリックのコンテキストメニュー */}
      {menu && (
        <ObjectMenu
          x={menu.x}
          y={menu.y}
          count={selectedIds.length}
          allLocked={selectedIds.every((id) => lockedIds.has(id))}
          excludable={menuExcludable.length}
          allExcluded={menuExcludable.every((o) => o.closed)}
          otherFloors={doc.floors.filter((f) => f.id !== doc.activeFloorId)}
          selectedColor={selectedColor}
          colorKeys={menuAreasOnly ? AREA_PALETTE_KEYS : undefined}
          onClose={() => setMenu(null)}
          onDuplicate={() => duplicateSelected(selectedIds)}
          onDelete={() => deleteSelected(selectedIds)}
          onLock={(locked) => lockSelected(selectedIds, locked)}
          onExclude={(excluded) => {
            patchSelected(
              menuExcludable.map((o) => o.id),
              { closed: excluded || undefined } as Partial<MapObject>,
            );
            setMenu(null);
          }}
          onCopyToFloor={(floorId) => copyToFloor(selectedIds, floorId)}
          onColor={(k) => colorSelected(selectedIds, k)}
        />
      )}
    </div>
  );
}

// 消した直後に出す「〇〇を削除しました ［元に戻す］」
function UndoToast({
  message,
  undoLabel,
  onUndo,
}: {
  message: string;
  undoLabel: string;
  onUndo: () => void;
}) {
  return (
    <div
      role="status"
      className="studio-fade fixed bottom-8 left-1/2 z-[61] flex -translate-x-1/2 items-center gap-4 rounded-md bg-primary py-2 pr-2 pl-5 text-sm tracking-[0.04em] text-primary-foreground"
    >
      {message}
      <Button
        variant="secondary"
        size="sm"
        onPress={onUndo}
        className="h-auto rounded bg-card px-3 py-1 text-xs text-foreground hover:bg-card/90"
      >
        {undoLabel}
      </Button>
    </div>
  );
}
