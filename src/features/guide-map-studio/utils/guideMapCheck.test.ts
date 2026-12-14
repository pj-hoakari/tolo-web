import { describe, expect, it } from "vitest";
import {
  checkGuideMapDoc,
  checkIssueKey,
  graphLinkStatus,
  shapesOverlap,
} from "./guideMapCheck";
import { isConnector } from "./guideMapDoc";
import { sampleGuideMapDoc } from "./guideMapIO";

const kinds = (issues: ReturnType<typeof checkGuideMapDoc>) =>
  issues.map((is) => is.kind);

describe("誘導グラフとの結び付けのチェック", () => {
  it("見本は、部屋がグラフに無くても結び付けの注意を出さない", async () => {
    const doc = await sampleGuideMapDoc();
    expect(doc.objects.some((o) => o.kind === "place" && !o.graphPointId)).toBe(
      true,
    );
    expect(kinds(checkGuideMapDoc(doc, "（無題）"))).not.toContain(
      "connector-no-point",
    );
  });

  it("グラフに結び付いていない階段・エレベーターを知らせる", async () => {
    const doc = await sampleGuideMapDoc();
    const target = doc.objects.find(isConnector);
    if (!target) throw new Error("見本に階段・エレベーターがありません");
    const issues = checkGuideMapDoc(
      {
        ...doc,
        objects: doc.objects.map((o) =>
          o.id === target.id ? { ...o, graphPointId: undefined } : o,
        ),
      },
      "（無題）",
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        kind: "connector-no-point",
        level: "warn",
        objectId: target.id,
      }),
    );
  });

  it("グラフを読み込んでいなければ、結び付けの注意は出さない", async () => {
    const doc = await sampleGuideMapDoc();
    const issues = checkGuideMapDoc(
      {
        ...doc,
        graph: undefined,
        objects: doc.objects.map((o) => ({ ...o, graphPointId: undefined })),
      },
      "（無題）",
    );
    expect(kinds(issues)).not.toContain("connector-no-point");
  });
});

describe("重なりのチェック", () => {
  const rect = (cx: number, cy: number, w: number, h: number) => ({
    round: false,
    cx,
    cy,
    rx: w / 2,
    ry: h / 2,
  });
  const circle = (cx: number, cy: number, d: number) => ({
    round: true,
    cx,
    cy,
    rx: d / 2,
    ry: d / 2,
  });

  it("四角どうし：重なっていれば知らせ、となり合わせ（縁がふれるだけ）は知らせない", () => {
    expect(shapesOverlap(rect(0, 0, 100, 100), rect(80, 0, 100, 100))).toBe(
      true,
    );
    expect(shapesOverlap(rect(0, 0, 100, 100), rect(100, 0, 100, 100))).toBe(
      false,
    );
  });

  it("丸は、外側の四角の角だけが重なっているときは知らせない", () => {
    // 丸の右下の角あたりに四角を置く（外側の四角どうしは重なるが、丸には届かない）
    expect(shapesOverlap(circle(0, 0, 100), rect(48, 48, 20, 20))).toBe(false);
    expect(shapesOverlap(circle(0, 0, 100), rect(40, 0, 40, 40))).toBe(true);
    expect(shapesOverlap(circle(0, 0, 100), circle(70, 70, 100))).toBe(false);
    expect(shapesOverlap(circle(0, 0, 100), circle(60, 0, 100))).toBe(true);
  });

  it("階段・エレベーター（ピン）と部屋が重なっていれば「確認してください」で知らせる", async () => {
    const doc = await sampleGuideMapDoc();
    const room = doc.objects.find(
      (o) => o.kind === "place" && o.shape === "rect" && !isConnector(o),
    );
    const stairs = doc.objects.find(
      (o) => isConnector(o) && o.shape === "pin" && o.floor === room?.floor,
    );
    if (room?.kind !== "place" || stairs?.kind !== "place")
      throw new Error("見本に部屋と階段がありません");
    const issues = checkGuideMapDoc(
      {
        ...doc,
        objects: doc.objects.map((o) =>
          o.id === stairs.id ? { ...o, x: room.x, y: room.y } : o,
        ),
      },
      "（無題）",
    );
    expect(issues).toContainEqual(
      expect.objectContaining({
        kind: "overlap",
        level: "warn",
      }),
    );
    expect(
      issues.some(
        (is) =>
          is.kind === "overlap" &&
          [is.objectId, is.otherId].includes(stairs.id) &&
          [is.objectId, is.otherId].includes(room.id),
      ),
    ).toBe(true);
  });

  it("項目の鍵は、名前が変わっても同じ", () => {
    const base = {
      kind: "overlap" as const,
      level: "warn" as const,
      floorId: "f1",
      objectId: "a",
      otherId: "b",
    };
    expect(checkIssueKey({ ...base, vars: { a: "受付" } })).toBe(
      checkIssueKey({ ...base, vars: { a: "総合受付" } }),
    );
  });
});

