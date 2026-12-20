import { expect, type Page, test } from "@playwright/test";
import { MOCK_SERVER_MESSAGE, type MockRouterOverrides } from "@/mocks/router";

type MockOverrides = Pick<
  MockRouterOverrides,
  "getObservationSettingsError" | "updateObservationSettingsError"
>;

const settings = (page: Page) => page.getByRole("region", { name: "観測設定" });
const eventTypeSelect = (page: Page) =>
  settings(page).getByRole("button", { name: /イベント種別/ });
const historyWindowDays = (page: Page) =>
  settings(page).getByRole("spinbutton", { name: "履歴期間（日）" });
const saveButton = (page: Page) =>
  settings(page).getByRole("button", { name: "保存" });
const unsetNotice =
  "イベント種別が未設定です。未設定のイベントは短期として扱われます。会期に合わせて種別を設定してください。";
const details = (page: Page) =>
  page.getByRole("region", { name: "イベント情報" });
const overrideMock = async (page: Page, overrides: MockOverrides) => {
  await page.evaluate((value) => {
    sessionStorage.setItem("msw:overrides", value);
    window.dispatchEvent(new Event("msw:overrides"));
  }, JSON.stringify(overrides));
};

test.beforeEach(async ({ page }) => {
  await page.goto("/event/0000000000000002/management/settings");
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "テストテナント イベント設定",
    }),
  ).toBeVisible();
});

test("イベント設定ページにはイベント情報と観測設定があり、ルート図は出ない", async ({
  page,
}) => {
  await expect(details(page)).toBeVisible();
  await expect(settings(page)).toBeVisible();
  await expect(page.getByTestId(/^rf__node-/)).toHaveCount(0);
});

test("イベント情報の会場名を変えて保存すると、保存した旨が表示される", async ({
  page,
}) => {
  const venue = details(page).getByRole("textbox", { name: "会場名" });
  await venue.fill("Hall B");
  await details(page).getByRole("button", { name: "保存" }).click();

  await expect(details(page).getByRole("status")).toHaveText(
    "イベント情報を保存しました。",
  );
  await expect(venue).toHaveValue("Hall B");
});

test("イベント種別が未設定のイベントでは、種別が未設定と表示され、短期として扱われることと設定を促す文言が出る", async ({
  page,
}) => {
  await expect(eventTypeSelect(page)).toContainText("未設定");
  await expect(historyWindowDays(page)).toHaveValue("30");
  await expect(settings(page)).toContainText(unsetNotice);
  await expect(saveButton(page)).toBeDisabled();
});

test("イベント種別の選択肢は短期と長期で、それぞれに会期で選ぶ基準が添えられている", async ({
  page,
}) => {
  await eventTypeSelect(page).click();

  const options = page.getByRole("option");
  await expect(options).toHaveCount(2);
  await expect(options.nth(0)).toHaveText(/短期.*会期が数日に満たないイベント/);
  await expect(options.nth(1)).toHaveText(
    /長期.*会期が数日以上にわたるイベント（常設施設を含む）/,
  );
});

test("イベント種別と履歴期間を保存すると、保存した旨が表示され未設定の文言が消える", async ({
  page,
}) => {
  await eventTypeSelect(page).click();
  await page.getByRole("option", { name: /長期/ }).click();
  await historyWindowDays(page).fill("14");
  await saveButton(page).click();

  await expect(settings(page).getByRole("status")).toHaveText(
    "観測設定を保存しました。",
  );
  await expect(settings(page)).not.toContainText(unsetNotice);
  await expect(eventTypeSelect(page)).toContainText("長期");
  await expect(historyWindowDays(page)).toHaveValue("14");
});

test("履歴期間が 1 日未満のあいだは保存できない", async ({ page }) => {
  await eventTypeSelect(page).click();
  await page.getByRole("option", { name: /短期/ }).click();
  await historyWindowDays(page).fill("0");

  await expect(saveButton(page)).toBeDisabled();
});

test("観測設定の保存に失敗すると、保存できなかった旨が表示され未設定の文言は残る", async ({
  page,
}) => {
  await overrideMock(page, {
    updateObservationSettingsError: "INTERNAL_SERVER_ERROR",
  });
  await eventTypeSelect(page).click();
  await page.getByRole("option", { name: /長期/ }).click();
  await saveButton(page).click();

  await expect(settings(page).getByRole("alert")).toHaveText(
    "観測設定を保存できませんでした。",
  );
  await expect(page.getByText(MOCK_SERVER_MESSAGE)).toHaveCount(0);
  await expect(settings(page)).toContainText(unsetNotice);
});

test("観測設定の取得に失敗するとエラーと再読み込みボタンが表示される", async ({
  page,
}) => {
  await overrideMock(page, { getObservationSettingsError: true });
  await page.reload();

  const alert = settings(page).getByRole("alert");
  await expect(alert).toContainText("観測設定を取得できませんでした。");
  await expect(alert.getByRole("button", { name: "再読み込み" })).toBeVisible();
  await expect(eventTypeSelect(page)).toHaveCount(0);
});
