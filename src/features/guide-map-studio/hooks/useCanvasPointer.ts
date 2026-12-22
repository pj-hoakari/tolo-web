"use client";

import * as React from "react";
import { isAreaColor } from "@/features/guest/info/guideMapStyle";
import { useI18n } from "../i18n/i18n";
import type {
  AreaObject,
  ConnectorObject,
  MapObject,
  PlaceObject,
  Pt,
  TextObject,
} from "../type";
import { twinOn } from "../utils/copyObjects";
import { GRID_SNAP, snap, syncLinkedPositions } from "../utils/editing";
import {
  bboxOf,
  DEFAULT_AREA_COLOR,
  genId,
  hasInfo,
  isConnector,
  MARKER_SIZE_MAX,
  MARKER_SIZE_MIN,
  markBoxOf,
} from "../utils/guideMapDoc";
import { boxOf, smartSnap, snapResize, unionBox } from "../utils/guideMapSnap";
import { hitTest as hitTestObjects } from "../utils/hitTest";
import type { Corner } from "../utils/shared";
import type { useHistory } from "./useHistory";
import type { StudioState } from "./useStudioState";

// 地図の上のマウス・ペンの操作：置く・描く・選ぶ・動かす・大きさを変える・頂点・範囲選択・掴んで移動・右クリック。定規の目印も
export function useCanvasPointer(
  s: StudioState,
  x: {
    addObject: (o: MapObject) => void;
    commitHistory: ReturnType<typeof useHistory>["commitHistory"];
  },
) {
  const {
    showRulers,
    doc,
    setDoc,
    tool,
    setTool,
    color,
    areaColor,
    selectedIds,
    setSelectedIds,
    marquee,
    setMarquee,
    setMenu,
    drawBox,
    setDrawBox,
    zoom,
    setShowInfo,
    spaceDown,
    setGuides,
    metaDown,
    preview,
    connectorType,
    scrollerRef,
    worldRef,
    dragRef,
    objects,
    lockedIds,
    selected,
    select,
    setEditing,
  } = s;
  const { addObject, commitHistory } = x;
  const { t, connectorName } = useI18n();
  // --- 座標変換（グリッドにスナップ。PowerPoint と同じく、Alt を押している間はそろえず好きな位置にする） ---
  const rawPoint = (e: { clientX: number; clientY: number }): Pt => {
    const r = worldRef.current?.getBoundingClientRect() ?? { left: 0, top: 0 };
    return {
      x: (e.clientX - r.left) / zoom,
      y: (e.clientY - r.top) / zoom,
    };
  };
  const worldPoint = (e: {
    clientX: number;
    clientY: number;
    altKey?: boolean;
  }): Pt => {
    const p = rawPoint(e);
    return e.altKey ? p : { x: snap(p.x), y: snap(p.y) };
  };
  // --- 当たり判定（hitTest.ts）。いま表示している階の物から探す ---
  const hitTest = (p: Pt, areaInterior = false) =>
    hitTestObjects(objects, p, zoom, areaInterior);

  // --- ポインタ操作 ---
  const onWorldDown = (e: React.PointerEvent) => {
    if (e.button === 2) return;
    // ⌘ or Space を押しながら（または中ボタン）＝掴んで地図を移動。どの道具を選んでいても優先する
    if (!preview && (spaceDown || metaDown || e.metaKey || e.button === 1)) {
      setMenu(null);
      const sc = scrollerRef.current;
      if (sc) {
        dragRef.current = {
          kind: "pan",
          cx: e.clientX,
          cy: e.clientY,
          sl: sc.scrollLeft,
          st: sc.scrollTop,
          moved: false,
        };
        worldRef.current?.setPointerCapture(e.pointerId);
      }
      return;
    }
    // プレビュー：ドラッグ＝地図移動、動かさずに離したら「タップ」として説明を表示（onUp で処理）
    if (preview) {
      setMenu(null);
      const sc = scrollerRef.current;
      if (sc) {
        dragRef.current = {
          kind: "pan",
          cx: e.clientX,
          cy: e.clientY,
          sl: sc.scrollLeft,
          st: sc.scrollTop,
          moved: false,
          tap: hitTest(rawPoint(e), true),
        };
        worldRef.current?.setPointerCapture(e.pointerId);
      }
      return;
    }
    const p = worldPoint(e);
    if (tool === "rect" || tool === "circle" || tool === "area") {
      dragRef.current = { kind: "draw", shape: tool, start: p, cur: p };
      setDrawBox({ x: p.x, y: p.y, w: 0, h: 0 });
      worldRef.current?.setPointerCapture(e.pointerId);
      return;
    }
    if (tool === "pin") {
      const o: PlaceObject = {
        id: genId("p"),
        kind: "place",
        floor: doc.activeFloorId,
        color,
        x: p.x,
        y: p.y,
        shape: "pin",
        w: 120,
        h: 48,
        title: t("新しい場所"),
      };
      addObject(o);
      select(o.id);
      setTool("select");
      return;
    }
    if (tool === "connector") {
      const o: ConnectorObject = {
        id: genId("c"),
        kind: "place",
        floor: doc.activeFloorId,
        color,
        x: p.x,
        y: p.y,
        shape: "pin",
        w: 120,
        h: 48,
        title: connectorName(connectorType),
        connector: connectorType,
        link: genId("l"),
        direction: "both",
      };
      // 階段・エスカレーター・エレベーターは、どの階でも同じ位置にある → 全フロアに分身を置く
      const targets = doc.floors.filter((f) => f.id !== doc.activeFloorId);
      setDoc((d) => ({
        ...d,
        objects: [...d.objects, o, ...targets.map((f) => twinOn(o, f))],
      }));
      select(o.id);
      setTool("select");
      return;
    }
    if (tool === "text") {
      const o: TextObject = {
        id: genId("t"),
        kind: "text",
        floor: doc.activeFloorId,
        color,
        x: p.x,
        y: p.y,
        size: 18,
        title: t("テキスト"),
      };
      addObject(o);
      select(o.id);
      setTool("select");
      return;
    }
    // select ツール
    setMenu(null);
    const rawHit = hitTest(rawPoint(e));
    // 固定したものは掴まない（その上からの範囲選択はできる。クリックだけなら選んで設定を出す）
    const hit = rawHit && !lockedIds.has(rawHit) ? rawHit : null;
    if (hit) {
      let ids: string[];
      if (e.shiftKey) {
        // Shift＋クリック：選択に足す（もう選ばれていれば外す）。足したものはそのまま一緒にドラッグできる
        if (selectedIds.includes(hit)) {
          setSelectedIds(selectedIds.filter((x) => x !== hit));
          return;
        }
        ids = [...selectedIds, hit];
        setSelectedIds(ids);
      } else {
        // すでに複数選択に含まれていればまとめて移動、違えば単独選択
        ids =
          selectedIds.includes(hit) && selectedIds.length > 1
            ? selectedIds
            : [hit];
        if (ids.length === 1) setSelectedIds([hit]);
      }
      setShowInfo(false); // 編集中は情報カードを自動で出さない（プレビューでタップすると表示）
      const origins: Record<string, MapObject> = {};
      for (const id of ids) {
        if (lockedIds.has(id)) continue;
        const obj = objects.find((x) => x.id === id);
        if (obj) origins[id] = structuredClone(obj);
      }
      // スマートガイド用：動かす項目まとめての外接矩形と、そろえる相手（同じ階のほかの四角・ピン・文字）
      const box = unionBox(Object.values(origins).map(boxOf));
      const others = objects
        .filter(
          (o) => !origins[o.id] && (o.kind === "place" || o.kind === "text"),
        )
        .map(boxOf);
      dragRef.current = {
        kind: "move",
        ids: Object.keys(origins),
        pressed: hit,
        additive: e.shiftKey,
        start: p,
        rawStart: rawPoint(e),
        origins,
        box,
        others,
        moved: false,
      };
      setEditing(true);
      worldRef.current?.setPointerCapture(e.pointerId);
      return;
    }
    // 空白ドラッグ＝範囲選択（マーキー）。Shift を押していれば今の選択に足す
    const base = e.shiftKey ? selectedIds : [];
    if (!e.shiftKey) setSelectedIds([]);
    setShowInfo(false);
    dragRef.current = { kind: "marquee", start: p, raw: rawPoint(e), base };
    setMarquee({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    worldRef.current?.setPointerCapture(e.pointerId);
  };

  // 右クリック＝コンテキストメニュー（対象が未選択ならそれを単独選択）
  const onWorldContextMenu = (e: React.PointerEvent | React.MouseEvent) => {
    e.preventDefault();
    if (preview || tool !== "select") return;
    // 左クリックと同じく、範囲は内側を押しても選ぶ（上に重なる部屋などが先）
    const hit = hitTest(rawPoint(e), true);
    if (!hit) {
      setMenu(null);
      return;
    }
    if (!selectedIds.includes(hit)) setSelectedIds([hit]);
    setMenu({ x: e.clientX, y: e.clientY });
  };

  const onVertexDown = (e: React.PointerEvent, id: string, index: number) => {
    e.stopPropagation();
    select(id);
    const o = doc.objects.find((x) => x.id === id);
    const origin =
      o && (o.kind === "area" || o.kind === "route")
        ? o.points.map((pt) => ({ ...pt }))
        : [];
    dragRef.current = { kind: "vertex", id, index, origin };
    setEditing(true);
    worldRef.current?.setPointerCapture(e.pointerId);
  };
  const onResizeDown = (e: React.PointerEvent, id: string, corner: Corner) => {
    e.stopPropagation();
    const o = doc.objects.find((x) => x.id === id);
    if (o?.kind !== "place") return;
    select(id);
    // 大きさ・端をそろえる相手（同じ階のほかの四角・ピン・階移動マーク・文字）
    const others = objects
      .filter((x) => x.id !== id && (x.kind === "place" || x.kind === "text"))
      .map(boxOf);
    dragRef.current = {
      kind: "resize",
      id,
      corner,
      origin: structuredClone(o),
      others,
    };
    setEditing(true);
    worldRef.current?.setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (rulersOn)
      showCursor(
        e,
        d?.kind === "draw"
          ? {
              w: Math.abs(d.cur.x - d.start.x),
              h: Math.abs(d.cur.y - d.start.y),
            }
          : undefined,
      );
    if (!d) return;
    if (d.kind === "pan") {
      const sc = scrollerRef.current;
      if (!sc) return;
      sc.scrollLeft = d.sl - (e.clientX - d.cx);
      sc.scrollTop = d.st - (e.clientY - d.cy);
      if (Math.abs(e.clientX - d.cx) + Math.abs(e.clientY - d.cy) > 3)
        d.moved = true;
      return;
    }
    const p = worldPoint(e);
    if (d.kind === "draw") {
      d.cur = p;
      setDrawBox({
        x: Math.min(d.start.x, p.x),
        y: Math.min(d.start.y, p.y),
        w: Math.abs(p.x - d.start.x),
        h: Math.abs(p.y - d.start.y),
      });
      return;
    }
    if (d.kind === "vertex") {
      setDoc((doc0) => ({
        ...doc0,
        objects: doc0.objects.map((o) => {
          if (o.id !== d.id || (o.kind !== "route" && o.kind !== "area"))
            return o;
          if (o.kind !== "area" || d.origin.length < 3)
            return {
              ...o,
              points: o.points.map((pt, i) => (i === d.index ? p : pt)),
            } as MapObject;
          // エリアの角：その角につながる辺ごと動かす（縦の辺は左右へ、横の辺は上下へ）。四角なら四角のまま大きさが変わる
          const src = d.origin;
          const n = src.length;
          const me = src[d.index];
          const points = src.map((pt) => ({ ...pt }));
          points[d.index] = p;
          for (const nb of [(d.index - 1 + n) % n, (d.index + 1) % n]) {
            if (Math.abs(src[nb].x - me.x) < 0.5)
              points[nb] = { ...points[nb], x: p.x }; // 縦の辺
            else if (Math.abs(src[nb].y - me.y) < 0.5)
              points[nb] = { ...points[nb], y: p.y }; // 横の辺
          }
          return { ...o, points } as MapObject;
        }),
      }));
      return;
    }
    if (d.kind === "resize") {
      const o = d.origin;
      // ピン型の階移動マークは「マークの大きさ」を、四角/丸は本体の大きさを変える（どちらも縦長・横長OK）
      const isMark = o.shape === "pin";
      const box = isMark ? markBoxOf(o) : { w: o.w, h: o.h };
      const min = isMark ? MARKER_SIZE_MIN : GRID_SNAP;
      const fixed = {
        x:
          d.corner === "nw" || d.corner === "sw"
            ? o.x + box.w / 2
            : o.x - box.w / 2,
        y:
          d.corner === "nw" || d.corner === "ne"
            ? o.y + box.h / 2
            : o.y - box.h / 2,
      };
      // ほかの項目の端・中央や、同じ幅／高さに吸着（Option/Alt を押している間は吸着も刻みもなく、好きな大きさにする）
      const res = snapResize(
        fixed,
        rawPoint(e),
        e.altKey ? [] : d.others,
        10 / zoom,
        e.altKey ? (v) => v : isMark ? (v) => Math.round(v / 4) * 4 : snap,
      );
      setGuides(
        res.lines.length || res.gaps.length
          ? { lines: res.lines, gaps: res.gaps }
          : null,
      );
      const q = { x: res.x, y: res.y };
      const w = Math.min(
        isMark ? MARKER_SIZE_MAX : Infinity,
        Math.max(min, Math.abs(q.x - fixed.x)),
      );
      const h = Math.min(
        isMark ? MARKER_SIZE_MAX : Infinity,
        Math.max(min, Math.abs(q.y - fixed.y)),
      );
      const cx = fixed.x + (q.x >= fixed.x ? w / 2 : -w / 2);
      const cy = fixed.y + (q.y >= fixed.y ? h / 2 : -h / 2);
      const patch = isMark
        ? { x: cx, y: cy, markW: w, markH: h }
        : { x: cx, y: cy, w, h };
      setDoc((doc0) => ({
        ...doc0,
        objects: syncLinkedPositions(
          doc0.objects.map((x) =>
            x.id === d.id ? ({ ...x, ...patch } as MapObject) : x,
          ),
          new Set([d.id]),
        ),
      }));
      return;
    }
    if (d.kind === "marquee") {
      setMarquee({ x0: d.start.x, y0: d.start.y, x1: p.x, y1: p.y });
      return;
    }
    if (d.kind === "move") {
      const raw = rawPoint(e);
      if (
        !d.moved &&
        Math.hypot(raw.x - d.rawStart.x, raw.y - d.rawStart.y) < 3
      )
        return;
      d.moved = true;
      // ほかの項目の端・中央や、等しいすき間に吸着（Option/Alt を押している間は吸着も刻みもなく、好きな位置へ動かす）
      const snapped = smartSnap(
        d.box,
        e.altKey ? [] : d.others,
        raw.x - d.rawStart.x,
        raw.y - d.rawStart.y,
        10 / zoom,
        e.altKey ? 0 : GRID_SNAP,
      );
      const { dx, dy } = snapped;
      setGuides(
        snapped.lines.length || snapped.gaps.length
          ? { lines: snapped.lines, gaps: snapped.gaps }
          : null,
      );
      const origins = d.origins;
      setDoc((doc0) => ({
        ...doc0,
        objects: syncLinkedPositions(
          doc0.objects.map((o) => {
            const base = origins[o.id];
            if (!base) return o;
            if (base.kind === "place" || base.kind === "text")
              return { ...o, x: base.x + dx, y: base.y + dy } as MapObject;
            return {
              ...o,
              points: base.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })),
            } as MapObject;
          }),
          new Set(d.ids),
        ),
      }));
    }
  };

  // マーキー矩形に“触れた”項目を選ぶ（囲まなくても重なれば選択）
  const marqueeHits = (box: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }): string[] => {
    const mx0 = Math.min(box.x0, box.x1);
    const mx1 = Math.max(box.x0, box.x1);
    const my0 = Math.min(box.y0, box.y1);
    const my1 = Math.max(box.y0, box.y1);
    const overlaps = (bx0: number, by0: number, bx1: number, by1: number) =>
      !(bx1 < mx0 || bx0 > mx1 || by1 < my0 || by0 > my1);
    const ids: string[] = [];
    for (const o of objects) {
      if (o.locked) continue; // 固定したものは範囲選択に入れない
      if (o.kind === "place") {
        if (o.shape === "pin" && isConnector(o)) {
          const { w, h } = markBoxOf(o);
          if (overlaps(o.x - w / 2, o.y - h / 2, o.x + w / 2, o.y + h / 2))
            ids.push(o.id);
        } else if (o.shape === "pin") {
          if (overlaps(o.x - 10, o.y - 34, o.x + 10, o.y + 10)) ids.push(o.id);
        } else if (
          overlaps(o.x - o.w / 2, o.y - o.h / 2, o.x + o.w / 2, o.y + o.h / 2)
        )
          ids.push(o.id);
      } else if (o.kind === "text") {
        if (overlaps(o.x - 50, o.y - o.size, o.x + 50, o.y + o.size))
          ids.push(o.id);
      } else {
        // ゾーンは背景なので「枠ごと囲んだ時だけ」選ぶ（中で囲んだだけで大きなゾーンが選ばれないように）
        const b = bboxOf(o.points);
        if (b.x >= mx0 && b.x + b.w <= mx1 && b.y >= my0 && b.y + b.h <= my1)
          ids.push(o.id);
      }
    }
    return ids;
  };

  const onUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    setGuides(null);
    // プレビューのタップ：説明がある項目だけ情報カードを出す（無ければ閉じる）
    if (preview && d?.kind === "pan" && !d.moved) {
      const o = d.tap ? objects.find((x) => x.id === d.tap) : undefined;
      if (o && hasInfo(o)) {
        setSelectedIds([o.id]);
        setShowInfo(true);
      } else {
        setSelectedIds([]);
        setShowInfo(false);
      }
    }
    if (d?.kind === "draw" && d.shape === "area") {
      // 範囲選択と同じくドラッグした矩形をエリアにする（クリックだけなら作らない）
      const box = drawBox;
      if (box && box.w >= GRID_SNAP && box.h >= GRID_SNAP) {
        const { x, y, w, h } = box;
        const o: AreaObject = {
          id: genId("a"),
          kind: "area",
          floor: doc.activeFloorId,
          // 範囲は、部屋・目印と見分けられる範囲だけの色で描き始める（範囲の道具のときの左の「色」）
          color: isAreaColor(areaColor) ? areaColor : DEFAULT_AREA_COLOR,
          points: [
            { x, y },
            { x: x + w, y },
            { x: x + w, y: y + h },
            { x, y: y + h },
          ],
          title: t("エリア"),
        };
        addObject(o);
        setSelectedIds([o.id]);
        setShowInfo(false);
      }
      setDrawBox(null);
      setTool("select");
    } else if (d?.kind === "draw" && d.shape !== "area") {
      const box = drawBox;
      // ドラッグが小さい（＝クリック）ときは既定サイズ
      // Alt を押して描いたときは、刻みにそろえない
      const round = e.altKey ? (v: number) => v : snap;
      const w = box && box.w >= GRID_SNAP ? box.w : 200;
      const h = box && box.h >= GRID_SNAP ? box.h : 120;
      const cx = box && box.w >= GRID_SNAP ? box.x + box.w / 2 : d.start.x;
      const cy = box && box.h >= GRID_SNAP ? box.y + box.h / 2 : d.start.y;
      const o: PlaceObject = {
        id: genId("s"),
        kind: "place",
        floor: doc.activeFloorId,
        color,
        x: round(cx),
        y: round(cy),
        shape: d.shape,
        w: round(w),
        h: round(h),
        title: "",
        pin: true,
      }; // 描いた部屋・区画には真ん中に目印を付ける（道案内の出発・目的地に選べるように。右の設定で外せる）
      addObject(o);
      setSelectedIds([o.id]);
      setShowInfo(false);
      setDrawBox(null);
      setTool("select");
    }
    if (d?.kind === "marquee" && marquee) {
      const end = rawPoint(e);
      if (Math.hypot(end.x - d.raw.x, end.y - d.raw.y) < 4 / zoom) {
        // ドラッグせずにクリックしただけ → エリアの内側ならそのエリアを選ぶ（Shift なら足す／外す）
        const hit = hitTest(d.raw, true);
        setSelectedIds(
          hit
            ? d.base.includes(hit)
              ? d.base.filter((x) => x !== hit)
              : [...d.base, hit]
            : d.base,
        );
      } else setSelectedIds([...new Set([...d.base, ...marqueeHits(marquee)])]);
      setMarquee(null);
    }
    // 複数選択中の1つを、動かさずにクリックしただけ → その1つだけを選び直す
    if (d?.kind === "move" && !d.moved && !d.additive && d.ids.length > 1)
      setSelectedIds([d.pressed]);
    if (dragRef.current) worldRef.current?.releasePointerCapture(e.pointerId);
    dragRef.current = null;
    setEditing(false);
    if (d && (d.kind === "move" || d.kind === "resize" || d.kind === "vertex"))
      commitHistory(doc, true);
  };
  // --- 定規（座標）---
  // マウスを動かすたびに画面全体を描き直すと重いので、目印と数字は直接書き換える
  const rulersOn = showRulers && !preview;
  const rulerXRef = React.useRef<HTMLDivElement>(null);
  const rulerYRef = React.useRef<HTMLDivElement>(null);
  const coordRef = React.useRef<HTMLSpanElement>(null);
  const showCursor = (
    e: { clientX: number; clientY: number } | null,
    size?: { w: number; h: number },
  ) => {
    const sc = scrollerRef.current;
    const xm = rulerXRef.current;
    const ym = rulerYRef.current;
    const label = coordRef.current;
    if (!sc || !xm || !ym || !label || !worldRef.current) return;
    if (!e) {
      xm.style.opacity = "0";
      ym.style.opacity = "0";
      label.textContent = "";
      return;
    }
    const r = sc.getBoundingClientRect();
    const p = rawPoint(e);
    xm.style.opacity = "1";
    ym.style.opacity = "1";
    xm.style.transform = `translateX(${e.clientX - r.left}px)`;
    ym.style.transform = `translateY(${e.clientY - r.top}px)`;
    label.textContent = size
      ? `W ${Math.round(size.w)}  H ${Math.round(size.h)}`
      : `X ${Math.round(p.x)}  Y ${Math.round(p.y)}`;
  };
  const worldCursor =
    preview || spaceDown || metaDown
      ? "cursor-grab active:cursor-grabbing"
      : tool === "select"
        ? "cursor-default"
        : "cursor-crosshair";
  // リサイズできる矩形：四角/丸はその大きさ、ピン型の階移動マークはマークの大きさ
  const resizable =
    !preview &&
    selected &&
    !selected.locked &&
    selected.kind === "place" &&
    (selected.shape !== "pin" || isConnector(selected))
      ? {
          id: selected.id,
          x: selected.x,
          y: selected.y,
          ...(selected.shape === "pin"
            ? markBoxOf(selected)
            : { w: selected.w, h: selected.h }),
        }
      : null;
  // カーソルの下にある物（作り方の見本で、作り方を出すのに使う）。中まで塗った範囲も当たりにする
  const objectAt = (e: { clientX: number; clientY: number }) =>
    hitTest(rawPoint(e), true);
  return {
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
  };
}
