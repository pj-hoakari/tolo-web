import { describe, expect, it } from "vitest";
import type { GuideMapDoc, MapObject } from "../type";
import { sampleGuideMapDoc } from "../utils/guideMapIO";
import { changeKey } from "./useHistory";

const edit = (doc: GuideMapDoc, id: string, patch: Partial<MapObject>) => ({
  ...doc,
  objects: doc.objects.map((o) =>
    o.id === id ? ({ ...o, ...patch } as MapObject) : o,
  ),
});

describe("元に戻すの、続けての変更のまとめ方", () => {
  it("同じ物の同じ項目を続けて変えたときは、同じ印になる（まとめて1回で戻る）", async () => {
    const doc = await sampleGuideMapDoc();
    const id = doc.objects[0].id;
    const a = edit(doc, id, { labelScale: 1.05 });
    const b = edit(a, id, { labelScale: 1.1 });
    expect(changeKey(doc, a)).not.toBeNull();
    expect(changeKey(doc, a)).toBe(changeKey(a, b));
  });

  it("名前を変えたあとの名前の大きさは、別の印になる（別の1回として戻る）", async () => {
    const doc = await sampleGuideMapDoc();
    const id = doc.objects[0].id;
    const named = edit(doc, id, { title: "会議室" });
    const scaled = edit(named, id, { labelScale: 1.1 });
    expect(changeKey(doc, named)).not.toBe(changeKey(named, scaled));
  });

  it("物を足した・消したときは、ほかとまとめない", async () => {
    const doc = await sampleGuideMapDoc();
    const removed = { ...doc, objects: doc.objects.slice(1) };
    expect(changeKey(doc, removed)).toBeNull();
  });
});
