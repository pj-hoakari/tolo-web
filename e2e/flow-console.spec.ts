import { expect, type Page, test } from "@playwright/test";
import type { MockRouterOverrides } from "@/mocks/router";

const overrideMock = async (page: Page, overrides: MockRouterOverrides) => {
  await page.evaluate((value) => {
    sessionStorage.setItem("msw:overrides", value);
    window.dispatchEvent(new Event("msw:overrides"));
  }, JSON.stringify(overrides));
};

const main = (page: Page) => page.getByRole("main");
const openRoutes = (page: Page) =>
  main(page)
    .getByRole("button", { name: /すべての通路を表示/ })
    .click();

test.beforeEach(async ({ page }) => {
  await page.goto("/event/test/management/console");
  await expect(
    page.getByRole("heading", { name: "流れの提案と通路の状態" }).first(),
  ).toBeVisible();
});

test("提案を採用すると採用済みになり、ルート図にない危険フラグを下げられる", async ({
  page,
}) => {
  await overrideMock(page, {
    lastOptimizedFlowCycle: {
      verdict: "optimized",
      judgedAt: "2027-01-15T08:00:00.000Z",
      triggerEvidences: [],
      fallbacks: [],
      reproductionError: null,
      proposals: {
        direction: [
          {
            routeId: "ph_e2",
            proposedDirection: "fromTo",
            change: "convertOneWay",
            confidence: 0.8,
          },
        ],
        restriction: [],
        detour: [],
      },
    },
    routeControls: [
      {
        routeId: "ph_e2",
        authoredDirection: "bothWays",
        directionChangeable: true,
        currentDirection: "bothWays",
        capacity: null,
        closure: null,
      },
    ],
    dangerFlags: [
      {
        target: { kind: "route", id: "removed-route" },
        operatedBy: "staff",
        operatedAt: "2027-01-15T07:50:00.000Z",
      },
    ],
  });
  await page.reload();

  await openRoutes(page);
  await expect(
    main(page).getByText(/容量の目安はまだ分かりません/),
  ).toBeVisible();
  await main(page).getByRole("button", { name: "採用する" }).click();
  await expect(main(page).getByText("採用済み")).toBeVisible();
  await expect(
    main(page).getByRole("button", { name: "両通行に戻す" }),
  ).toBeVisible();

  await main(page).getByRole("button", { name: "危険フラグを下げる" }).click();
  await expect(
    main(page).getByRole("heading", { name: "ほかの危険フラグ" }),
  ).toHaveCount(0);
});

test("通路の状態が返らないときはその旨を表示する", async ({ page }) => {
  await expect(
    main(page).getByText(/通路の状態を読めませんでした/),
  ).toBeVisible();
  await expect(main(page).getByText("まだ提案がありません")).toBeVisible();
});

test("通行止めの提案を確かめてから採用すると通路が通行止めになり、再開すると戻る", async ({
  page,
}) => {
  await overrideMock(page, {
    lastOptimizedFlowCycle: {
      verdict: "optimized",
      judgedAt: "2027-01-15T08:00:00.000Z",
      triggerEvidences: [],
      fallbacks: [],
      reproductionError: null,
      proposals: {
        direction: [],
        restriction: [
          {
            routeId: "ph_e2",
            action: "close",
            limitValue: null,
            limitRatio: null,
            reason: "dangerUpstream",
            confidence: 0.6,
          },
          {
            routeId: "ph_e1",
            action: "limit",
            limitValue: 25,
            limitRatio: 0.6,
            reason: "residualStagnation",
            confidence: 0.5,
          },
        ],
        detour: [],
      },
    },
    routeControls: ["ph_e1", "ph_e2"].map((routeId) => ({
      routeId,
      authoredDirection: "bothWays",
      directionChangeable: true,
      currentDirection: "bothWays",
      capacity: null,
      closure: null,
    })),
  });
  await page.reload();

  await expect(main(page).getByText(/流入を今の約 60% に絞る/)).toBeVisible();
  await openRoutes(page);
  await main(page).getByRole("button", { name: "閉鎖を採用" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "通行止めにする" })
    .click();
  await expect(main(page).getByText(/から通行止めにしています/)).toBeVisible();
  await expect(
    main(page).getByRole("button", { name: "閉鎖を採用" }),
  ).toHaveCount(0);

  await main(page).getByRole("button", { name: "再開" }).click();
  await expect(main(page).getByText(/通行止めにしています/)).toHaveCount(0);
  await expect(
    main(page).getByRole("button", { name: "閉鎖を採用" }),
  ).toBeVisible();
});