describe("案内から外した場所", () => {
  it("名前の無い目印でも、案内から外していれば知らせない（お客さんの目的地に出さないので）", async () => {
    const sample = await sampleGuideMapDoc();
    const pin = {
      id: "pin-x",
      kind: "place" as const,
      floor: sample.floors[0].id,
      color: "slate",
      x: 300,
      y: 300,
      shape: "pin" as const,
      w: 120,
      h: 48,
      title: "",
    };
    const unnamed = (closed: boolean) =>
      checkGuideMapDoc(
        { ...sample, objects: [...sample.objects, { ...pin, closed }] },
        "（無題）",
      )
        .filter((is) => is.kind === "unnamed")
        .map((is) => is.objectId);
    expect(unnamed(false)).toContain("pin-x");
    expect(unnamed(true)).not.toContain("pin-x");
  });
});

describe("結び付け先がグラフに無い物", () => {
  it("部屋・目印は知らせず、階段・エレベーターなどだけ知らせる", async () => {
    const sample = await sampleGuideMapDoc();
    const room = sample.objects.find(
      (o) => o.kind === "place" && !isConnector(o),
    );
    const connector = sample.objects.find((o) => isConnector(o));
    if (!room || !connector)
      throw new Error("見本に部屋と階段・エレベーターがありません");
    const doc = {
      ...sample,
      objects: sample.objects.map((o) =>
        o.id === room.id || o.id === connector.id
          ? { ...o, graphPointId: "n_gone" }
          : o,
      ),
    };
    const badPoints = checkGuideMapDoc(doc, "（無題）")
      .filter((is) => is.kind === "bad-point")
      .map((is) => is.objectId);
    expect(badPoints).toContain(connector.id);
    expect(badPoints).not.toContain(room.id);
  });
});

describe("混雑とのつなぎの状況", () => {
  it("グラフのポイント（外の点を除く）・ルートのうち、地図と結び付いている数を数える", async () => {
    const doc = await sampleGuideMapDoc();
    if (!doc.graph) throw new Error("見本にグラフがありません");
    const status = graphLinkStatus(doc);
    const points = doc.graph.points.filter((p) => p.nodeType !== "EXTERNAL");
    expect(status?.points.total).toBe(points.length);
    expect(status?.routes.total).toBe(doc.graph.routes.length);
    // 結び付きを全部外すと、どれも 0
    const none = graphLinkStatus({
      ...doc,
      objects: doc.objects.map((o) => ({
        ...o,
        graphPointId: undefined,
        graphRouteId: undefined,
      })),
    });
    expect(none?.points.linked).toBe(0);
    expect(none?.routes.linked).toBe(0);
    // 1 つ結び付けると 1
    const one = graphLinkStatus({
      ...doc,
      objects: [{ ...doc.objects[0], graphPointId: points[0].id }],
    });
    expect(one?.points.linked).toBe(1);
  });

  it("グラフが無ければ出さない（null）", async () => {
    const doc = await sampleGuideMapDoc();
    expect(graphLinkStatus({ ...doc, graph: undefined })).toBeNull();
  });
});
