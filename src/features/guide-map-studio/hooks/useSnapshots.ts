"use client";

import { snapshotClock } from "../components/dialogs/SnapshotsDialog";
import { useI18n } from "../i18n/i18n";
import type { GuideMapDoc, StudioPage } from "../type";
import { genId, normalizeDoc } from "../utils/guideMapDoc";
import {
  addSnapshot,
  deleteSnapshot,
  listSnapshots,
  nowMs,
  renameSnapshot,
  type Snapshot,
} from "../utils/snapshots";
import type { useHistory } from "./useHistory";
import type { StudioState } from "./useStudioState";

// 保存ポイント（好きなときに、いまの地図を名前を付けて残し、あとでその状態に戻せる）
export function useSnapshots(
  s: StudioState,
  x: {
    storageId: string;
    pageName: (p: StudioPage, i: number) => string;
    notify: (message: string) => Promise<void>;
    breakHistoryMerge: ReturnType<typeof useHistory>["breakHistoryMerge"];
    resetWork: () => void;
    fitView: (d: GuideMapDoc, floorId?: string, keepZoom?: boolean) => void;
    goPage: (id: string, list?: StudioPage[]) => void;
  },
) {
  const {
    doc,
    setDoc,
    pages,
    activePageId,
    historyList,
    setHistoryList,
    setHistoryNow,
    setNotice,
  } = s;
  const {
    storageId,
    pageName,
    notify,
    breakHistoryMerge,
    resetWork,
    fitView,
    goPage,
  } = x;
  const { t } = useI18n();
  // --- 保存ポイント（好きなときに、いまの地図を名前を付けて残し、あとでその状態に戻せる）---
  // 保存ポイントはタブごと（どのイベントのタブかも含めて分ける）
  const snapshotKey = `${storageId}:${activePageId}`;
  // 一覧を開く・読み直す
  const refreshHistory = async () => {
    const all = await listSnapshots(snapshotKey).catch(() => [] as Snapshot[]);
    setHistoryList(all.map((x) => ({ ...x, doc: normalizeDoc(x.doc) })));
  };
  const openHistory = async () => {
    setHistoryNow(Date.now());
    setHistoryList("loading");
    await refreshHistory();
  };
  // いまの状態を保存ポイントにする（⌘S でも）
  // できたら true（名前の欄を空にするのに使う）
  const saveManualSnapshot = async (
    label: string,
    quiet = false,
  ): Promise<boolean> => {
    const i = pages.findIndex((p) => p.id === activePageId);
    const at = nowMs();
    try {
      await addSnapshot({
        pageId: snapshotKey,
        pageName: i >= 0 ? pageName(pages[i], i) : "",
        at,
        doc,
        label: label.trim(),
      });
    } catch {
      void notify(t("保存ポイントを作れませんでした。"));
      return false;
    }
    if (!quiet)
      setNotice(
        label.trim()
          ? t("保存ポイント「{name}」を作りました", { name: label.trim() })
          : t(
              "保存ポイントを作りました（名前は「保存ポイント」の一覧で付けられます）",
            ),
      );
    if (historyList) {
      setHistoryNow(nowMs());
      await refreshHistory();
    }
    return true;
  };
  // 保存ポイントの名前を変える（⌘S で名前なしのまま作ったものにも、あとから付けられる）
  const renameSnapshotTo = async (id: number, label: string) => {
    await renameSnapshot(id, label).catch(
      () => void notify(t("名前を変えられませんでした。")),
    );
    await refreshHistory();
  };
  const removeSnapshot = async (id: number) => {
    await deleteSnapshot(id).catch(() => {});
    await refreshHistory();
  };
  // 保存ポイントの状態に戻す（⌘Z で取り消せる）。saveFirst＝戻す前に、いまの地図も保存ポイントにしておく
  const restoreSnapshot = async (snap: Snapshot, saveFirst: boolean) => {
    if (saveFirst)
      await saveManualSnapshot(
        t("「{name}」に戻す前", { name: snap.label || snapshotClock(snap.at) }),
        true,
      );
    const d = {
      ...snap.doc,
      activeFloorId: snap.doc.floors.some((f) => f.id === doc.activeFloorId)
        ? doc.activeFloorId
        : snap.doc.activeFloorId,
    };
    breakHistoryMerge();
    setDoc(d);
    resetWork();
    fitView(d);
    setHistoryList(null);
    setNotice(
      t("{time}の状態に戻しました（⌘Z で取り消せます）", {
        time: snap.label || snapshotClock(snap.at),
      }),
    );
  };
  const openSnapshotInTab = (snap: Snapshot) => {
    const id = genId("p");
    const i = pages.findIndex((p) => p.id === activePageId);
    setHistoryList(null);
    goPage(id, [
      ...pages,
      {
        id,
        name: t("{name}（{time}）", {
          name: pageName(pages[i], i),
          time: snap.label || snapshotClock(snap.at),
        }),
        doc: structuredClone(snap.doc),
      },
    ]);
  };
  return {
    openHistory,
    saveManualSnapshot,
    renameSnapshotTo,
    removeSnapshot,
    restoreSnapshot,
    openSnapshotInTab,
  };
}