test("ルート図で混雑と提案を確かめ、選んだルートの提案を横のパネルから採用できる", async ({
  page,
}) => {
  await overrideMock(page, {
    lastOptimizedFlowCycle: {
      verdict: "optimized",
      judgedAt: "2027-01-15T08:00:00.000Z",
      triggerEvidences: [],
      fallbacks: [],
      reproductionError: null,
      proposals: {
        direction: [
          {
            routeId: "ph_e2",
            proposedDirection: "fromTo",
            change: "convertOneWay",
            confidence: 0.8,
          },
        ],
        restriction: [],
        detour: [],
      },
    },
    routeControls: [
      {
        routeId: "ph_e2",
        authoredDirection: "bothWays",
        directionChangeable: true,
        currentDirection: "bothWays",
        capacity: null,
        closure: null,
      },
    ],
    guestCrowd: {
      takenAt: "2027-01-15T08:00:00.000Z",
      crowd: [
        { id: "routeId:ph_e2", name: "通路", level: "high", danger: false },
      ],
    },
  });
  await page.reload();

  const map = main(page).getByRole("region", { name: "ルート図" });
  await expect(map.getByText("提案あり").last()).toBeVisible();
  await main(page)
    .getByRole("button", { name: /をルート図で選ぶ$/ })
    .click();
  const panel = main(page).getByRole("complementary", {
    name: "選んだ場所の詳細と操作",
  });
  await expect(panel.getByText("混雑 高")).toBeVisible();
  await panel.getByRole("button", { name: "採用する" }).click();
  await expect(panel.getByText("採用済み")).toBeVisible();
});

test("ルート図のルートとポイントを直接選ぶとパネルに出て、余白を押すと選択が外れる", async ({
  page,
}) => {
  await overrideMock(page, {
    routeControls: [
      {
        routeId: "ph_e2",
        authoredDirection: "bothWays",
        directionChangeable: true,
        currentDirection: "bothWays",
        capacity: null,
        closure: null,
      },
    ],
    dangerFlags: [
      {
        target: { kind: "point", id: "ph_junction" },
        operatedBy: "staff",
        operatedAt: null,
      },
    ],
  });
  await page.reload();

  const panel = main(page).getByRole("complementary", {
    name: "選んだ場所の詳細と操作",
  });
  const map = main(page).getByRole("region", { name: "ルート図" });
  await map.locator('.react-flow__node[data-id="ph_junction"]').click();
  await expect(
    panel.getByRole("button", { name: "危険フラグを下げる" }),
  ).toBeVisible();

  await map
    .locator('.react-flow__edge[data-id="ph_e2"] .react-flow__edge-interaction')
    .click({ force: true });
  await expect(panel.getByText("両通行・方向変更可")).toBeVisible();

  await map.locator(".react-flow__pane").click({ position: { x: 10, y: 10 } });
  await expect(panel.getByText(/ルートかポイントを選ぶと/)).toBeVisible();

  await map.locator('.react-flow__edge[data-id="ph_e2"]').press("Enter");
  await expect(panel.getByText("両通行・方向変更可")).toBeVisible();
  await map.locator('.react-flow__node[data-id="ph_junction"]').press("Enter");
  await expect(
    panel.getByRole("button", { name: "危険フラグを下げる" }),
  ).toBeVisible();
});

test("見本のデータを URL で指定すると、混雑と提案がルート図に出る", async ({
  page,
}) => {
  await page.goto("/event/test/management/console?flowFixture=demo");
  const map = main(page).getByRole("region", { name: "ルート図" });
  await expect(map.getByText("提案あり").first()).toBeVisible();
  await expect(map.getByText("通行止め").first()).toBeVisible();
  await expect(map.getByText("混雑 高").first()).toBeVisible();

  const panel = map.getByRole("complementary", {
    name: "選んだ場所の詳細と操作",
  });
  await panel
    .getByRole("grid", { name: /確認が必要な場所/ })
    .getByRole("row", { name: "エントランスホール → ブースA" })
    .click();
  await expect(
    panel.getByRole("heading", { name: "エントランスホール → ブースA" }),
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: "採用する" })).toBeVisible();
  await panel.getByRole("button", { name: "選択を外す" }).click();
  await expect(
    panel.getByRole("grid", { name: /確認が必要な場所/ }),
  ).toBeVisible();
});

