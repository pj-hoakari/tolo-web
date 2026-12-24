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
      back: "イベント管理へ戻る",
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
      back: "Back to event management",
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

    test("opens the same event's guide map and returns to the event workspace", async ({
      page,
    }) => {
      const event = "/event/0000000000000002/management";
      await page.goto(event);
      const editLink = page.getByRole("link", { name: labels.edit });
      await expect(editLink).toBeInViewport({ ratio: 1 });
      await editLink.click();
      await expect(page).toHaveURL(`${event}/guide-map/edit`);

      await page
        .getByRole("button", { name: labels.back, exact: true })
        .click();
      await expect(page).toHaveURL(event);
    });

    test("returns from device observation to the same event workspace", async ({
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
      await expect(page).toHaveURL(management);
    });
  });
}

test("イベント一覧の管理からイベント管理へ進み、左矢印で一覧へ戻る", async ({
  page,
}) => {
  await page.goto("/management");
  await expect(
    page.getByRole("navigation", { name: "パンくずリスト" }),
  ).toHaveCount(0);
  for (const [name, id] of [
    ["Event A", "0000000000000001"],
    ["Event B", "0000000000000002"],
  ]) {
    const event = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name, exact: true }) });
    await event.getByRole("link", { name: "管理", exact: true }).click();
    await expect(page).toHaveURL(`/event/${id}/management`);
    await page.reload();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
    await expect(page.locator("[data-management-event-sidebar]")).toHaveCount(
      0,
    );
    await page.getByRole("button", { name: "イベント一覧に戻る" }).click();
    await expect(page).toHaveURL("/management");
  }
});

test("イベント管理から現在のイベントの機能を開ける", async ({ page }) => {
  const event = "/event/0000000000000002";
  await page.goto(`${event}/management`);
  const destinations = [
    ["イベント設定", `${event}/management/settings`],
    ["ルート図", `${event}/management/graph`],
    ["QR 設置箇所の管理", `${event}/management/qr-locations`],
    ["案内マップを編集", `${event}/management/guide-map/edit`],
    ["観測デバイス管理", `${event}/observation`],
    ["流れの提案と通路の状態", `${event}/management/console`],
    ["イベントスタッフ管理", `${event}/management/members`],
    ["ゲストページを開く", `${event}/guest`],
  ];
  for (const [name, href] of destinations) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveAttribute(
      "href",
      href,
    );
  }
  await expect(
    page.getByRole("link", { name: "ゲストページを開く" }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    page.getByRole("link", { name: "ルート図を編集", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "ルート図", exact: true }).click();
  await expect(page).toHaveURL(`${event}/management/graph`);
  await expect(page.locator("[data-management-shell]")).toHaveCount(1);
  await expect(page.locator("[data-management-event-sidebar]")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "観測デバイス管理" }),
  ).toHaveAttribute("href", `${event}/observation`);
  await expect(
    page
      .getByRole("banner")
      .getByRole("button", { name: "イベント管理へ戻る" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "ルート図を編集" }).click();
  await expect(page).toHaveURL(`${event}/management/graph/edit`);
  await page.getByRole("button", { name: "イベント管理へ戻る" }).click();
  await expect(page).toHaveURL(`${event}/management`);

  await page.getByRole("link", { name: "イベントスタッフ管理" }).click();
  await expect(
    page.getByRole("list", { name: "割り当てたスタッフ", exact: true }),
  ).toHaveText("山田 太郎外す");
  await page.getByRole("button", { name: "イベント管理へ戻る" }).click();
  await expect(page).toHaveURL(`${event}/management`);
});

test("直接アクセスでも同じイベントのイベント管理へ戻る", async ({ page }) => {
  const event = "/event/0000000000000002";
  await page.goto(`${event}/management/settings`);
  await page.getByRole("button", { name: "イベント管理へ戻る" }).click();
  await expect(page).toHaveURL(`${event}/management`);
  await expect(
    page.getByRole("heading", { name: "Event B", exact: true }),
  ).toBeVisible();
  await page.goto(`${event}/observation`);
  await page.getByRole("button", { name: "イベント管理へ戻る" }).click();
  await expect(page).toHaveURL(`${event}/management`);
  await expect(
    page.getByRole("heading", { name: "Event B", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "イベント一覧に戻る" }).click();
  await expect(page).toHaveURL("/management");
});

test("外部サイトと別テナントの履歴を使わず指定の画面に戻る", async ({
  page,
}) => {
  for (const url of [
    "https://external.example/",
    "http://other.localhost:3100/management",
  ]) {
    await page.route(url, (route) => route.fulfill({ body: "Previous site" }));
    await page.goto(url);
    await page.goto("/event/0000000000000001/management/graph/edit");
    await page.getByRole("button", { name: "イベント管理へ戻る" }).click();
    await expect(page).toHaveURL("/event/0000000000000001/management");
    await page.getByRole("button", { name: "イベント一覧に戻る" }).click();
    await expect(page).toHaveURL("/management");
  }
});

test("最上位のイベント一覧には戻るボタンが表示されない", async ({ page }) => {
  await page.goto("/management");
  await expect(
    page.getByRole("banner").getByRole("button", { name: /戻る/ }),
  ).toHaveCount(0);
});

test("存在しないイベントのイベント管理には機能リンクが表示されない", async ({
  page,
}) => {
  await page.goto("/event/ffffffffffffffff/management");
  await expect(
    page.getByText("対象イベントを表示できません。", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "観測デバイス管理" }),
  ).toHaveCount(0);
});

test("イベント別の旧テナント管理の URL はイベント管理へ移る", async ({
  page,
}) => {
  const response = await page.goto("/event/0000000000000002/management/tenant");
  expect(response?.request().redirectedFrom()?.url()).toMatch(
    /\/event\/0000000000000002\/management\/tenant$/,
  );
  await expect(page).toHaveURL("/event/0000000000000002/management");
  await expect(
    page.getByRole("heading", { name: "イベント管理", exact: true }),
  ).toBeVisible();
});
