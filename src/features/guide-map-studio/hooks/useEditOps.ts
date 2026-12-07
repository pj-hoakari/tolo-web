"use client";

import { useI18n } from "../i18n/i18n";
import type {
  ConnectorObject,
  ConnectorType,
  MapObject,
  PaletteKey,
  PlaceObject,
} from "../type";
import { cloneObjects, twinOn, twinsOf } from "../utils/copyObjects";
import {
  dropDanglingStart,
  syncLinkedPositions,
  withLinkedTwins,
} from "../utils/editing";
import {
  bboxOf,
  CONNECTOR_LABEL,
  genId,
  isConnector,
  isTwinOf,
} from "../utils/guideMapDoc";
import type { StudioState } from "./useStudioState";

// 地図の物の操作：変える・足す・消す、選んだ物のまとめての操作、階段・エレベーター、コピー／貼り付け
export function useEditOps(s: StudioState) {
  const {
    doc,
    setDoc,
    setSelectedIds,
    setMenu,
    setNotice,
    clipboardRef,
    pasteCountRef,
    objects,
    lockedIds,
  } = s;
  const { t, connectorName } = useI18n();
  // --- doc 更新ヘルパー ---
  const updateObject = (id: string, patch: Partial<MapObject>) =>
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) =>
        o.id === id ? ({ ...o, ...patch } as MapObject) : o,
      ),
    }));
  const addObject = (o: MapObject) =>
    setDoc((d) => ({ ...d, objects: [...d.objects, o] }));
  const deleteObject = (id: string) => {
    if (lockedIds.has(id)) return;
    setDoc((d) => {
      const gone = withLinkedTwins(d.objects, new Set([id]));
      return dropDanglingStart({
        ...d,
        objects: d.objects.filter((o) => !gone.has(o.id)),
      });
    });
    setSelectedIds((s) => s.filter((x) => x !== id));
  };
  // --- 選択（複数可）に対する一括操作 ---
  const deleteSelected = (ids0: string[]) => {
    const ids = ids0.filter((id) => !lockedIds.has(id)); // 固定したものは消さない
    if (ids.length === 0) {
      if (ids0.length)
        setNotice(t("固定しているので消せません。固定を外してください"));
      setMenu(null);
      return;
    }
    setDoc((d) => {
      const gone = withLinkedTwins(d.objects, new Set(ids));
      return dropDanglingStart({
        ...d,
        objects: d.objects.filter((o) => !gone.has(o.id)),
      });
    });
    setSelectedIds([]);
    setMenu(null);
  };
  const colorSelected = (ids: string[], k: PaletteKey) => {
    const set = new Set(ids);
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) =>
        set.has(o.id) ? ({ ...o, color: k } as MapObject) : o,
      ),
    }));
    setMenu(null);
  };
  // 位置・大きさを数字で変える（X・Y は左上。ピン・文字は点の位置）。階段などは全部の階の分身もそろえる
  const setGeometry = (
    o: MapObject,
    next: { left?: number; top?: number; w?: number; h?: number },
  ) => {
    setDoc((d) => ({
      ...d,
      objects: syncLinkedPositions(
        d.objects.map((x) => {
          if (x.id !== o.id) return x;
          if (x.kind === "area" || x.kind === "route") {
            // 位置は左上で動かし、幅・高さは左上を固定して形ごと伸び縮みさせる
            const bb = bboxOf(x.points);
            const left = next.left ?? bb.x;
            const top = next.top ?? bb.y;
            const sx = next.w !== undefined && bb.w > 0 ? next.w / bb.w : 1;
            const sy = next.h !== undefined && bb.h > 0 ? next.h / bb.h : 1;
            return {
              ...x,
              points: x.points.map((pt) => ({
                x: left + (pt.x - bb.x) * sx,
                y: top + (pt.y - bb.y) * sy,
              })),
            } as MapObject;
          }
          if (x.kind === "text" || (x.kind === "place" && x.shape === "pin"))
            return {
              ...x,
              x: next.left ?? x.x,
              y: next.top ?? x.y,
            } as MapObject;
          const w = next.w ?? x.w;
          const h = next.h ?? x.h;
          const left = next.left ?? x.x - x.w / 2;
          const top = next.top ?? x.y - x.h / 2;
          return { ...x, w, h, x: left + w / 2, y: top + h / 2 } as MapObject;
        }),
        new Set([o.id]),
      ),
    }));
  };

  // 固定する／固定を外す（階段・エレベーターは全部の階の分身もまとめて）
  const lockSelected = (ids: string[], locked: boolean) => {
    setDoc((d) => {
      const set = withLinkedTwins(d.objects, new Set(ids));
      return {
        ...d,
        objects: d.objects.map((o) =>
          set.has(o.id)
            ? ({ ...o, locked: locked || undefined } as MapObject)
            : o,
        ),
      };
    });
    setMenu(null);
  };
  // 選択中の route/area をまとめて通行止め/解除
  const closedSelected = (ids: string[], closed: boolean) => {
    const set = new Set(ids);
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) =>
        set.has(o.id) && o.kind === "area"
          ? ({ ...o, closed } as MapObject)
          : o,
      ),
    }));
    setMenu(null);
  };
  // 選んでいる物をまとめて変える（名前・名前の大きさ・案内から外す など、同じ値を入れる）
  const patchSelected = (ids: string[], patch: Partial<MapObject>) => {
    const set = new Set(ids);
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) =>
        set.has(o.id) ? ({ ...o, ...patch } as MapObject) : o,
      ),
    }));
  };
  // 選択中をまとめて移動（グリッド刻み）
  const nudgeSelected = (ids: string[], dx: number, dy: number) => {
    const set = new Set(ids.filter((id) => !lockedIds.has(id)));
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) => {
        if (!set.has(o.id)) return o;
        if (o.kind === "place" || o.kind === "text")
          return { ...o, x: o.x + dx, y: o.y + dy } as MapObject;
        return {
          ...o,
          points: o.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
        } as MapObject;
      }),
    }));
    setDoc((d) => ({ ...d, objects: syncLinkedPositions(d.objects, set) }));
  };
  // --- 四角などのサイズの均等補正 ---
  const sizeSelected = (ids: string[], dim: "w" | "h" | "both") => {
    const set = new Set(ids);
    const sel = objects.filter(
      (o): o is PlaceObject =>
        set.has(o.id) && o.kind === "place" && o.shape !== "pin",
    );
    if (sel.length < 2) return;
    const w = Math.max(...sel.map((o) => o.w));
    const h = Math.max(...sel.map((o) => o.h));
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) => {
        if (!set.has(o.id) || o.kind !== "place" || o.shape === "pin") return o;
        return {
          ...o,
          w: dim === "h" ? o.w : w,
          h: dim === "w" ? o.h : h,
        } as MapObject;
      }),
    }));
  };
  const duplicateSelected = (ids: string[]) => {
    if (ids.length === 0) return;
    const set = new Set(ids);
    const items = doc.objects.filter((o) => set.has(o.id));
    const clones = cloneObjects(
      doc.floors,
      items,
      twinsOf(doc.objects, items),
      doc.activeFloorId,
      24,
    );
    setDoc((d) => ({ ...d, objects: [...d.objects, ...clones.all] }));
    setSelectedIds(clones.shown.map((c) => c.id));
    setMenu(null);
  };

  // --- 階移動ポイント（同じ link のものが各階にあり、まとめて1つの階段/エスカレーター/エレベーター） ---
  // link は 1 つ、またはグループ（並んだエレベーターなど）の全部の link
  const setConnectorGroup = (
    link: string | string[],
    patch: (o: ConnectorObject) => Partial<ConnectorObject>,
  ) => {
    const links = new Set(typeof link === "string" ? [link] : link);
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) =>
        isConnector(o) && links.has(o.link)
          ? ({ ...o, ...patch(o) } as MapObject)
          : o,
      ),
    }));
  };
  // 名前が既定の名前（日本語・英語どちらでも）のままなら、新しい種類の名前に付け替える
  const isDefaultName = (title: string | undefined, ct: ConnectorType) =>
    title === CONNECTOR_LABEL[ct] || title === connectorName(ct);
  const changeConnectorType = (link: string | string[], ct: ConnectorType) =>
    setConnectorGroup(link, (o) => ({
      connector: ct,
      title: isDefaultName(o.title, o.connector) ? connectorName(ct) : o.title,
      direction: ct === "escalator" ? o.direction : "both",
    }));
  // 既存の四角/丸を「階移動（エレベーター等）」にする：全フロアの同じ位置に分身を置く
  const makeConnector = (id: string, ct: ConnectorType) =>
    setDoc((d) => {
      const o = d.objects.find((x) => x.id === id);
      if (o?.kind !== "place" || isConnector(o)) return d;
      const c: ConnectorObject = {
        ...o,
        connector: ct,
        link: genId("l"),
        direction: "both",
        pin: false,
        title: o.title || connectorName(ct),
      };
      const twins = d.floors
        .filter((f) => f.id !== o.floor)
        .map((f) => twinOn(c, f));
      return {
        ...d,
        objects: [...d.objects.map((x) => (x.id === id ? c : x)), ...twins],
      };
    });
  // 階移動をやめて普通の四角/丸に戻す（他の階の分身は消す）
  const unmakeConnector = (c: ConnectorObject) =>
    setDoc((d) => ({
      ...d,
      objects: d.objects
        .filter((x) => !(isTwinOf(x, c.link) && x.id !== c.id))
        .map((x) =>
          x.id === c.id
            ? ({
                ...x,
                connector: undefined,
                link: undefined,
                direction: undefined,
                bundle: undefined,
              } as MapObject)
            : x,
        ),
    }));

  // --- コピー／貼り付け（⌘C／⌘V／⌘X）---
  const copySelected = (ids: string[]) => {
    const set = new Set(ids);
    const items = doc.objects.filter((o) => set.has(o.id));
    if (items.length === 0) return;
    clipboardRef.current = structuredClone({
      items,
      twins: twinsOf(doc.objects, items),
    });
    pasteCountRef.current = new Map();
    setMenu(null);
  };
  // 選んだ項目を別の階の同じ位置へコピーする（階段・エレベーター等は、その階にまだ無ければ同じ組の分身を置く）
  const copyToFloor = (ids: string[], floorId: string) => {
    const target = doc.floors.find((f) => f.id === floorId);
    if (!target) return;
    const set = new Set(ids);
    const clones: MapObject[] = [];
    for (const o of doc.objects) {
      if (!set.has(o.id)) continue;
      if (isConnector(o)) {
        if (
          !doc.objects.some((x) => isTwinOf(x, o.link) && x.floor === floorId)
        )
          clones.push(twinOn(o, target));
        continue;
      }
      const c = structuredClone(o);
      c.id = genId(o.kind[0]);
      c.floor = floorId;
      clones.push(c);
    }
    setMenu(null);
    if (clones.length === 0) {
      setNotice(t("{floor}にはすでにあります", { floor: target.name }));
      return;
    }
    setDoc((d) => ({ ...d, objects: [...d.objects, ...clones] }));
    setNotice(
      t("{floor}にコピーしました（{n}件）", {
        floor: target.name,
        n: clones.length,
      }),
    );
  };
  const pasteClipboard = () => {
    const { items, twins } = clipboardRef.current;
    if (items.length === 0) return;
    const k = (pasteCountRef.current.get(doc.activeFloorId) ?? 0) + 1;
    pasteCountRef.current.set(doc.activeFloorId, k);
    // 同じ階に貼るときは少しずつずらす。別の階に貼るときは1回目は同じ位置、2回目からずらす
    const n = items[0].floor === doc.activeFloorId ? k : k - 1;
    const clones = cloneObjects(
      doc.floors,
      items,
      twins,
      doc.activeFloorId,
      24 * n,
    );
    setDoc((d) => ({ ...d, objects: [...d.objects, ...clones.all] }));
    setSelectedIds(clones.shown.map((c) => c.id));
    setMenu(null);
  };

  // つながる階を足す（同じ位置に分身を置く）／外す（その階の分身を消す）。
  // グループのときは、グループの全部（いまの階にあるもの）をまとめて
  const toggleConnectorFloor = (
    cs: ConnectorObject | ConnectorObject[],
    floorId: string,
    on: boolean,
  ) =>
    setDoc((d) => {
      const list = Array.isArray(cs) ? cs : [cs];
      const links = new Set(list.map((c) => c.link));
      if (!on)
        return {
          ...d,
          objects: d.objects.filter(
            (o) =>
              !(isConnector(o) && links.has(o.link) && o.floor === floorId),
          ),
        };
      const f = d.floors.find((x) => x.id === floorId);
      if (!f) return d;
      const added = list
        .filter(
          (c) =>
            !d.objects.some((o) => isTwinOf(o, c.link) && o.floor === floorId),
        )
        .map((c) => twinOn(c, f));
      return added.length ? { ...d, objects: [...d.objects, ...added] } : d;
    });

  // --- グループ（並んだエレベーターなどをまとめて設定する。スタジオの中だけで、保存してもお客さんの画面には出ない） ---
  // 選んだ階段・エレベーター（2 つ以上の組）を 1 つのグループにする。全部の階の分身にも同じ印を付ける
  const bundleConnectors = (ids: string[]) => {
    const set = new Set(ids);
    const links = new Set(
      doc.objects
        .filter((o): o is ConnectorObject => set.has(o.id) && isConnector(o))
        .map((o) => o.link),
    );
    if (links.size < 2) return;
    const bundle = genId("b");
    setDoc((d) => {
      // つなぎ（グラフのポイントへの結び付け）もグループで 1 つにする：階ごとに、いちばん多く使われているポイントにそろえる
      const pointOfFloor = new Map<string, string>();
      const counts = new Map<string, Map<string, number>>();
      for (const o of d.objects)
        if (isConnector(o) && links.has(o.link) && o.graphPointId) {
          const c = counts.get(o.floor) ?? new Map<string, number>();
          c.set(o.graphPointId, (c.get(o.graphPointId) ?? 0) + 1);
          counts.set(o.floor, c);
        }
      for (const [floor, c] of counts)
        pointOfFloor.set(floor, [...c].sort((a, b) => b[1] - a[1])[0][0]);
      return {
        ...d,
        objects: d.objects.map((o) =>
          isConnector(o) && links.has(o.link)
            ? ({
                ...o,
                bundle,
                ...(pointOfFloor.has(o.floor)
                  ? { graphPointId: pointOfFloor.get(o.floor) }
                  : {}),
              } as MapObject)
            : o,
        ),
      };
    });
    setMenu(null);
    setNotice(t("グループにしました（{n}つ）", { n: links.size }));
  };
  // グループを解く（全部の階の分身からも印を外す）
  const unbundleConnectors = (bundle: string) => {
    setDoc((d) => ({
      ...d,
      objects: d.objects.map((o) =>
        o.bundle === bundle ? ({ ...o, bundle: undefined } as MapObject) : o,
      ),
    }));
    setMenu(null);
    setNotice(t("グループを解きました"));
  };
  return {
    patchSelected,
    updateObject,
    addObject,
    deleteObject,
    deleteSelected,
    colorSelected,
    setGeometry,
    lockSelected,
    closedSelected,
    nudgeSelected,
    sizeSelected,
    duplicateSelected,
    setConnectorGroup,
    isDefaultName,
    changeConnectorType,
    makeConnector,
    unmakeConnector,
    copySelected,
    copyToFloor,
    pasteClipboard,
    toggleConnectorFloor,
    bundleConnectors,
    unbundleConnectors,
  };
}
