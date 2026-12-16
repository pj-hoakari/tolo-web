import { expect, type Page, test } from "@playwright/test";
import type { MockRouterOverrides } from "@/mocks/router";

const overrideMock = async (page: Page, overrides: MockRouterOverrides) => {
  await page.evaluate((value) => {
    sessionStorage.setItem("msw:overrides", value);
    window.dispatchEvent(new Event("msw:overrides"));
  }, JSON.stringify(overrides));
};

const main = (page: Page) => page.getByRole("main");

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
