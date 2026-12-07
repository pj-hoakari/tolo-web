import { describe, expect, it } from "vitest";
import type { ConnectorObject, GuideMapDoc } from "../type";
import { autoLinkGraph } from "./graphAutoLink";
import { bundleLinksOf, bundleMembersOf, isConnector } from "./guideMapDoc";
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

describe("グループのつなぎ（グラフとの結び付け）", () => {
  it("自動の結び付けで、同じ階のグループの物は同じポイントにそろう", async () => {
    const sample = await sampleGuideMapDoc();
    const floor = sample.floors[0].id;
    const elevators = sample.objects.filter(
      (o): o is ConnectorObject =>
        isConnector(o) && o.floor === floor && o.connector === "elevator",
    );
    const corridor = sample.graph?.points.find(
      (p) =>
        p.groupId === sample.floors[0].groupId &&
        p.id !== elevators[0].graphPointId,
    );
    if (!corridor) throw new Error("見本の 1F にほかのポイントがありません");
    // 1 つ目だけ手で別のポイントに結び付け、残りはまだ結び付いていない
    const doc: GuideMapDoc = {
      ...sample,
      objects: sample.objects.map((o) => {
        if (!isConnector(o) || !elevators.some((e) => e.link === o.link))
          return o;
        const bundled = { ...o, bundle: "b-1" };
        if (o.floor !== floor) return bundled;
        return o.id === elevators[0].id
          ? { ...bundled, graphPointId: corridor.id }
          : { ...bundled, graphPointId: undefined };
      }),
    };
    const linked = autoLinkGraph(doc);
    expect(
      linked.objects
        .filter((o) => elevators.some((e) => e.id === o.id))
        .map((o) => o.graphPointId),
    ).toEqual([corridor.id, corridor.id, corridor.id]);
    // グループでなければ、名前（エレベーター）で決まるポイントに結び付く
    const plain = autoLinkGraph({
      ...doc,
      objects: doc.objects.map((o) => ({ ...o, bundle: undefined })),
    });
    expect(
      plain.objects.find((o) => o.id === elevators[1].id)?.graphPointId,
    ).not.toBe(corridor.id);
  });

  it("同じ階のグループの物を返す（グループでなければ自分だけ）", async () => {
    const sample = await sampleGuideMapDoc();
    const floor = sample.floors[0].id;
    const elevators = sample.objects.filter(
      (o): o is ConnectorObject =>
        isConnector(o) && o.floor === floor && o.connector === "elevator",
    );
    const objects = sample.objects.map((o) =>
      isConnector(o) && elevators.some((e) => e.link === o.link)
        ? { ...o, bundle: "b-1" }
        : o,
    );
    const first = objects.find((o) => o.id === elevators[0].id);
    if (!first) throw new Error("見本にエレベーターがありません");
    expect(
      bundleMembersOf(objects, first)
        .map((o) => o.id)
        .sort(),
    ).toEqual(elevators.map((o) => o.id).sort());
    expect(bundleMembersOf(sample.objects, elevators[0])).toEqual([
      elevators[0],
    ]);
  });
});
