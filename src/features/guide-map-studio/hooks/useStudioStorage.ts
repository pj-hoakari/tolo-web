"use client";

import * as React from "react";
import { useI18n } from "../i18n/i18n";
import type { GuidanceGraph, GuideMapDoc, StudioBook } from "../type";
import {
  GuideMapSaveError,
  guideMapFingerprint,
  loadEventGraph,
  loadGuideMap,
  saveGuideMap,
} from "../utils/guideMapApi";
import { normalizeDoc, studioBookKey } from "../utils/guideMapDoc";
import { readServerPrint, writeServerPrint } from "../utils/serverPrint";
import type { StudioState } from "./useStudioState";

// 保存：このブラウザへの一時保存と復元、tolo-web への保存・読み込み、保存していない変更があるか
export function useStudioStorage(
  s: StudioState,
  x: {
    eventId: string;
    storageId: string;
    skipNextHistory: () => void;
    fitView: (d: GuideMapDoc, floorId?: string, keepZoom?: boolean) => void;
    attachGraph: (g: GuidanceGraph, opts?: { quiet?: boolean }) => void;
    openDoc: (d: GuideMapDoc, name: string) => void;
    isBlank: (d: GuideMapDoc) => boolean;
    notify: (message: string) => Promise<void>;
    confirm: (
      message: string,
      options: { confirmLabel: string; destructive?: boolean },
    ) => Promise<boolean>;
  },
) {
  const {
    doc,
    setDoc,
    pages,
    setPages,
    activePageId,
    setActivePageId,
    setSaveFailed,
    serverSave,
    setServerSave,
    serverPrint,
    setServerPrint,
    serverOffer,
    setServerOffer,
    setServerLoad,
    hydrated,
    setHydrated,
  } = s;
  const {
    eventId,
    storageId,
    skipNextHistory,
    fitView,
    attachGraph,
    openDoc,
    isBlank,
    notify,
    confirm,
  } = x;
  const { t, lang } = useI18n();
  // --- 保存・復元 ---
  // 作業途中は、全部のタブをまとめてこのブラウザに一時保存する（イベントごと）。
  // 一時保存が無ければ、tolo-web に保存した地図（「保存」ボタンで送ったもの）を開く。
  // 一時保存があっても、そのあとに tolo-web へ別の地図が保存されていれば、開くか聞く
  // biome-ignore lint/correctness/useExhaustiveDependencies: 復元するのはイベントが変わったときだけ（fitView は毎回作り直す関数なので入れない）
  React.useEffect(() => {
    let cancelled = false;
    let localDoc: GuideMapDoc | null = null;
    try {
      const rawBook = window.localStorage.getItem(studioBookKey(storageId));
      const book = rawBook ? (JSON.parse(rawBook) as StudioBook) : null;
      const okPages = (
        book?.pages?.filter((p) => p?.id && p.doc?.floors?.length) ?? []
      ).map((p) => ({ ...p, doc: normalizeDoc(p.doc) }));
      if (okPages.length) {
        const active =
          okPages.find((p) => p.id === book?.activePageId) ?? okPages[0];
        skipNextHistory(); // 復元は「元に戻す」の対象にしない
        setPages(okPages);
        setActivePageId(active.id);
        setDoc(active.doc);
        fitView(active.doc);
        setHydrated(true);
        localDoc = active.doc;
      }
    } catch {
      // 壊れた保存は無視
    }
    void syncWithServer(localDoc, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [eventId, storageId]);
  // tolo-web から、保存した地図と、このイベントのグラフ（グラフ編集で保存したもの）を読む。
  // localDoc＝このブラウザに一時保存していた地図。無ければ保存した地図をそのまま開き、あれば、
  // そのあとに別の地図が保存されていたときだけ開くか聞く。グラフは開いている地図に結び付ける（ファイルで読み込まなくてよい）。
  // 読めなくても白紙から作れるようにし、画面で知らせて「もう一度読み込む」でやり直せるようにする
  const syncWithServer = async (
    localDoc: GuideMapDoc | null,
    isCancelled: () => boolean = () => false,
  ) => {
    const knownPrint = readServerPrint(storageId);
    if (!localDoc) setHydrated(false);
    setServerLoad("loading");
    try {
      const [d, graph] = await Promise.all([
        loadGuideMap(eventId, lang),
        loadEventGraph(eventId),
      ]);
      if (isCancelled()) return;
      setServerLoad("idle");
      const print = d ? guideMapFingerprint(d) : null;
      setServerPrint(print);
      writeServerPrint(storageId, print);
      if (d && localDoc) {
        if (print !== knownPrint && print !== guideMapFingerprint(localDoc))
          setServerOffer(d);
      } else if (d) {
        skipNextHistory();
        setPages([{ id: "p1", name: "", doc: d }]);
        setActivePageId("p1");
        setDoc(d);
        fitView(d);
      }
      if (graph) {
        skipNextHistory(); // 開いたときの結び付けは「元に戻す」の対象にしない
        attachGraph(graph, { quiet: true });
      }
    } catch {
      if (!isCancelled()) setServerLoad("failed");
    } finally {
      if (!isCancelled()) setHydrated(true);
    }
  };
  // 変えるたびに保存すると、ドラッグ中はマウスが動くたびに全部のタブを書き込んで重くなるので、
  // 最後の変更から少し待って 1 回だけ保存する。待っている間にページを閉じる・ほかの画面へ移るときは、その場で保存する
  const pendingSaveRef = React.useRef<(() => void) | null>(null);
  React.useEffect(() => {
    if (!hydrated) return;
    const save = () => {
      pendingSaveRef.current = null;
      try {
        const book: StudioBook = {
          activePageId,
          pages: pages.map((p) => (p.id === activePageId ? { ...p, doc } : p)),
        };
        window.localStorage.setItem(
          studioBookKey(storageId),
          JSON.stringify(book),
        );
        setSaveFailed(false);
      } catch {
        // 容量がいっぱいなど。黙っていると閉じたときに消えるので、画面に出して知らせる
        setSaveFailed(true);
      }
    };
    pendingSaveRef.current = save;
    const timer = window.setTimeout(save, 400);
    return () => window.clearTimeout(timer);
  }, [doc, pages, activePageId, storageId, hydrated, setSaveFailed]);
  React.useEffect(() => {
    const flush = () => pendingSaveRef.current?.();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);
  // いま開いているタブの地図を tolo-web に保存する（tolo-web に入る地図はイベントごとに 1 つ）
  const handleServerSave = async () => {
    setServerSave("saving");
    try {
      await saveGuideMap(eventId, doc);
      const print = guideMapFingerprint(doc);
      setServerPrint(print);
      writeServerPrint(storageId, print);
      setServerSave("done");
    } catch (error) {
      setServerSave("idle");
      void notify(
        error instanceof GuideMapSaveError && error.reason === "rejected"
          ? t(
              "tolo-web が地図を受け付けませんでした。グラフに無い階や場所を指していないか、上の「チェック」で確認してください。",
            )
          : error instanceof GuideMapSaveError && error.reason === "forbidden"
            ? t("このイベントの地図を保存する権限がありません。")
            : t(
                "保存できませんでした。通信の状態を確かめて、もう一度お試しください。",
              ),
      );
    }
  };
  // tolo-web に保存していない変更があるか（ドラッグ中に毎回比べないよう、少し遅れた地図で比べる）
  const deferredDoc = React.useDeferredValue(doc);
  // biome-ignore lint/correctness/useExhaustiveDependencies: isBlank は毎回作り直す関数なので入れない
  const unsavedToServer = React.useMemo(
    () =>
      serverPrint !== undefined &&
      (serverPrint === null
        ? !isBlank(deferredDoc)
        : guideMapFingerprint(deferredDoc) !== serverPrint),
    [deferredDoc, serverPrint],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: 聞くのは見つけたときだけ（confirm・openDoc・t は入れない）
  React.useEffect(() => {
    if (!serverOffer) return;
    setServerOffer(null);
    void confirm(
      t(
        "このブラウザで作業したあとに、tolo-web へ別の地図が保存されています。保存されている地図を開きますか？（いまの作業はそのまま残ります）",
      ),
      { confirmLabel: t("保存されている地図を開く") },
    ).then((ok) => {
      if (ok) openDoc(serverOffer, t("保存されている地図"));
    });
  }, [serverOffer]);
  React.useEffect(() => {
    if (serverSave !== "done") return;
    const t = window.setTimeout(() => setServerSave("idle"), 1500);
    return () => window.clearTimeout(t);
  }, [serverSave, setServerSave]);
  return {
    syncWithServer,
    handleServerSave,
    unsavedToServer,
  };
}
