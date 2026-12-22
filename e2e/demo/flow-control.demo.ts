import type { Locator, Page } from "@playwright/test";
import type { MockRouterOverrides } from "@/mocks/router";
import { expect, test } from "./demo-actor";
import {
  eventId,
  mockOnlySkipReason,
  remoteBaseURL,
  writableEventId,
  writableSkipReason,
} from "./target";

const kcgOtherStairs = "e_d83b7f18";
const kcgElevator = "e_8b773b4d";

const main = (page: Page) => page.getByRole("main");
const routeCards = (page: Page) =>
  main(page).getByRole("region", { name: "通路の状態" }).getByRole("listitem");

const mapRoute = (page: Page, id: string) =>
  main(page).getByTestId(`rf__edge-${id}`);
const mapPanel = (page: Page) =>
  main(page).getByRole("complementary", { name: "選んだ場所の詳細と操作" });

const routeSpot = (route: Locator) =>
  route
    .locator(".react-flow__edge-interaction")
    .evaluate((el: SVGPathElement) => {
      const matrix = el.getScreenCTM();
      if (!matrix) throw new Error("ルートの位置が分かりません");
      const length = el.getTotalLength();
      for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
        const { x, y } = el
          .getPointAtLength(length * t)
          .matrixTransform(matrix);
        if (el.parentElement?.contains(document.elementFromPoint(x, y)))
          return { x, y };
      }
      throw new Error("ルートを押せる場所がありません");
    });

const openConsole = async (
  page: Page,
  id: string | undefined,
  overrides?: MockRouterOverrides,
  { showAllRoutes = true }: { showAllRoutes?: boolean } = {},
) => {
  if (overrides) {
    await page.addInitScript((value) => {
      sessionStorage.setItem("msw:overrides", value);
    }, JSON.stringify(overrides));
  }
  await page.goto(`/event/${id}/management/console`);
  await expect(
    page.getByRole("heading", { name: "流れの提案と通路の状態" }).first(),
  ).toBeVisible();
  if (!showAllRoutes) {
    await expect(mapRoute(page, kcgOtherStairs)).toBeVisible();
    await page.mouse.move(720, 460);
    return;
  }
  const showAll = main(page).getByRole("button", {
    name: /すべての通路を表示/,
  });
  await showAll.click();
  await expect(routeCards(page).first()).toBeVisible();
  await page.mouse.move(720, 460);
};

test.describe("書き換えるデモ", () => {
  test.skip(!writableEventId, writableSkipReason);
  test.skip(!!remoteBaseURL, mockOnlySkipReason);

  test("1. 誘導の提案を採用する", async ({ page, demo }) => {
    await openConsole(page, writableEventId, undefined, {
      showAllRoutes: false,
    });
    const route = mapRoute(page, kcgOtherStairs);
    await demo.wait(1000);
    const spot = await routeSpot(route);
    await demo.glide(spot.x, spot.y, 900);
    await demo.wait(600);
    await demo.clickAt(spot.x, spot.y);
    const proposal = mapPanel(page)
      .getByRole("listitem")
      .filter({ hasText: "一方通行にする" });
    await expect(proposal).toBeVisible();
    await demo.wait(800);
    const selected = await routeSpot(route);
    await demo.glide(selected.x, selected.y, 500);
    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(0, -120);
      await demo.wait(120);
    }
    await demo.wait(1000);
    await demo.hover(proposal, 700);
    await demo.wait(800);
    await demo.press(proposal.getByRole("button", { name: "採用する" }));
    await expect(proposal).toContainText("採用済み");
    await demo.wait(600);
    const adopted = await routeSpot(route);
    await demo.glide(adopted.x, adopted.y + 60, 900);
    await demo.wait(2500);
  });

  test("2. 通路を通行止めにして再開する", async ({ page, demo }) => {
    await openConsole(page, writableEventId, {
      lastOptimizedFlowCycle: {
        verdict: "optimized",
        judgedAt: "2027-01-15T10:30:00.000Z",
        triggerEvidences: [
          {
            source: "danger",
            occurredAt: "2027-01-15T10:28:00.000Z",
            target: { kind: "route", id: kcgElevator },
            metricValue: null,
            thresholdValue: null,
            durationMin: null,
            queued: false,
          },
        ],
        fallbacks: [],
        reproductionError: 0.12,
        proposals: {
          direction: [
            {
              routeId: "e_5eca12b9",
              proposedDirection: "fromTo",
              change: "convertOneWay",
              confidence: 0.82,
            },
          ],
          restriction: [
            {
              routeId: kcgElevator,
              action: "close",
              limitValue: null,
              limitRatio: null,
              reason: "dangerUpstream",
              confidence: 0.78,
            },
          ],
          detour: [],
        },
      },
    });
    const adopt = main(page).getByRole("button", { name: "閉鎖を採用" });
    await expect(adopt).toBeVisible();
    await demo.wait(1500);
    await demo.press(adopt);
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await demo.wait(1800);
    await demo.press(dialog.getByRole("button", { name: "通行止めにする" }));
    const closed = main(page).getByText(/から通行止めにしています/);
    await expect(closed).toBeVisible();
    await expect(adopt).toHaveCount(0);
    await demo.hover(closed, 700);
    await demo.wait(2500);
    await demo.press(main(page).getByRole("button", { name: "再開" }));
    await expect(main(page).getByText(/通行止めにしています/)).toHaveCount(0);
    await expect(adopt).toBeVisible();
    await demo.wait(2000);
  });

  test("3. 危険フラグを立てて下ろす", async ({ page, demo }) => {
    await openConsole(page, writableEventId);
    const elevator = routeCards(page).filter({ hasText: "エレベーター" });
    await demo.wait(1500);
    await demo.press(
      elevator.getByRole("button", { name: "危険フラグを立てる" }),
    );
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await demo.wait(1800);
    await demo.press(
      dialog.getByRole("button", { name: "危険フラグを立てる" }),
    );
    await expect(elevator).toContainText("危険フラグが立っています");
    await demo.hover(elevator, 700);
    await demo.wait(2500);
    await demo.press(
      elevator.getByRole("button", { name: "危険フラグを下げる" }),
    );
    await expect(
      elevator.getByRole("button", { name: "危険フラグを立てる" }),
    ).toBeVisible();
    await demo.wait(2000);
  });
});

test("4. 流れの判定の根拠を見る", async ({ page, demo }) => {
  test.skip(!!remoteBaseURL, mockOnlySkipReason);
  await openConsole(page, eventId);
  const verdict = main(page).getByRole("region", { name: "流れの判定" });
  await expect(verdict).toContainText("提案を出しました");
  await demo.wait(1500);
  await demo.hover(verdict.getByText("最新の判定"), 900);
  await demo.wait(1500);
  await demo.hover(verdict.getByText(/需要の推定と観測した流れのずれ/), 700);
  await demo.wait(1500);
  await demo.hover(verdict.getByRole("listitem").first(), 700);
  await demo.wait(2500);
});
