import { describe, expect, it } from "vitest";
import {
  areaPalette,
  placePalette,
  PLACE_KINDS as TOLO_KINDS,
} from "@/features/guest/info/guideMapStyle";
import type { GuideMapDoc, MapObject } from "../type";
import {
  BASE_COLORS,
  buildingsOf,
  DEFAULT_COLOR,
  mapPaletteOf,
  markOf,
  normalizeDoc,
  PALETTE,
  PALETTE_GROUPS,
  PALETTE_KEYS,
  PLACE_KINDS,
  shownColorOf,
} from "./guideMapDoc";
import { sampleGuideMapDoc } from "./guideMapIO";

const place = (title: string, color: string): MapObject => ({
  id: "p",
  kind: "place",
  floor: "f",
  color,
  x: 0,
  y: 0,
  shape: "rect",
  w: 100,
  h: 100,
  title,
});

describe("色と種類（マーク）", () => {
  it("場所の種類は tolo-web と同じ", () => {
    expect([...PLACE_KINDS]).toEqual([...TOLO_KINDS]);
  });
  it("色えらびには基本の色が先頭に並び、どのキーにも色がある", () => {
    expect(PALETTE_KEYS.slice(0, BASE_COLORS.length)).toEqual([...BASE_COLORS]);
    expect(PALETTE_GROUPS.flatMap((g) => g.keys).sort()).toEqual(
      [...PALETTE_KEYS].sort(),
    );
    for (const k of PALETTE_KEYS) expect(PALETTE[k]).toBeDefined();
    expect(BASE_COLORS).toContain(DEFAULT_COLOR);
  });
  it("標準の色（slate・indigo）の場所は、名前から種類を推し量る（tolo-web と同じ）", () => {
    expect(shownColorOf(place("男子トイレ", "slate"))).toBe("toilet-men");
    expect(markOf(place("男子トイレ", "slate"))).toBe("toilet-men");
    expect(shownColorOf(place("401", "indigo"))).toBe("room");
  });
  it("基本の色を選んだ場所はその色のまま、マークは名前から決まる", () => {
    expect(shownColorOf(place("男子トイレ", "navy"))).toBe("navy");
    expect(markOf(place("男子トイレ", "navy"))).toBe("toilet-men");
    expect(shownColorOf(place("男子トイレ", "room"))).toBe("room");
    expect(markOf(place("男子トイレ", "room"))).toBe("room");
  });
  it("見本の地図は、範囲も含めてどの物も色えらびのどれかで選ばれて見える（建物の外枠は色でなく用途で決める）", async () => {
    const doc = await sampleGuideMapDoc();
    for (const o of doc.objects) {
      if (o.kind === "area" && o.color === "building") continue;
      expect(PALETTE_KEYS).toContain(shownColorOf(o));
    }
  });

  it("見本の地図は、どの階の外枠も用途「建物の外枠」になっている（区域として描かれない）", async () => {
    const doc = await sampleGuideMapDoc();
    for (const floor of doc.floors) {
      const onFloor = doc.objects.filter((o) => o.floor === floor.id);
      expect(buildingsOf(onFloor)).toHaveLength(1);
    }
  });
});

describe("読み込んだ地図をいまの形に直す", () => {
  const doc = (objects: object[]) =>
    ({
      version: 1,
      floors: [{ id: "f", name: "1F" }],
      activeFloorId: "f",
      objects,
      north: 0,
      scale: 0,
    }) as unknown as GuideMapDoc;
  it("古いマークの大きさ（markerSize）を markW / markH にし、写真（photo）は外す", () => {
    const d = normalizeDoc(
      doc([{ ...place("EV", "room"), markerSize: 40, photo: "data:x" }]),
    );
    expect(d.objects[0]).toMatchObject({ markW: 40, markH: 40 });
    expect(d.objects[0]).not.toHaveProperty("markerSize");
    expect(d.objects[0]).not.toHaveProperty("photo");
  });
  it("markW / markH があればそちらを使い、直す所が無ければそのまま返す", () => {
    expect(
      normalizeDoc(doc([{ ...place("EV", "room"), markerSize: 40, markW: 60 }]))
        .objects[0],
    ).toMatchObject({ markW: 60, markH: 40 });
    const same = doc([place("401", "room")]);
    expect(normalizeDoc(same)).toBe(same);
  });
  it("範囲の名前と名前の大きさは外す（範囲には名前を付けない）", () => {
    const d = normalizeDoc(
      doc([
        {
          id: "a",
          kind: "area",
          floor: "f",
          color: "building",
          title: "本館",
          labelScale: 1.5,
          points: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 10 },
          ],
        },
      ]),
    );
    expect(d.objects[0]).not.toHaveProperty("title");
    expect(d.objects[0]).not.toHaveProperty("labelScale");
  });
  it("範囲の通行止めは外し、前の範囲の色（はっきりした緑など）は今の色にする。場所の「案内から外す」は残す", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    const d = normalizeDoc(
      doc([
        {
          id: "a",
          kind: "area",
          floor: "f",
          color: "area-green",
          closed: true,
          points: square,
        },
        {
          id: "b",
          kind: "area",
          floor: "f",
          color: "area-pink",
          points: square,
        },
        { ...place("401", "room"), closed: true },
      ]),
    );
    expect(d.objects[0]).toMatchObject({ color: "area-sage" });
    expect(d.objects[0]).not.toHaveProperty("closed");
    expect(d.objects[1]).toMatchObject({ color: "area-brick" });
    expect(d.objects[2]).toMatchObject({ closed: true });
  });
  it("見本の地図には、古いマークの大きさが残っていない", async () => {
    const doc = await sampleGuideMapDoc();
    expect(doc.objects.some((o) => "markerSize" in o)).toBe(false);
  });
});

describe("地図の色はゲストページと 1 か所にそろえる", () => {
  it("スタジオの色の表は名前だけを持ち、色の値（16 進）は持たない", () => {
    for (const k of PALETTE_KEYS)
      expect(JSON.stringify(PALETTE[k])).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
  it("部屋・種類の色は、ゲストページの placePalette と同じ", () => {
    expect(mapPaletteOf("room")).toEqual(placePalette("room", "room"));
    expect(mapPaletteOf("toilet-men")).toEqual(
      placePalette("toilet-men", "toilet-men"),
    );
    expect(mapPaletteOf("food").fill).toBe("var(--guest-map-amber-fill)");
  });
  it("範囲の色と建物の外枠は、ゲストページの areaPalette と同じ", () => {
    expect(mapPaletteOf("area-sage")).toEqual(areaPalette("area-sage"));
    expect(mapPaletteOf("building")).toEqual(areaPalette("building"));
  });
});
