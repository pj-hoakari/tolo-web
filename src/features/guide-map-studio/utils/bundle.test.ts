import { describe, expect, it } from "vitest";
import type { ConnectorObject, GuideMapDoc } from "../type";
import { bundleLinksOf, isConnector } from "./guideMapDoc";
import {
  sampleGuideMapDoc,
  toGuideMapLayout,
  toRouteLayout,
} from "./guideMapIO";

// グループ（並んだエレベーターなどをまとめて設定する）は、スタジオの中だけで使う
describe("グループ（bundle）", () => {
  const grouped = async (): Promise<{
    doc: GuideMapDoc;
    links: string[];
  }> => {
    const sample = await sampleGuideMapDoc();
    // 見本の 1F に並んだエレベーター 3 つ（それぞれ別の組）をグループにする
    const floor = sample.floors[0].id;
    const elevators = sample.objects.filter(
      (o): o is ConnectorObject =>
        isConnector(o) && o.floor === floor && o.connector === "elevator",
    );
    const links = elevators.map((o) => o.link);
    expect(new Set(links).size).toBe(3);
    return {
      links,
      doc: {
        ...sample,
        objects: sample.objects.map((o) =>
          isConnector(o) && links.includes(o.link)
            ? { ...o, bundle: "b-1" }
            : o,
        ),
      },
    };
  };

  it("同じグループの組をまとめて返す（グループでなければ自分の組だけ）", async () => {
    const { doc, links } = await grouped();
    const first = doc.objects.find(
      (o): o is ConnectorObject => isConnector(o) && o.link === links[0],
    );
    if (!first) throw new Error("見本にエレベーターがありません");
    expect(bundleLinksOf(doc.objects, first).sort()).toEqual([...links].sort());
    expect(bundleLinksOf(doc.objects, { ...first, bundle: undefined })).toEqual(
      [first.link],
    );
    // 1 つの組しか入っていないグループは、グループとして扱わない
    const alone = doc.objects.map((o) =>
      isConnector(o) && o.link !== links[0] ? { ...o, bundle: undefined } : o,
    );
    expect(bundleLinksOf(alone, first)).toEqual([first.link]);
  });

  it("書き出し・保存（お客さんの画面）と道案内の地図には入れない", async () => {
    const { doc } = await grouped();
    const layout = JSON.stringify(toGuideMapLayout(doc));
    expect(layout).not.toContain("bundle");
    expect(JSON.stringify(toRouteLayout(doc))).not.toContain("bundle");
  });
});