test.describe("flow-control の判定の理由", () => {
  const panel = (page: Page) =>
    main(page).getByRole("region", { name: "流れの判定" });

  test("最新の判定と最後に提案を出した判定に、理由が場所の名前つきで表示される", async ({
    page,
  }) => {
    await overrideMock(page, {
      flowWarnings: [
        {
          code: "partialCombinedTrigger",
          context: { edge_id: "ph_e2", held: "SURGE" },
        },
      ],
      latestFlowCycle: {
        verdict: "skippedCooldown",
        judgedAt: "2027-01-15T08:05:00.000Z",
        triggerEvidences: [
          {
            source: "surge",
            occurredAt: "2027-01-15T08:03:00.000Z",
            target: { kind: "route", id: "ph_e2" },
            metricValue: null,
            thresholdValue: null,
            durationMin: null,
            queued: true,
          },
        ],
        fallbacks: [],
        reproductionError: null,
        proposals: null,
      },
      lastOptimizedFlowCycle: {
        verdict: "optimized",
        judgedAt: "2027-01-15T08:00:00.000Z",
        triggerEvidences: [
          {
            source: "highStagnation",
            occurredAt: "2027-01-15T08:00:00.000Z",
            target: { kind: "route", id: "ph_e2" },
            metricValue: 14.2,
            thresholdValue: 9.5,
            durationMin: 6,
            queued: false,
          },
          {
            source: "danger",
            occurredAt: "2027-01-15T08:00:00.000Z",
            target: { kind: "point", id: "ph_booth" },
            metricValue: null,
            thresholdValue: null,
            durationMin: null,
            queued: false,
          },
          {
            source: "surge",
            occurredAt: "2027-01-15T07:57:00.000Z",
            target: { kind: "route", id: "ph_e2" },
            metricValue: null,
            thresholdValue: null,
            durationMin: null,
            queued: true,
          },
        ],
        fallbacks: [
          {
            kind: "infeasibleLpRelaxed",
            reason: "raised ph_e2",
            affectedTargets: [{ kind: "route", id: "ph_e2" }],
          },
        ],
        reproductionError: 0.77,
        proposals: null,
      },
    });
    await page.reload();

    const reasons = panel(page);
    await expect(reasons).toContainText("最新の判定 2027/01/15 17:05:00");
    await expect(reasons).toContainText(
      "前の提案のクールタイム中のため、提案は出していません",
    );
    await expect(reasons).toContainText(
      "急増（クールタイム中に保留、最後の発火 2027/01/15 17:03:00）",
    );
    await expect(reasons).toContainText(
      "組合せ発火の条件が片方しか成り立たないため、発火しませんでした",
    );
    await expect(reasons).toContainText(
      "最後に提案を出した判定 2027/01/15 17:00:00",
    );
    await expect(reasons).toContainText("提案を出しました");
    await expect(reasons).toContainText(
      "停滞警戒（停滞量 14.2、基準の p90 9.5、6 分継続）",
    );
    await expect(reasons).toContainText("ブースA: 危険フラグ");
    await expect(reasons).not.toContainText("ブースA: 危険フラグ（");
    await expect(reasons).toContainText(
      "急増（クールタイム中に保留し、この提案に反映、最後の発火 2027/01/15 16:57:00）",
    );
    await expect(reasons).toContainText(
      "容量の目安を引き上げて配分を解き直しました（対象: ",
    );
    await expect(reasons).toContainText(
      "需要の推定と観測した流れのずれ: 観測した流量の 77%",
    );
    await expect(
      reasons.getByText(/需要の推定と観測した流れのずれ/),
    ).toHaveCount(1);
  });

  test("判定がまだないときは、その旨が表示される", async ({ page }) => {
    await expect(panel(page)).toContainText("まだ判定がありません");
  });
});
