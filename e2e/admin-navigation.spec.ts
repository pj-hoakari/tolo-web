import { expect, test } from "@playwright/test";

const eventId = "fedcba9876543210";
const edgeDeviceId = "8c1f0e2a5d4b3c6e";
const management = `/event/${eventId}/management`;
const devices = `/event/${eventId}/observation`;

for (const { name, viewport, locale, labels } of [
  {
    name: "desktop",
    viewport: { width: 1440, height: 900 },
    locale: "ja-JP",
    labels: {
      edit: "案内マップを編集",
      back: "戻る",
      code: "解除コード",
      confirmation: "解除コード（確認）",
      unlock: "設定して解除",
    },
  },
  {
    name: "mobile",
    viewport: { width: 390, height: 844 },
    locale: "en-US",
    labels: {
      edit: "Edit guide map",
      back: "Back",
      code: "Unlock code",
      confirmation: "Unlock code (confirmation)",
      unlock: "Set and unlock",
    },
  },
]) {
  test.describe(name, () => {
    test.use({
      viewport,
      locale,
      isMobile: name === "mobile",
      hasTouch: name === "mobile",
    });

    test("opens the same event's guide map and returns to management", async ({
      page,
    }) => {
      await page.goto(management);
      const editLink = page.getByRole("link", { name: labels.edit });
      await expect(editLink).toBeInViewport({ ratio: 1 });
      await editLink.click();
      await expect(page).toHaveURL(`${management}/guide-map/edit`);

      await page
        .getByRole("button", { name: labels.back, exact: true })
        .click();
      await expect(page).toHaveURL(management);
    });

    test("returns from device observation to the same event's device list", async ({
      page,
    }) => {
      await page.goto(`${devices}/${edgeDeviceId}`);
      await page
        .getByRole("textbox", { name: labels.code, exact: true })
        .fill("1234");
      await page
        .getByRole("textbox", { name: labels.confirmation })
        .fill("1234");
      await page.getByRole("button", { name: labels.unlock }).click();

      const back = page.getByRole("button", { name: labels.back, exact: true });
      await expect(back).toBeInViewport({ ratio: 1 });
      await back.click();
      await expect(page).toHaveURL(devices);
    });
  });
}

test("パンくずと共通ボタンで、再読み込み後も実際の閲覧順に戻る", async ({
  page,
}) => {
  const back = page.getByRole("button", { name: "戻る", exact: true });
  const breadcrumb = page.getByRole("navigation", { name: "パンくずリスト" });
  await page.goto("/management?status=open");
  await expect(breadcrumb.getByRole("listitem")).toHaveText([
    "テナント管理",
    "管理画面",
    "イベント管理",
  ]);
  await breadcrumb.getByRole("link", { name: "テナント管理" }).click();
  await page.getByRole("link", { name: "メンバー管理", exact: true }).click();
  await expect(breadcrumb.getByRole("listitem")).toHaveText([
    "テナント管理",
    "管理画面",
    "メンバー管理",
  ]);
  await page.reload();
  await back.click();
  await expect(page).toHaveURL("/management/tenant");
  await back.click();
  await expect(page).toHaveURL("/management?status=open");
  await page.goForward();
  await expect(page).toHaveURL("/management/tenant");
});

test("外部サイトと別テナントの履歴を使わず親画面に戻る", async ({ page }) => {
  const back = page.getByRole("button", { name: "戻る", exact: true });
  for (const url of [
    "https://external.example/",
    "http://other.localhost:3100/management",
  ]) {
    await page.route(url, (route) => route.fulfill({ body: "Previous site" }));
    await page.goto(url);
    await page.goto("/management/members");
    await back.click();
    await expect(page).toHaveURL("/management/tenant");
    await expect(back).toBeDisabled();
  }
});

test("履歴のないテナント概要では戻るボタンが無効になる", async ({ page }) => {
  await page.goto("/management/tenant");
  await expect(
    page.getByRole("button", { name: "戻る", exact: true }),
  ).toBeDisabled();
});
