import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { type DemoActor, expect, test } from "./demo-actor";
import { eventId, mockOnlySkipReason, remoteBaseURL } from "./target";

const devicesPath = `/event/${eventId}/observation`;
const observationPagePath = `${devicesPath}/8c1f0e2a5d4b3c6e`;
const camera = "ESP32 カメラ";
const secondCamera = "ESP32 カメラ 2";

test.skip(!!remoteBaseURL, mockOnlySkipReason);

test.beforeEach(async ({ context }) => {
  await context.route("**/models/*.onnx", (route) =>
    route.fulfill({
      path: path.resolve("e2e/fixtures/line-editor.onnx"),
      contentType: "application/octet-stream",
    }),
  );
});

const main = (page: Page) => page.getByRole("main");
const deviceRow = (page: Page, name: string) =>
  main(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
const cameraRow = (page: Page, name: string) =>
  deviceRow(page, name).filter({
    has: page.getByText("カメラ", { exact: true }),
  });
const nextButton = (page: Page) =>
  main(page).getByRole("button", { name: "次へ", exact: true });
const laterButton = (page: Page) =>
  main(page).getByRole("button", { name: "あとで", exact: true });
const cameraTabs = (page: Page) => page.getByRole("tab");
const canvas = (page: Page) => page.locator("main canvas:visible").first();
const lineName = (page: Page) =>
  page.getByRole("textbox", { name: "選択ラインの名前" });
const linePoint = (page: Page) =>
  page.getByRole("button", { name: /選択ラインの観測点/ });
const editMode = (page: Page) =>
  page.getByRole("radio", { name: "編集モード" });

const scroll = async (page: Page, demo: DemoActor, dy: number, ms = 1200) => {
  await demo.glide(200, 470, 400);
  const steps = Math.max(8, Math.round(ms / 40));
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, dy / steps);
    await demo.wait(ms / steps);
  }
  await demo.wait(300);
};

const scrollToTop = async (page: Page, demo: DemoActor, target: Locator) => {
  const box = await target.boundingBox();
  if (!box) throw new Error("スクロール先が画面にありません");
  await scroll(page, demo, box.y - 80);
};

const openDevices = async (page: Page) => {
  await page.goto(devicesPath);
  await expect(
    page.getByRole("heading", { level: 2, name: /観測デバイス管理$/ }),
  ).toBeVisible();
  await expect(main(page)).toContainText("観測デバイス（5）");
};

const openObservationPage = async (page: Page) => {
  await page.goto(observationPagePath);
  await expect(
    page.getByRole("heading", { level: 2, name: /観測ページ$/ }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "解除コード", exact: true })
    .fill("1234");
  await page.getByRole("textbox", { name: "解除コード（確認）" }).fill("1234");
  await page.getByRole("button", { name: "設定して解除" }).click();
  await expect(page.getByRole("button", { name: "画面ロック" })).toBeVisible();
  await page.getByRole("button", { name: "非表示", exact: true }).click();
  await expect(cameraTabs(page)).toHaveCount(2, { timeout: 20_000 });
  await cameraTabs(page)
    .first()
    .evaluate((element) =>
      window.scrollBy(0, element.getBoundingClientRect().top - 80),
    );
  await expect
    .poll(
      () =>
        page
          .locator("main video")
          .first()
          .evaluate((element) => (element as HTMLVideoElement).videoWidth),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0);
  await expect(cameraTabs(page).first()).toContainText(
    /人数を数えています|更新済み/,
    {
      timeout: 20_000,
    },
  );
};

const onCanvas = async (page: Page, u: number, v: number) => {
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error("映像が画面にありません");
  return { x: box.x + box.width * u, y: box.y + box.height * v };
};

const assignPoint = async (page: Page, demo: DemoActor, name: string) => {
  await demo.press(linePoint(page));
  await demo.press(page.getByRole("option", { name, exact: true }));
  await expect(linePoint(page)).toContainText(name);
};

test("1. 観測デバイスを登録する", async ({ page, demo }) => {
  const step = (name: string) =>
    expect(
      main(page).getByRole("heading", { level: 3, name, exact: true }),
    ).toBeVisible();
  await openDevices(page);
  await demo.wait(1500);

  await demo.press(main(page).getByRole("link", { name: "セットアップ" }));
  await demo.press(main(page).getByRole("button", { name: /^ESP カメラ/ }));
  await demo.press(main(page).getByRole("button", { name: "新しい端末" }));
  await demo.type(
    main(page).getByRole("textbox", { name: "端末の名前" }),
    "受付ページ",
  );
  await demo.press(nextButton(page));
  await demo.type(
    main(page).getByRole("textbox", { name: "カメラの名前" }),
    "受付カメラ",
  );
  await demo.press(nextButton(page));
  await step("Wi-Fi 設定");
  await demo.wait(1500);
  await demo.press(laterButton(page));
  await step("映像の受け取り");
  await demo.wait(1500);
  await demo.press(laterButton(page));
  await step("人数を数える");
  await demo.press(main(page).getByRole("button", { name: /^別の端末/ }));
  await demo.wait(2000);
  await demo.press(laterButton(page));
  await demo.press(main(page).getByRole("link", { name: "デバイス一覧" }));

  await expect(main(page)).toContainText("観測デバイス（7）");
  const row = cameraRow(page, "受付カメラ");
  await expect(row).toContainText("紐づけ先: 受付ページ");
  await demo.hover(row, 800);
  await demo.wait(2000);
});

