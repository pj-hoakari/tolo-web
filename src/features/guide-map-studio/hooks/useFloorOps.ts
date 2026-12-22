"use client";

import * as React from "react";
import { useI18n } from "../i18n/i18n";
import type { Floor, GuideMapDoc, MapObject } from "../type";
import { twinOn } from "../utils/copyObjects";
import { dropDanglingStart, uniqueName } from "../utils/editing";
import { buildingsOf, genId, isConnector } from "../utils/guideMapDoc";
import type { StudioState } from "./useStudioState";

// 階（フロア）の操作：切り替え・追加・名前・複製・並べ替え・削除（消したあと数秒だけ「元に戻す」）
export function useFloorOps(
  s: StudioState,
  x: {
    fitView: (d: GuideMapDoc, floorId?: string, keepZoom?: boolean) => void;
    confirm: (
      message: string,
      options: { confirmLabel: string; destructive?: boolean },
    ) => Promise<boolean>;
  },
) {
  const {
    doc,
    setDoc,
    setSelectedIds,
    setFloorMenu,
    setShowInfo,
    setNotice,
    activePageId,
    deletedFloor,
    setDeletedFloor,
  } = s;
  const { fitView, confirm } = x;
  const { t } = useI18n();
  // --- フロア操作 ---
  const goFloor = (id: string, d0: GuideMapDoc = doc) => {
    setDoc((d) => ({ ...d, activeFloorId: id }));
    setSelectedIds([]);
    setShowInfo(false);
    // 階ごとに中身の位置が違っても見えるよう、拡大率はそのままで中身を真ん中に寄せる
    fitView(d0, id, true);
  };
  // 階を足す（いつもの「＋」。ダイアログを出さずに、すぐ足す）
  const addFloor = () => createFloor();
  // 外枠を引き継いで階を足す：from の階の建物の外枠だけを、新しい階の同じ位置に写す（元の階は変えない）
  const addFloorWithOutline = (from: string) => createFloor(from);
  const outlinesOf = (floorId: string) =>
    buildingsOf(doc.objects.filter((o) => o.floor === floorId));
  const createFloor = (outlineFrom?: string) => {
    const outlines = outlineFrom ? outlinesOf(outlineFrom) : [];
    // いちばん上の「〇F」の次の番号にする（階の数から決めると、途中の階を消したあとで名前がかぶる）
    const top = Math.max(
      0,
      ...doc.floors.map((x) =>
        Number(/^(\d+)F$/i.exec(x.name.normalize("NFKC"))?.[1] ?? 0),
      ),
    );
    const f: Floor = {
      id: genId("f"),
      name: uniqueName(
        `${Math.max(top, doc.floors.length) + 1}F`,
        doc.floors.map((x) => x.name),
        (n) => `${Math.max(top, doc.floors.length) + n}F`,
      ),
    };
    setDoc((d) => {
      // 既存の階移動ポイント（link ごとに1つ）を新しい階の同じ位置にも置く
      const seen = new Set<string>();
      const twins: MapObject[] = [];
      for (const o of d.objects) {
        if (!isConnector(o) || seen.has(o.link)) continue;
        seen.add(o.link);
        twins.push(twinOn(o, f));
      }
      // 引き継ぐ外枠は、用途「建物の外枠」として写す（前の書き出しの印 room で入っていた外枠も）
      const copied: MapObject[] = outlines.map((o) => ({
        ...structuredClone(o),
        id: genId("a"),
        floor: f.id,
        color: "building",
        graphRouteId: undefined,
        graphPointId: undefined,
        locked: undefined,
      }));
      return {
        ...d,
        floors: [...d.floors, f],
        activeFloorId: f.id,
        objects: [...d.objects, ...copied, ...twins],
      };
    });
    setSelectedIds([]);
    setFloorMenu(null);
    if (outlineFrom)
      setNotice(t("外枠を引き継いで {name} を追加しました", { name: f.name }));
  };
  const renameFloor = (id: string, name: string) =>
    setDoc((d) => ({
      ...d,
      floors: d.floors.map((f) => (f.id === id ? { ...f, name } : f)),
    }));
  // フロアを複製：上にある項目もまるごとコピーして、元の階のすぐ後ろ（右）に入れる。
  // 階段・エレベーター等は全フロア共通なので、同じ link の分身として置く（新しい階ともつながる）。
  const duplicateFloor = (id: string) => {
    const src = doc.floors.find((f) => f.id === id);
    if (!src) return;
    const used = doc.floors.map((f) => f.name);
    const copy: Floor = {
      ...src,
      id: genId("f"),
      name: uniqueName(t("{name}（コピー）", { name: src.name }), used, (n) =>
        t("{name}（コピー{n}）", { name: src.name, n }),
      ),
    };
    const clones: MapObject[] = doc.objects
      .filter((o) => o.floor === id)
      .map((o) => ({
        ...structuredClone(o),
        id: genId(isConnector(o) ? "c" : o.kind[0]),
        floor: copy.id,
      }));
    setDoc((d) => {
      const i = d.floors.findIndex((f) => f.id === id);
      const floors = [
        ...d.floors.slice(0, i + 1),
        copy,
        ...d.floors.slice(i + 1),
      ];
      return {
        ...d,
        floors,
        activeFloorId: copy.id,
        objects: [...d.objects, ...clones],
      };
    });
    setSelectedIds([]);
    setFloorMenu(null);
  };
  // フロアの順番を変える（to＝入れたい位置。並びはタブの左→右）
  const moveFloor = (id: string, to: number) => {
    setDoc((d) => {
      const from = d.floors.findIndex((f) => f.id === id);
      if (from < 0) return d;
      const floors = [...d.floors];
      const [f] = floors.splice(from, 1);
      floors.splice(
        Math.max(0, Math.min(floors.length, to > from ? to - 1 : to)),
        0,
        f,
      );
      return floors.every((x, i) => x === d.floors[i]) ? d : { ...d, floors };
    });
    setFloorMenu(null);
    // エスカレーターの上り・下りは「タブの右＝上の階」で決まるので、並びを変えたら向きが逆になることがある
    if (
      doc.objects.some(
        (o) =>
          isConnector(o) &&
          o.connector === "escalator" &&
          o.direction &&
          o.direction !== "both",
      )
    ) {
      setNotice(
        t(
          "階の並びを変えました。エスカレーターの上り・下りは並びで決まるので、向きを確かめてください",
        ),
      );
    }
  };
  const deleteFloor = async (id: string) => {
    setFloorMenu(null);
    if (doc.floors.length <= 1) return;
    const name = doc.floors.find((f) => f.id === id)?.name ?? "";
    if (
      !(await confirm(
        t("「{name}」と、その階の項目を削除します。よろしいですか？", { name }),
        { confirmLabel: t("削除する"), destructive: true },
      ))
    )
      return;
    // 消したあと数秒だけ「元に戻す」を出すため、消す階とその階の物を覚えておく（タブを消したときと同じ）
    const index = doc.floors.findIndex((f) => f.id === id);
    const floor = doc.floors[index];
    if (!floor) return;
    const objects = doc.objects.filter((o) => o.floor === id);
    setDeletedFloor({
      pageId: activePageId,
      floor,
      index,
      objects,
      ...(doc.startId && objects.some((o) => o.id === doc.startId)
        ? { startId: doc.startId }
        : {}),
      wasActive: doc.activeFloorId === id,
    });
    setDoc((d) => {
      const floors = d.floors.filter((f) => f.id !== id);
      return dropDanglingStart({
        ...d,
        floors,
        activeFloorId: d.activeFloorId === id ? floors[0].id : d.activeFloorId,
        objects: d.objects.filter((o) => o.floor !== id),
      });
    });
    setSelectedIds([]);
  };
  // 消した階を、元の位置に戻す（その階の物・現在地も戻す）。消したときと別のタブでは戻さない
  const restoreFloor = () => {
    if (!deletedFloor || deletedFloor.pageId !== activePageId) return;
    const { floor, index, objects, startId, wasActive } = deletedFloor;
    setDeletedFloor(null);
    setDoc((d) => {
      if (d.floors.some((f) => f.id === floor.id)) return d;
      const floors = [...d.floors];
      floors.splice(Math.min(index, floors.length), 0, floor);
      return {
        ...d,
        floors,
        objects: [...d.objects, ...objects],
        ...(startId && !d.startId ? { startId } : {}),
        activeFloorId: wasActive ? floor.id : d.activeFloorId,
      };
    });
  };
  // 「元に戻す」は数秒で消す。別のマップのタブに移ったら、すぐ消す
  React.useEffect(() => {
    if (!deletedFloor) return;
    if (deletedFloor.pageId !== activePageId) {
      setDeletedFloor(null);
      return;
    }
    const timer = window.setTimeout(() => setDeletedFloor(null), 8000);
    return () => window.clearTimeout(timer);
  }, [deletedFloor, activePageId, setDeletedFloor]);
  return {
    goFloor,
    addFloor,
    addFloorWithOutline,
    outlinesOf,
    renameFloor,
    duplicateFloor,
    moveFloor,
    deleteFloor,
    restoreFloor,
  };
}
