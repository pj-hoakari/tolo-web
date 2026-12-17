import { expect, type Page, test } from "@playwright/test";
import { DemoActor } from "../demo-actor";
import { eventId, managementPath } from "./event";

// 発表で流す「ステージングの画面めぐり」の動画（1 本・約 2 分）。
//   pnpm test:e2e:staging-demo
// 見るだけで、ステージングのデータは変えない（保存・採用・送信のボタンは押さない）。
//
// 流れ
//  1. イベント管理：各画面への入口
//  2. ルート図：会場の地点と通路のつながり
//  3. 案内マップ：階を切り替えて、ゲストに見せる地図
//  4. 観測デバイス：登録済みのカメラと観測点
//  5. 流れの提案と通路の状態：誘導案のコンソール
//  6. ゲストページ：来場者が QR から開くページ

const backToEvent = (page: Page) =>
  page.getByRole("button", { name: "イベント管理へ戻る" });
const card = (page: Page, name: string) =>
  page.getByRole("main").getByRole("link", { name, exact: true });

test("ステージングの画面めぐり", async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const demo = new DemoActor(page);
  await demo.install();

  /** 画面の真ん中あたりでホイールを少しずつ回す（ゆっくりした縦の移動） */
  const scroll = async (dy: number, ms = 1600) => {
    await demo.glide(720, 470, 400);
    const steps = Math.max(8, Math.round(ms / 40));
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, dy / steps);
      await demo.wait(ms / steps);
    }
  };
  const backToManagement = async () => {
    // 画面の上の「イベント管理へ戻る」で戻る。出ていない画面では URL で戻る
    if (await backToEvent(page).isVisible())
      await demo.press(backToEvent(page));
    else await page.goto(managementPath);
    await expect(page).toHaveURL(managementPath);
    await expect(
      page.getByRole("heading", { level: 1, name: "イベント管理" }),
    ).toBeVisible();
    await demo.wait(700);
  };

  // ---- 1. イベント管理 ----
  await page.goto(managementPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "イベント管理" }),
  ).toBeVisible();
  await expect(card(page, "イベント設定・ルート図")).toBeVisible();
  demo.chapter("1. イベント管理");
  await demo.wait(1500);
  for (const name of [
    "イベント設定・ルート図",
    "案内マップを編集",
    "観測デバイス管理",
    "流れの提案と通路の状態",
  ]) {
    await demo.hover(card(page, name), 600);
    await demo.wait(600);
  }

  // ---- 2. ルート図 ----
  demo.chapter("2. ルート図");
  await demo.press(card(page, "イベント設定・ルート図"));
  await expect(page).toHaveURL(`${managementPath}/settings`);
  await expect(
    page.getByRole("heading", { level: 2, name: /管理ページ$/ }),
  ).toBeVisible();
  const nodes = page.getByTestId(/^rf__node-/);
  await expect(nodes.first()).toBeVisible();
  await demo.wait(1500);
  // 地点をいくつか指でたどる（押さない）
  const count = Math.min(await nodes.count(), 5);
  for (let i = 0; i < count; i++) {
    await demo.hover(nodes.nth(i), 700);
    await demo.wait(500);
  }
  await demo.wait(1500);
  await backToManagement();

  // ---- 3. 案内マップ ----
  demo.chapter("3. 案内マップ");
  await demo.press(card(page, "案内マップを編集"));
  const floors = page
    .getByRole("tablist", { name: "階のタブ" })
    .getByRole("tab");
  await expect(floors.first()).toBeVisible();
  await demo.wait(2000);
  const floorCount = Math.min(await floors.count(), 3);
  for (let i = 1; i < floorCount; i++) {
    await demo.press(floors.nth(i));
    await demo.wait(2200);
  }
  await demo.press(floors.first());
  await demo.wait(1500);
  await backToManagement();

  // ---- 4. 観測デバイス ----
  demo.chapter("4. 観測デバイス");
  await demo.press(card(page, "観測デバイス管理"));
  await expect(page).toHaveURL(`/event/${eventId}/observation`);
  await expect(
    page.getByRole("heading", { level: 2, name: /観測デバイス管理$/ }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toContainText("観測デバイス（");
  await demo.wait(2500);
  await scroll(300);
  await demo.wait(2500);
  await backToManagement();

  // ---- 5. 流れの提案と通路の状態 ----
  demo.chapter("5. 流れの提案と通路の状態");
  await demo.press(card(page, "流れの提案と通路の状態"));
  await expect(page).toHaveURL(`${managementPath}/console`);
  await expect(
    page.getByRole("heading", { name: "流れの提案と通路の状態" }).first(),
  ).toBeVisible();
  await demo.wait(2500);
  await scroll(500, 2400);
  await demo.wait(2500);
  await scroll(-500, 1200);
  await demo.wait(800);

  // ---- 6. ゲストページ ----
  // イベント管理の「ゲストページを開く」は新しいタブで開くので、録画のタブで直接開く
  demo.chapter("6. ゲストページ");
  await page.goto(`/event/${eventId}/guest`);
  const guideMap = page.locator("section").filter({
    has: page.getByRole("heading", { level: 2, name: "案内マップ" }),
  });
  await expect(guideMap).toBeVisible();
  await demo.wait(2000);
  await demo.hover(guideMap.getByRole("heading", { name: "案内マップ" }));
  const guestFloors = page
    .getByRole("radiogroup", { name: "表示するフロア" })
    .first()
    .getByRole("radio");
  if ((await guestFloors.count()) > 1) {
    await demo.press(guestFloors.nth(1));
    await demo.wait(2000);
    await demo.press(guestFloors.first());
    await demo.wait(1500);
  }
  await scroll(600, 2400);
  await demo.wait(3000);

  demo.chapter("おわり");
  await demo.attachChapters(testInfo);
});
