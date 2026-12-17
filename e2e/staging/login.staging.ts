import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { managementPath, stagingAuthFile } from "./event";

// 録画の前に、手でログインする（パスワードはスクリプトに持たせない）。
// 画面つきのブラウザがイベント管理を開こうとしてログイン画面に移るので、そこでログインする。
// イベント管理が出たらログインの状態を保存して閉じる。前に保存した状態がまだ使えるときは、そのまま進む。
test.use({
  storageState: existsSync(stagingAuthFile) ? stagingAuthFile : undefined,
});

test("ステージングに手でログインする", async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto(managementPath);
  await expect(
    page.getByRole("heading", { level: 1, name: "イベント管理" }),
  ).toBeVisible({ timeout: 540_000 });
  await page.context().storageState({ path: stagingAuthFile });
});
