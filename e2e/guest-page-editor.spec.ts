import { expect, test } from "@playwright/test";

test("ゲストページの項目をキーボードで並べ替えて保存すると、ゲストページがその順に並ぶ", async ({
  page,
}) => {
  await page.goto("/event/test/management/settings");
  await page.getByRole("link", { name: "ゲストページを編集" }).click();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "テストテナント ゲストページ編集",
    }),
  ).toBeVisible();

  const preview = page.getByRole("grid", { name: "ゲストページのプレビュー" });
  await expect(preview.getByRole("row")).toHaveText([
    /案内マップ/,
    /行列の待ち時間/,
    /混雑状況/,
  ]);

  await preview.getByRole("button", { name: "案内マップを並べ替える" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(":focus")).toHaveAccessibleName(
    "混雑状況 の後に挿入",
  );
  await page.keyboard.press("Enter");
  await expect(preview.getByRole("row")).toHaveText([
    /行列の待ち時間/,
    /混雑状況/,
    /案内マップ/,
  ]);

  const saved = page.waitForResponse("**/rpc/guest/updateEventPageComponents");
  await page.getByRole("button", { name: "保存" }).click();
  await saved;
  await expect(
    page.getByText("ゲストページの表示設定を保存しました。"),
  ).toBeVisible();

  await page.getByRole("link", { name: "イベント設定・ルート図" }).click();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "テストテナント イベント設定・ルート図",
    }),
  ).toBeVisible();

  await page.goto("/event/test/guest");
  await expect(
    page.getByRole("main").getByRole("heading", { level: 2 }),
  ).toHaveText(["行列の待ち時間", "混雑状況", "案内マップ"]);
});
