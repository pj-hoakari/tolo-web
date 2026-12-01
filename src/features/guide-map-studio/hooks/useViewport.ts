"use client";

import * as React from "react";
import type { GuideMapDoc } from "../type";
import { clampZoom, WHEEL_DELTA_MAX, WHEEL_ZOOM_SPEED } from "../utils/editing";
import { centroidOf } from "../utils/guideMapDoc";
import { floorBounds } from "../utils/guideMapSvg";
import { PAN_PAD } from "../utils/shared";
import type { StudioState } from "./useStudioState";

// 地図の見え方：中身が見えるように合わせる・物の場所へ移る・拡大縮小・見えている範囲を覚える
export function useViewport(s: StudioState) {
  const {
    doc,
    setDoc,
    setSelectedIds,
    setMenu,
    zoom,
    setZoom,
    setView,
    setShowInfo,
    scrollerRef,
  } = s;
  // --- 表示する範囲 ---
  // 地図の中身（何も無ければ左上）が見えるようにする。keepZoom＝拡大率はそのままで、中身を真ん中に寄せるだけ
  const fitView = (
    d: GuideMapDoc,
    floorId = d.activeFloorId,
    keepZoom = false,
  ) => {
    const f = d.floors.find((x) => x.id === floorId) ?? d.floors[0];
    if (!f) return;
    const empty = !f.image && !d.objects.some((o) => o.floor === f.id);
    const b = floorBounds(d, f, 24);
    window.requestAnimationFrame(() => {
      const sc = scrollerRef.current;
      if (!sc) return;
      const cw = sc.clientWidth;
      const ch = sc.clientHeight;
      const z = keepZoom
        ? zoom
        : empty
          ? 1
          : clampZoom(Math.min(1, cw / b.w, ch / b.h));
      setZoom(z);
      // 拡大率が変わって中の大きさが変わってから動かす
      window.requestAnimationFrame(() => {
        if (empty) {
          sc.scrollTo({ left: PAN_PAD - 24, top: PAN_PAD - 24 });
          return;
        }
        sc.scrollTo({
          left: PAN_PAD + b.x * z - Math.max(0, (cw - b.w * z) / 2),
          top: PAN_PAD + b.y * z - Math.max(0, (ch - b.h * z) / 2),
        });
      });
    });
  };
  React.useEffect(() => {
    const sc = scrollerRef.current;
    if (!sc) return;
    sc.scrollLeft = PAN_PAD;
    sc.scrollTop = PAN_PAD;
  }, [scrollerRef]);
  // --- 名前で探す・その場所を表示する ---
  // 階を切り替えて選び、地図の真ん中に来るようにスクロールする
  const focusObject = (id: string, d0: GuideMapDoc = doc) => {
    const o = d0.objects.find((x) => x.id === id);
    if (!o) return;
    setDoc((d) =>
      d.activeFloorId === o.floor ? d : { ...d, activeFloorId: o.floor },
    );
    setSelectedIds([o.id]);
    setShowInfo(false);
    setMenu(null);
    const c =
      o.kind === "place" || o.kind === "text"
        ? { x: o.x, y: o.y }
        : centroidOf(o.points);
    window.requestAnimationFrame(() => {
      const sc = scrollerRef.current;
      if (!sc) return;
      sc.scrollTo({
        left: PAN_PAD + c.x * zoom - sc.clientWidth / 2,
        top: PAN_PAD + c.y * zoom - sc.clientHeight / 2,
        behavior: "smooth",
      });
    });
  };
  // --- ズーム ---
  const zoomBy = (factor: number) => setZoom((z) => clampZoom(z * factor));
  // 見えている範囲を覚える（スクロール・拡大・大きさが変わったとき）
  // biome-ignore lint/correctness/useExhaustiveDependencies: 拡大率が変わったら、見えている範囲を読み直す（中では zoom を読まない）
  React.useEffect(() => {
    const sc = scrollerRef.current;
    if (!sc) return;
    let raf = 0;
    const read = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() =>
        setView({
          sl: sc.scrollLeft,
          st: sc.scrollTop,
          cw: sc.clientWidth,
          ch: sc.clientHeight,
        }),
      );
    };
    read();
    sc.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(sc);
    return () => {
      cancelAnimationFrame(raf);
      sc.removeEventListener("scroll", read);
      ro.disconnect();
    };
  }, [zoom]);
  React.useEffect(() => {
    const sc = scrollerRef.current;
    if (!sc) return;
    const onWheel = (ev: WheelEvent) => {
      if (!(ev.ctrlKey || ev.metaKey)) return;
      ev.preventDefault();
      // 1イベントあたりの変化量を deltaY に比例させて小さく抑える（トラックパッドで暴れないように）
      const delta = Math.max(
        -WHEEL_DELTA_MAX,
        Math.min(WHEEL_DELTA_MAX, ev.deltaY),
      );
      setZoom((z) => clampZoom(z * Math.exp(-delta * WHEEL_ZOOM_SPEED)));
    };
    sc.addEventListener("wheel", onWheel, { passive: false });
    return () => sc.removeEventListener("wheel", onWheel);
  }, [setZoom, scrollerRef]);
  return {
    fitView,
    focusObject,
    zoomBy,
  };
}
