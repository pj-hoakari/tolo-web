import { expect, it } from "vitest";
import { PLACEHOLDER_GRAPH } from "@/features/graph";
import { withObservationPointPlacements } from "../graph/utils/observationPoints";
import { qrElementOptions, withGroupedLabels } from "./qrLocationElements";

const options = qrElementOptions(
  withGroupedLabels(
    withObservationPointPlacements(
      PLACEHOLDER_GRAPH,
      new Map([["cam-1", { kind: "edge", id: "ph_e2" }]]),
    ),
    "ja",
    "外部",
    (element, group) => `${element}（${group}）`,
  ),
);

it("ポイント、ルートの順に、グループ名を添えて並べる", () => {
  expect(options[0]).toMatchObject({
    element: { kind: "node", id: "ph_stairs2f" },
    label: "2F 階段（2F）",
  });
  expect(options.map((o) => o.element.kind)).toEqual(
    options.map((o) => o.element.kind).toSorted((a, b) => (a < b ? 1 : -1)),
  );
  expect(options.find((o) => o.element.id === "ph_e8")?.label).toBe(
    "1F 階段（1F） ⇌ 2F 階段（2F）",
  );
});

it("グループ、外部ポイント、外部ポイントとつながるルートを除く", () => {
  const ids = options.map((o) => o.element.id);
  for (const id of ["ph_floor1", "external", "ph_e_external_in"]) {
    expect(ids).not.toContain(id);
  }
});

it("観測点がある要素だけに印を付ける", () => {
  expect(options.filter((o) => o.observed).map((o) => o.element.id)).toEqual([
    "ph_e2",
  ]);
});
