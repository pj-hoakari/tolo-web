"use client";

import * as React from "react";
import type { LinkTab } from "../components/dialogs/GraphLinkDialog";
import type { PlacesFilter } from "../components/dialogs/PlacesListDialog";
import type {
  ConnectorObject,
  ConnectorType,
  Floor,
  GuideMapDoc,
  MapObject,
  PaletteKey,
  StudioPage,
} from "../type";
import {
  buildingsOf,
  DEFAULT_AREA_COLOR,
  DEFAULT_COLOR,
  emptyDoc,
  floorSize,
  INITIAL_FLOOR_ID,
  shownColorOf,
} from "../utils/guideMapDoc";
import type { GapMark, GuideLine } from "../utils/guideMapSnap";
import type { Drag, Tool } from "../utils/shared";
import type { Snapshot } from "../utils/snapshots";
import { useViewPrefs } from "./useViewPrefs";

// 案内マップ・スタジオの画面の状態（地図・タブ・選択・道具・開いている画面など）をまとめたもの。
// 操作（useEditOps・usePages など）は、この戻り値を受け取って、必要な状態だけを読み書きする
export function useStudioState() {
  // 画面だけの設定（全体図・定規・くわしい設定・右の設定）。このブラウザに覚えておく
  const {
    showMini,
    setShowMini,
    showRulers,
    setShowRulers,
    showGrid,
    setShowGrid,
    advancedOpen,
    setAdvancedOpen,
    sideOpen,
    setSideOpen,
    saveViewPrefs,
  } = useViewPrefs();
  const [doc, setDoc] = React.useState<GuideMapDoc>(() =>
    emptyDoc(INITIAL_FLOOR_ID),
  );
  // エクセルのシートのようなタブ（別々のマップ）。表示中のタブの中身は doc にあり、pages 側の doc は切り替えたときに更新する
  const [pages, setPages] = React.useState<StudioPage[]>(() => [
    { id: "p1", name: "", doc: emptyDoc(INITIAL_FLOOR_ID) },
  ]);
  const [activePageId, setActivePageId] = React.useState("p1");
  const [pageMenu, setPageMenu] = React.useState<{
    x: number;
    y: number;
    id: string;
  } | null>(null); // マップタブの右クリックメニュー
  const [editingPage, setEditingPage] = React.useState<string | null>(null); // 名前を編集中のマップタブ
  const [exportPicker, setExportPicker] = React.useState(false); // タブが2つ以上のとき、書き出すマップを選ぶ
  const [deletedPage, setDeletedPage] = React.useState<{
    page: StudioPage;
    index: number;
    wasActive: boolean;
  } | null>(null); // 消したタブ（数秒だけ「元に戻す」を出す）
  const [deletedFloor, setDeletedFloor] = React.useState<{
    /** どのマップのタブで消したか（ほかのタブでは戻さない） */
    pageId: string;
    floor: Floor;
    index: number;
    objects: MapObject[];
    /** 消した階に現在地があったとき、その現在地 */
    startId?: string;
    wasActive: boolean;
  } | null>(null); // 消した階（数秒だけ「元に戻す」を出す）
  const [saveFailed, setSaveFailed] = React.useState(false); // ブラウザに保存できなかった（容量がいっぱいなど）
  const searchRef = React.useRef<HTMLDivElement>(null); // 名前で探す欄（⌘F でフォーカスを移す）
  const [historyList, setHistoryList] = React.useState<
    Snapshot[] | null | "loading"
  >(null); // 保存ポイントの一覧（null＝閉じている）
  const [sideTab, setSideTab] = React.useState<"settings" | "guide">(
    "settings",
  ); // 右の設定のタブ
  const [historyNow, setHistoryNow] = React.useState(0); // 保存ポイントを開いた時刻（「〇分前」の基準）
  const [tool, setTool] = React.useState<Tool>("select");
  const [color, setColor] = React.useState<PaletteKey>(DEFAULT_COLOR); // 部屋・目印などを描く色
  // 範囲（区域）を描く色。部屋の色とは分けて持つ（範囲には範囲だけの色を使う）
  const [areaColor, setAreaColor] =
    React.useState<PaletteKey>(DEFAULT_AREA_COLOR);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [marquee, setMarquee] = React.useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);
  const [menu, setMenu] = React.useState<{ x: number; y: number } | null>(null);
  const [floorMenu, setFloorMenu] = React.useState<{
    x: number;
    y: number;
    id: string;
  } | null>(null); // フロアタブの右クリックメニュー
  const [editingFloor, setEditingFloor] = React.useState<string | null>(null); // 名前を編集中のフロア
  const [drawBox, setDrawBox] = React.useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null); // 四角/丸/エリア ドラッグ中のプレビュー
  const [zoom, setZoom] = React.useState(1);
  const [linkOpen, setLinkOpen] = React.useState(false); // tolo-web のグラフとのつなぎ（一覧）
  const [linkTab, setLinkTab] = React.useState<LinkTab>("points");
  const [linkUnlinkedOnly, setLinkUnlinkedOnly] = React.useState(false);
  const [listOpen, setListOpen] = React.useState(false); // 場所の一覧表
  const [listFilter, setListFilter] = React.useState<PlacesFilter>({
    floor: "",
    query: "",
    unnamed: false,
  }); // 一覧の絞り込み（閉じても残す）
  const [view, setView] = React.useState({ sl: 0, st: 0, cw: 0, ch: 0 }); // 地図の見えている範囲（全体図の枠に使う）
  const [showInfo, setShowInfo] = React.useState(false); // 選択中の情報カードを表示
  const [spaceDown, setSpaceDown] = React.useState(false); // Space押下中はパン
  const [notice, setNotice] = React.useState<string | null>(null); // 画面下に少しだけ出すお知らせ
  const [helpOpen, setHelpOpen] = React.useState(false); // 使い方（Q&A）
  const [exportDone, setExportDone] = React.useState(false); // 書き出した直後の「完了」表示（1.5 秒）
  const [serverSave, setServerSave] = React.useState<
    "idle" | "saving" | "done"
  >("idle"); // tolo-web への保存（保存中・保存した直後の「保存しました」表示）
  // tolo-web に保存されている地図の指紋（null＝まだ保存していない、undefined＝読めていないので分からない）
  const [serverPrint, setServerPrint] = React.useState<
    string | null | undefined
  >(undefined);
  // 開いたときに見つけた、このブラウザでの作業のあとに tolo-web へ保存し直された地図（開くか聞く）
  const [serverOffer, setServerOffer] = React.useState<GuideMapDoc | null>(
    null,
  );
  // tolo-web から保存した地図・グラフを読めなかった（知らせて、もう一度読み込めるようにする）
  const [serverLoad, setServerLoad] = React.useState<
    "idle" | "loading" | "failed"
  >("idle");
  const [guides, setGuides] = React.useState<{
    lines: GuideLine[];
    gaps: GapMark[];
  } | null>(null); // ドラッグ中のスマートガイド
  const [metaDown, setMetaDown] = React.useState(false); // ⌘（Command）押下中もパン（掴んで移動）
  const [preview, setPreview] = React.useState(false); // プレビュー（閲覧）モード：タップで説明を表示
  const [connectorType, setConnectorType] =
    React.useState<ConnectorType>("elevator"); // 「階移動」ツールで置く種類

  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const worldRef = React.useRef<HTMLDivElement>(null);
  const dragRef = React.useRef<Drag>(null);
  // コピーした項目（⌘C・⌘V）
  // コピーした項目。階段・エレベーター等は、ほかの階の分身（どの階につながるか・各階の設定）も一緒に覚える
  const clipboardRef = React.useRef<{
    items: MapObject[];
    twins: ConnectorObject[];
  }>({ items: [], twins: [] });
  const pasteCountRef = React.useRef(new Map<string, number>()); // 貼り付け先の階ごとの回数
  // 開く地図をブラウザの保存か tolo-web から読み終えたか。読み終える前の空の地図で保存を上書きしないよう、次の描画から保存を始める
  const [hydrated, setHydrated] = React.useState(false);
  // 始め方のカードを閉じたタブ
  const [startClosed, setStartClosed] = React.useState<ReadonlySet<string>>(
    new Set(),
  );
  // 読み込むファイルを選ぶ欄（始め方のカードと「ファイル」から開く）
  const importRef = React.useRef<HTMLInputElement>(null);

  const floor =
    doc.floors.find((f) => f.id === doc.activeFloorId) ?? doc.floors[0];
  const { w: worldW, h: worldH } = floorSize(floor);
  const objects = doc.objects.filter((o) => o.floor === doc.activeFloorId);
  // お客さんの画面で壁として描く建物の外枠（いくつでも。範囲の描き分けに使う）
  const buildings = buildingsOf(objects);
  const buildingIds = new Set(buildings.map((b) => b.id));
  const lockedIds = new Set(objects.filter((o) => o.locked).map((o) => o.id));
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const selected = objects.find((o) => o.id === selectedId) ?? null;
  // 選んでいる物の色（全部が同じ色のときだけ。色えらびでその色を光らせる）
  const selectedColors = new Set(
    objects.filter((o) => selectedIds.includes(o.id)).map(shownColorOf),
  );
  const selectedColor =
    selectedColors.size === 1 ? [...selectedColors][0] : null;
  const select = React.useCallback(
    (id: string | null) => setSelectedIds(id ? [id] : []),
    [],
  );
  // 誘導プレビューの出発ピン＝現在地。マップに保存され、書き出した JSON の startId として tolo-web の出発点になる
  // 物を動かしている最中（移動・大きさ変え・頂点）。この間は誘導の道を計算し直さない（離したときに 1 回だけ）
  const [editing, setEditing] = React.useState(false);
  return {
    showMini,
    setShowMini,
    showRulers,
    setShowRulers,
    showGrid,
    setShowGrid,
    advancedOpen,
    setAdvancedOpen,
    sideOpen,
    setSideOpen,
    saveViewPrefs,
    doc,
    setDoc,
    pages,
    setPages,
    activePageId,
    setActivePageId,
    pageMenu,
    setPageMenu,
    editingPage,
    setEditingPage,
    exportPicker,
    setExportPicker,
    deletedPage,
    deletedFloor,
    setDeletedFloor,
    setDeletedPage,
    saveFailed,
    setSaveFailed,
    searchRef,
    historyList,
    setHistoryList,
    sideTab,
    setSideTab,
    historyNow,
    setHistoryNow,
    tool,
    setTool,
    color,
    setColor,
    areaColor,
    setAreaColor,
    selectedIds,
    setSelectedIds,
    marquee,
    setMarquee,
    menu,
    setMenu,
    floorMenu,
    setFloorMenu,
    editingFloor,
    setEditingFloor,
    drawBox,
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
    setView,
    showInfo,
    setShowInfo,
    spaceDown,
    setSpaceDown,
    notice,
    setNotice,
    helpOpen,
    setHelpOpen,
    exportDone,
    setExportDone,
    serverSave,
    setServerSave,
    serverPrint,
    setServerPrint,
    serverOffer,
    setServerOffer,
    serverLoad,
    setServerLoad,
    guides,
    setGuides,
    metaDown,
    setMetaDown,
    preview,
    setPreview,
    connectorType,
    setConnectorType,
    scrollerRef,
    worldRef,
    dragRef,
    clipboardRef,
    pasteCountRef,
    hydrated,
    setHydrated,
    startClosed,
    setStartClosed,
    importRef,
    floor,
    worldW,
    worldH,
    objects,
    buildings,
    buildingIds,
    lockedIds,
    selectedId,
    selected,
    selectedColors,
    selectedColor,
    select,
    editing,
    setEditing,
  };
}

export type StudioState = ReturnType<typeof useStudioState>;
