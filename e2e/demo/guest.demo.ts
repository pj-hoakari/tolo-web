import type { Page } from "@playwright/test";
import { type DemoActor, expect, test } from "./demo-actor";
import {
  eventId,
  mockOnlySkipReason,
  remoteBaseURL,
  writableEventId,
  writableSkipReason,
} from "./target";

const card = (page: Page, title: string) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: title }) });
const destinationSelect = (page: Page) =>
  page.getByRole("button", { name: /目的地/ });
const floorRadio = (page: Page, name: string) =>
  page
    .getByRole("radiogroup", { name: "表示するフロア" })
    .first()
    .getByRole("radio", { name });

const openGuest = async (page: Page, path: string) => {
  await page.goto(path);
  await expect(card(page, "案内マップ")).toBeVisible();
  await expect(page.getByRole("img", { name: "案内マップ" })).toBeVisible();
  await page.mouse.move(720, 460);
};

const pickDestination = async (page: Page, demo: DemoActor, name: string) => {
  await demo.press(destinationSelect(page));
  await demo.wait(1200);
  await demo.press(page.getByRole("option", { name, exact: true }).first());
  await expect(destinationSelect(page)).toContainText(name);
};

test("1. 目的地を選んで道案内を見る", async ({ page, demo }) => {
  test.skip(!writableEventId, writableSkipReason);
  await openGuest(page, `/event/${writableEventId}/guest`);
  await demo.wait(1500);
  await pickDestination(page, demo, "職員室");
  await expect(page.getByText(/で 1F → 2F$/)).toBeVisible();
  await expect(floorRadio(page, "1F")).toBeChecked();
  await demo.wait(2500);
  await demo.press(page.getByRole("button", { name: "次へ：2Fの道順" }));
  await expect(floorRadio(page, "2F")).toBeChecked();
  await demo.wait(2500);
  await demo.press(floorRadio(page, "1F"));
  await expect(floorRadio(page, "1F")).toBeChecked();
  await demo.wait(2000);
});

test.describe("モックの混雑・行列・お知らせで撮るデモ", () => {
  test.skip(!!remoteBaseURL, mockOnlySkipReason);

  test("2. 混雑を避けた道案内を見る", async ({ page, demo }) => {
    await openGuest(page, `/event/${eventId}/guest`);
    await demo.wait(1500);
    await demo.hover(page.getByRole("img", { name: "案内マップ" }), 900);
    await demo.wait(1200);
    await pickDestination(page, demo, "VR体験");
    const stairs = page.getByText(/^階段で 1F → /);
    await expect(stairs).toBeVisible();
    await expect(page.getByText(/^エレベーターで 1F → /)).toHaveCount(0);
    await demo.hover(stairs, 700);
    await demo.wait(2500);
    await demo.press(page.getByRole("button", { name: "次へ：4Fの道順" }));
    await expect(floorRadio(page, "4F")).toBeChecked();
    await demo.wait(3000);
  });

  test("3. 行列の待ち時間とおすすめの入口を地図で見る", async ({
    page,
    demo,
  }) => {
    await openGuest(page, `/event/${eventId}/guest`);
    const queues = card(page, "行列の待ち時間");
    const hall = queues.getByRole("listitem").filter({ hasText: "6F ホール" });
    await expect(hall).toContainText("おすすめの入口: 階段");
    await demo.wait(1500);
    await demo.hover(hall, 800);
    await demo.wait(2000);
    await demo.press(hall.getByRole("button", { name: "階段を地図で見る" }));
    await expect(floorRadio(page, "6Fホール")).toBeChecked();
    await demo.wait(1000);
    await demo.hover(page.getByRole("img", { name: "案内マップ" }), 800);
    await demo.wait(2500);
  });

  test("4. スタッフからのお知らせを読む", async ({ page, demo }) => {
    await openGuest(page, `/event/${eventId}/guest`);
    const bell = page.getByRole("button", { name: "スタッフからのお知らせ" });
    await expect(bell).toHaveText("2");
    await demo.wait(1500);
    await demo.hover(bell, 800);
    await demo.wait(1000);
    await demo.press(bell);
    const dialog = page.getByRole("dialog", {
      name: "スタッフからのお知らせ",
    });
    const items = dialog.getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(bell).not.toHaveText("2");
    await demo.wait(800);
    await demo.hover(items.first(), 700);
    await demo.wait(1500);
    await demo.hover(items.last(), 700);
    await demo.wait(2500);
  });

  test("6. QR の URL から開く", async ({ page, demo }) => {
    await openGuest(page, `/event/${eventId}/guest/a84d0e6c2b9f1735`);
    await expect(floorRadio(page, "4F")).toBeChecked();
    const here = page
      .getByRole("img", { name: "案内マップ" })
      .getByText("現在地");
    await expect(here).toBeVisible();
    await demo.wait(1500);
    await demo.hover(here, 900);
    await demo.wait(1500);
    await pickDestination(page, demo, "職員室");
    await expect(page.getByRole("list", { name: "道順" })).toBeVisible();
    await expect(
      page.getByRole("list", { name: "道順" }).getByRole("listitem").first(),
    ).toContainText("4F：");
    await demo.wait(3000);
  });
});

test("5. 言語を切り替える", async ({ page, demo }) => {
  await openGuest(page, `/event/${eventId}/guest`);
  await demo.wait(1500);
  await demo.press(page.getByRole("button", { name: "言語を切り替え" }));
  await demo.wait(1200);
  await demo.press(page.getByRole("menuitemradio", { name: "English" }));
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("heading", { level: 2, name: "Guide map" }),
  ).toBeVisible();
  await demo.wait(2000);
  await demo.press(page.getByRole("button", { name: /language/i }));
  await demo.wait(1200);
  await demo.press(page.getByRole("menuitemradio", { name: "한국어" }));
  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await demo.wait(2500);
});
