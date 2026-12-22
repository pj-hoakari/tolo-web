"use client";

// 保存ポイント：いまの地図に名前を付けて残し、あとでその状態に戻す（名前の変更・削除・新しいタブで開く）

import { BookmarkPlus, Pencil, Plus, Trash2 } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TextField } from "@/components/ui/textfield";
import { cn } from "@/lib/utils";
import { useI18n } from "../../i18n/i18n";
import {
  floorSvg,
  resolveMapColors,
  SVG_DARK,
  type SvgTheme,
} from "../../utils/guideMapSvg";
import type { Snapshot } from "../../utils/snapshots";
import { Hint } from "../parts/Hint";
import { Modal, ModalAbout, ModalTitle } from "./Modal";

/** 保存ポイントの日時（例：11/9 14:05） */
export const snapshotClock = (at: number) => {
  const d = new Date(at);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

type SnapshotsDialogProps = {
  list: Snapshot[] | "loading";
  now: number;
  activeFloorId: string;
  theme: SvgTheme;
  onSave: (label: string) => Promise<boolean>;
  onRename: (id: number, label: string) => Promise<void>;
  /** 戻したら true。戻す前の保存に失敗して戻さなかったら false */
  onRestore: (snap: Snapshot, saveFirst: boolean) => Promise<boolean>;
  onRemove: (id: number) => void;
  onOpenInTab: (snap: Snapshot) => void;
  onClose: () => void;
};

export function SnapshotsDialog({
  list,
  now,
  activeFloorId,
  theme,
  onSave,
  onRename,
  onRestore,
  onRemove,
  onOpenInTab,
  onClose,
}: SnapshotsDialogProps) {
  const { t } = useI18n();
  const [snapLabel, setSnapLabel] = React.useState(""); // 新しく作る保存ポイントの名前
  const [snapEdit, setSnapEdit] = React.useState<{
    id: number;
    label: string;
  } | null>(null); // 名前を変えている保存ポイント
  const [histConfirm, setHistConfirm] = React.useState<{
    id: number;
    kind: "restore" | "delete" | "save-failed";
  } | null>(null); // 「戻す」「削除」の確認（save-failed＝戻す前の保存に失敗して、まだ戻していない）
  const [restoring, setRestoring] = React.useState(false);
  const restore = async (snap: Snapshot, saveFirst: boolean) => {
    setRestoring(true);
    const done = await onRestore(snap, saveFirst);
    setRestoring(false);
    if (!done && snap.id !== undefined)
      setHistConfirm({ id: snap.id, kind: "save-failed" });
  };
  const commitSnapEdit = async () => {
    if (!snapEdit) return;
    setSnapEdit(null);
    await onRename(snapEdit.id, snapEdit.label.trim());
  };
  // 開いた時刻からどれくらい前か
  const ago = (at: number) => {
    const m = Math.floor((now - at) / 60_000);
    if (m < 1) return t("たった今");
    if (m < 60) return t("{n}分前", { n: m });
    if (m < 60 * 24) return t("{n}時間前", { n: Math.floor(m / 60) });
    return t("{n}日前", { n: Math.floor(m / 60 / 24) });
  };
  return (
    <Modal
      width="2xl"
      className="flex max-h-[calc(85vh-2.5rem)] flex-col"
      onClose={onClose}
      onEscape={() => (histConfirm ? setHistConfirm(null) : onClose())}
    >
      <ModalTitle>
        <BookmarkPlus className="size-4" />
        {t("保存ポイント")}
      </ModalTitle>
      <ModalAbout>
        {t(
          "いまの地図に名前を付けて保存しておき、あとでその状態に戻せます。案を試す前などに作っておくと安心です。このブラウザの中だけに残り、ページを開き直しても使えます。",
        )}
      </ModalAbout>
      {/* いまの状態を残す */}
      <form
        className="mt-3 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void onSave(snapLabel).then((ok) => ok && setSnapLabel(""));
        }}
      >
        <TextField
          // 開いたときに、すぐ名前を入力できるようにする
          autoFocus
          value={snapLabel}
          onChange={setSnapLabel}
          maxLength={40}
          aria-label={t("保存ポイントの名前")}
          className="min-w-0 flex-1"
        >
          <Input
            placeholder={t("名前（任意）例：案A・入口を広げる前")}
            className="h-9 bg-transparent px-3"
          />
        </TextField>
        <Button
          type="submit"
          size="sm"
          className="h-9 shrink-0 gap-1.5 px-3 text-xs"
        >
          <Plus className="size-3.5" />
          {t("いまの状態を保存")}
        </Button>
      </form>
      {list === "loading" ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t("読み込んでいます…")}
        </p>
      ) : list.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t(
            "まだ保存ポイントがありません。名前を入れて「いまの状態を保存」を押すと作れます。",
          )}
        </p>
      ) : (
        <ul className="studio-thin-scroll mt-3 flex min-h-0 flex-col gap-1.5 overflow-auto">
          {list.map((snap, i) => {
            const fl =
              snap.doc.floors.find((f) => f.id === activeFloorId) ??
              snap.doc.floors[0];
            const thumb = floorSvg(snap.doc, fl.id, { theme });
            const confirming =
              histConfirm && histConfirm.id === snap.id
                ? histConfirm.kind
                : null;
            return (
              <li
                key={snap.id ?? i}
                className={cn(
                  "rounded-md border p-2",
                  confirming && "border-primary",
                )}
              >
                <div className="flex items-center gap-3">
                  {/* biome-ignore lint/performance/noImgElement: SVG の data URL をそのまま出す（画像の最適化は要らない） */}
                  <img
                    // 画像の中では CSS の変数が効かないので、地図の色を画面のテーマの実際の色に置き換える
                    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(resolveMapColors(thumb.svg, theme === SVG_DARK ? "dark" : "light"))}`}
                    alt=""
                    className="h-14 w-24 shrink-0 rounded border bg-background object-contain"
                  />
                  <span className="min-w-0 flex-1">
                    {snapEdit && snapEdit.id === snap.id ? (
                      <TextField
                        // 名前の編集を始めたときに、すぐ入力できるようにする
                        autoFocus
                        value={snapEdit.label}
                        maxLength={40}
                        onChange={(label) =>
                          setSnapEdit({ id: snapEdit.id, label })
                        }
                        onBlur={() => void commitSnapEdit()}
                        onKeyDown={(e) => {
                          // 入力欄が消えても Esc で閉じられるよう、ダイアログにフォーカスを戻す
                          // （Esc はここで止まるので、ダイアログは閉じない）
                          const dialog = (
                            e.target as HTMLElement
                          ).closest<HTMLElement>("[role=dialog]");
                          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                            dialog?.focus();
                            void commitSnapEdit();
                          } else if (e.key === "Escape") {
                            setSnapEdit(null);
                            dialog?.focus();
                          } else e.continuePropagation();
                        }}
                        aria-label={t("保存ポイントの名前")}
                      >
                        <Input
                          placeholder={t("名前（任意）例：案A・入口を広げる前")}
                          className="h-7 bg-transparent px-2"
                        />
                      </TextField>
                    ) : (
                      <Hint text={t("名前を変える")}>
                        <Button
                          variant="ghost"
                          onPress={() =>
                            snap.id !== undefined &&
                            setSnapEdit({
                              id: snap.id,
                              label: snap.label ?? "",
                            })
                          }
                          className="group -mx-1 flex h-auto max-w-full justify-start gap-1.5 rounded px-1 py-0 text-left"
                        >
                          <span
                            className={cn(
                              "truncate",
                              !snap.label && "text-muted-foreground",
                            )}
                          >
                            {snap.label || t("（名前なし）")}
                          </span>
                          <Pencil className="size-3 shrink-0 text-muted-foreground opacity-60 group-hover:opacity-100" />
                        </Button>
                      </Hint>
                    )}
                    <span className="block font-mono text-[11px] text-muted-foreground">
                      {ago(snap.at)} · {snapshotClock(snap.at)} ·{" "}
                      {t("{f}フロア・{n}件", {
                        f: snap.doc.floors.length,
                        n: snap.doc.objects.length,
                      })}
                    </span>
                  </span>
                  {!confirming && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onPress={() => onOpenInTab(snap)}
                        className="h-8 shrink-0 px-2.5 text-xs font-normal"
                      >
                        {t("新しいタブで開く")}
                      </Button>
                      <Button
                        size="sm"
                        onPress={() =>
                          snap.id !== undefined &&
                          setHistConfirm({ id: snap.id, kind: "restore" })
                        }
                        className="h-8 shrink-0 px-2.5 text-xs"
                      >
                        {t("この状態に戻す")}
                      </Button>
                      <Hint text={t("この保存ポイントを削除")}>
                        <Button
                          variant="outline"
                          size="icon"
                          onPress={() =>
                            snap.id !== undefined &&
                            setHistConfirm({ id: snap.id, kind: "delete" })
                          }
                          aria-label={t("この保存ポイントを削除")}
                          className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </Hint>
                    </>
                  )}
                </div>
                {/* 戻す・削除の前の確認 */}
                {confirming && (
                  <div
                    role="alert"
                    className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-background px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 flex-1 leading-relaxed">
                      {confirming === "save-failed"
                        ? t(
                            "いまの地図を保存ポイントにできなかったため、戻していません（いまの地図はそのままです）。もう一度試すか、保存せずに戻すかを選んでください。",
                          )
                        : confirming === "restore"
                          ? t(
                              "いまの地図が、この状態に置き換わります。いまの地図を残しておきたいときは「保存してから戻す」を選んでください（戻した直後なら ⌘Z でも取り消せます）。",
                            )
                          : t(
                              "この保存ポイントを削除します。削除すると元に戻せません。",
                            )}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      // 確認を出したら、まず「キャンセル」へフォーカスを移す（すぐ Esc・Enter で答えられるように）
                      autoFocus
                      onPress={() => setHistConfirm(null)}
                      className="h-7 px-2.5 text-xs font-normal"
                    >
                      {t("キャンセル")}
                    </Button>
                    {confirming === "restore" ||
                    confirming === "save-failed" ? (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          isDisabled={restoring}
                          onPress={() => void restore(snap, false)}
                          className="h-7 px-2.5 text-xs font-normal"
                        >
                          {t("保存せずに戻す")}
                        </Button>
                        <Button
                          size="sm"
                          isDisabled={restoring}
                          onPress={() => void restore(snap, true)}
                          className="h-7 px-2.5 text-xs"
                        >
                          {confirming === "save-failed"
                            ? t("もう一度、保存してから戻す")
                            : t("保存してから戻す")}
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        onPress={() => {
                          if (snap.id === undefined) return;
                          setHistConfirm(null);
                          onRemove(snap.id);
                        }}
                        className="h-7 px-2.5 text-xs"
                      >
                        {t("削除する")}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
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
