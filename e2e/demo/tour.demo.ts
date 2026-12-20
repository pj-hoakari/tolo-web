import type { Page } from "@playwright/test";
import { type DemoActor, expect, test } from "./demo-actor";
import { eventId, managementPath } from "./target";

// 発表で流す「画面めぐり」の動画を、画面ごとに 1 本ずつ撮る。
//   pnpm test:e2e:demo
// 見るだけで、データは変えない（保存・採用・送信のボタンは押さない）。
// 動画は e2e-video/tour/ に、テスト名.webm で残る。
//
// 流れ
//  1. イベント管理：各画面への入口
//  2. ルート図：会場の地点と通路のつながり
//  3. 案内マップ：階を切り替えて、ゲストに見せる地図
//  4. 観測デバイス：登録済みのカメラと観測点
//  5. 流れの提案と通路の状態：誘導案のコンソール
//  6. ゲストページ：来場者が QR から開くページ

const card = (page: Page, name: string) =>
  page.getByRole("main").getByRole("link", { name, exact: true });

/** 画面の真ん中あたりでホイールを少しずつ回す（ゆっくりした縦の移動） */
const scroll = async (page: Page, demo: DemoActor, dy: number, ms = 1600) => {
  await demo.glide(720, 470, 400);
  const steps = Math.max(8, Math.round(ms / 40));
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, dy / steps);
    await demo.wait(ms / steps);
  }
};

test("1. イベント管理", async ({ page, demo }) => {
  await page.goto(managementPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "イベント管理" }),
  ).toBeVisible();
  await expect(card(page, "イベント設定・ルート図")).toBeVisible();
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
});

test("2. ルート図", async ({ page, demo }) => {
  await page.goto(`${managementPath}/settings`);
  await expect(
    page.getByRole("heading", { level: 2, name: /イベント設定・ルート図$/ }),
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
});

test("3. 案内マップ", async ({ page, demo }) => {
  await page.goto(`${managementPath}/guide-map/edit`);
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
});

test("4. 観測デバイス", async ({ page, demo }) => {
  await page.goto(`/event/${eventId}/observation`);
  await expect(
    page.getByRole("heading", { level: 2, name: /観測デバイス管理$/ }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toContainText("観測デバイス（");
  await demo.wait(2500);
  await scroll(page, demo, 300);
  await demo.wait(2500);
});

test("5. 流れの提案と通路の状態", async ({ page, demo }) => {
  await page.goto(`${managementPath}/console`);
  await expect(
    page.getByRole("heading", { name: "流れの提案と通路の状態" }).first(),
  ).toBeVisible();
  await demo.wait(2500);
  await scroll(page, demo, 500, 2400);
  await demo.wait(2500);
  await scroll(page, demo, -500, 1200);
  await demo.wait(800);
});

test("6. ゲストページ", async ({ page, demo }) => {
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
  await scroll(page, demo, 600, 2400);
  await demo.wait(3000);
});