test("2. カメラの映像を見る", async ({ page, demo }) => {
  await openObservationPage(page);
  await expect(cameraTabs(page).first()).toContainText(camera);
  await demo.wait(3000);

  await demo.press(cameraTabs(page).nth(1));
  await expect(cameraTabs(page).nth(1)).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(cameraTabs(page).nth(1)).toContainText(secondCamera);
  await expect(cameraTabs(page).nth(1)).toContainText(
    /人数を数えています|更新済み/,
    {
      timeout: 20_000,
    },
  );
  await demo.wait(3500);

  await demo.press(cameraTabs(page).first());
  await expect(cameraTabs(page).first()).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await demo.wait(3000);
});

test("3. 観測ラインを引く", async ({ page, demo }) => {
  await openObservationPage(page);
  await demo.wait(1500);
  const creation = page.getByRole("radio", { name: "ライン生成" });
  await scrollToTop(page, demo, creation);
  await demo.wait(1000);

  await demo.press(creation);
  await expect(creation).toBeChecked();
  await demo.drag(
    await onCanvas(page, 0.2, 0.3),
    await onCanvas(page, 0.6, 0.22),
    1200,
  );
  await expect(editMode(page)).toBeChecked();
  await expect(
    page.getByRole("button", { name: "ライン 2の編集を終了" }),
  ).toBeVisible();
  await demo.wait(1000);

  await demo.drag(
    await onCanvas(page, 0.6, 0.22),
    await onCanvas(page, 0.75, 0.32),
    900,
  );
  await demo.wait(1200);

  await scrollToTop(page, demo, lineName(page));
  await demo.type(lineName(page), "ホール入口");
  await assignPoint(page, demo, "入口");
  await demo.press(page.getByRole("button", { name: "forward方向を反転" }));
  await demo.wait(800);

  await scrollToTop(page, demo, cameraTabs(page).first());
  await demo.wait(1000);
  await demo.press(page.getByRole("button", { name: "ホール入口を編集" }));
  await expect(
    page.getByRole("button", { name: "ホール入口の編集を終了" }),
  ).toBeVisible();
  await demo.wait(3000);
});

test("4. カメラを一時停止・再開する", async ({ page, demo }) => {
  await openDevices(page);
  await demo.wait(1500);
  const row = cameraRow(page, camera);
  await scrollToTop(page, demo, main(page).getByText(/^観測デバイス（/));
  await demo.wait(800);

  await demo.press(
    main(page).getByRole("button", { name: `「${camera}」の操作` }),
  );
  await demo.press(page.getByRole("menuitem", { name: "一時停止" }));
  const alert = page.getByRole("alertdialog");
  await expect(alert).toContainText(`「${camera}」の配信を一時停止します。`);
  await demo.wait(1500);
  await demo.press(alert.getByRole("button", { name: "一時停止する" }));
  await expect(alert).toBeHidden();
  await expect(row).toContainText("一時停止中");
  await demo.hover(row, 600);
  await demo.wait(2000);

  await demo.press(row.getByRole("button", { name: `「${camera}」を再開` }));
  const dialog = page.getByRole("dialog", { name: "ESP32 カメラの初期設定" });
  await expect(dialog).toContainText(
    "一時停止中のカメラの認可をやり直します。",
  );
  await demo.wait(3500);
});

test("5. カメラの初期設定", async ({ page, demo }) => {
  await openDevices(page);
  await demo.wait(1500);
  const row = cameraRow(page, secondCamera);
  await scrollToTop(page, demo, main(page).getByText(/^観測デバイス（/));
  await expect(row).toContainText("未設定");
  await demo.hover(row, 600);
  await demo.wait(800);

  await demo.press(
    row.getByRole("button", { name: `「${secondCamera}」を設定` }),
  );
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(`「${secondCamera}」`);
  await demo.wait(1500);
  await demo.type(
    dialog.getByRole("textbox", { name: "Wi-Fi SSID" }),
    "tolo-event-wifi",
  );
  await demo.type(
    dialog.getByRole("textbox", { name: "Wi-Fi パスワード" }),
    "password",
  );
  const start = dialog.getByRole("button", { name: "書き込みを開始" });
  await expect(start).toBeEnabled();
  await demo.hover(start, 700);
  await demo.wait(2500);
});

test("6. 人を検知して通過人数を数える", async ({ page, demo }) => {
  await openObservationPage(page);
  await expect(page.getByText(/追跡中人数: [1-9]\d*人/).first()).toBeVisible({
    timeout: 20_000,
  });
  await demo.hover(canvas(page), 800);
  await demo.wait(2000);
  const counts = page.getByText(/ライン 1: forward \d+ \/ backward \d+/);
  await demo.hover(counts, 600);
  await expect(counts).not.toHaveText("ライン 1: forward 0 / backward 0", {
    timeout: 30_000,
  });
  await demo.wait(6000);
});
