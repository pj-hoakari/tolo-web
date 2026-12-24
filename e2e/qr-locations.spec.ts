import { expect, type Page, test } from "@playwright/test";
import { PLACEHOLDER_GRAPH } from "@/features/graph/placeholderGraph";
import { withObservationPointPlacements } from "@/features/tenant/management/graph/utils/observationPoints";
import { MOCK_SERVER_MESSAGE, type MockRouterOverrides } from "@/mocks/router";
import { waitForGraphLayout } from "./graph-layout-helpers";

const event = "/event/0000000000000002/management";
const row = (page: Page, name: string) =>
  page.getByRole("main").getByRole("listitem").filter({ hasText: name });
const dialog = (page: Page) => page.getByRole("dialog");
const nameField = (page: Page) =>
  dialog(page).getByRole("textbox", { name: "名前" });
const kindField = (page: Page) =>
  dialog(page).getByRole("textbox", { name: "種類" });
const place = (page: Page) =>
  dialog(page).getByRole("combobox", { name: "場所（ポイントまたはルート）" });
const add = (page: Page) =>
  page.getByRole("button", { name: "QR 設置箇所を追加" });
const save = (page: Page) =>
  dialog(page).getByRole("button", { name: "保存", exact: true });
const unpublished = (page: Page) =>
  page.getByRole("status").filter({ hasText: "未公開の変更があります" });
const choosePlace = async (page: Page, name: string) => {
  await place(page).fill(name);
  await page.getByRole("option", { name, exact: true }).click();
};
const overrideMock = async (page: Page, overrides: MockRouterOverrides) => {
  await page.evaluate((value) => {
    sessionStorage.setItem("msw:overrides", value);
    window.dispatchEvent(new Event("msw:overrides"));
  }, JSON.stringify(overrides));
};
const showCode = (page: Page) =>
  row(page, "正面の掲示").getByRole("button", { name: "QR コードを表示" });
const publishedLocation: MockRouterOverrides = {
  qrLocations: [
    {
      qrLocationId: "qr-front",
      name: "正面の掲示",
      kind: "展示",
      element: { kind: "node", id: "ph_booth" },
    },
  ],
};
const graphWithCameraOnBooth = withObservationPointPlacements(
  PLACEHOLDER_GRAPH,
  new Map([["a1b2c3d4e5f60718", { kind: "node", id: "ph_booth" }]]),
);

test("イベント管理から開き、QR 設置箇所を追加、編集、削除できる", async ({
  page,
}) => {
  await page.goto(event);
  await page.getByRole("link", { name: "QR 設置箇所の管理" }).click();
  await expect(page).toHaveURL(`${event}/qr-locations`);
  await expect(page.getByText("QR 設置箇所はまだありません。")).toBeVisible();
  await expect(unpublished(page)).toHaveCount(0);

  await add(page).click();
  await expect(save(page)).toBeDisabled();
  await nameField(page).fill("正面の掲示");
  await kindField(page).fill("展示");
  await choosePlace(page, "ブースA（1F）");
  await save(page).click();

  await expect(dialog(page)).toHaveCount(0);
  await expect(row(page, "正面の掲示")).toContainText("種類: 展示");
  await expect(row(page, "正面の掲示")).toContainText("場所: ブースA（1F）");
  await expect(unpublished(page)).toBeVisible();
  await expect(
    unpublished(page).getByRole("link", { name: "ルート図を編集" }),
  ).toHaveAttribute("href", `${event}/graph/edit`);

  await row(page, "正面の掲示").getByRole("button", { name: "編集" }).click();
  await expect(nameField(page)).toHaveValue("正面の掲示");
  await nameField(page).fill("階段の掲示");
  await choosePlace(page, "1F 階段（1F） ⇌ 2F 階段（2F）");
  await save(page).click();

  await expect(row(page, "階段の掲示")).toContainText(
    "場所: 1F 階段（1F） ⇌ 2F 階段（2F）",
  );
  await expect(row(page, "正面の掲示")).toHaveCount(0);

  await row(page, "階段の掲示").getByRole("button", { name: "削除" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("別の QR コードになります");
  await confirm.getByRole("button", { name: "削除する" }).click();

  await expect(confirm).toHaveCount(0);
  await expect(page.getByText("QR 設置箇所はまだありません。")).toBeVisible();
});

test("観測点がある場所は、理由を示して選べない", async ({ page }) => {
  await page.goto(`${event}/qr-locations`);
  await expect(add(page)).toBeVisible();
  await overrideMock(page, { graph: graphWithCameraOnBooth });
  await page.reload();

  await add(page).click();
  await place(page).press("ArrowDown");
  const observed = page
    .getByRole("option")
    .filter({ hasText: "観測点があるため選べません" });
  await expect(observed).toHaveCount(1);
  await expect(observed).toContainText("ブースA（1F）");
  await expect(observed).toBeDisabled();
});

test("保存をサーバーに断られたら、理由と場所を示し、入力を残す", async ({
  page,
}) => {
  await page.goto(`${event}/qr-locations`);
  await add(page).click();
  await nameField(page).fill("正面の掲示");
  await kindField(page).fill("展示");
  await choosePlace(page, "ブースA（1F）");
  await overrideMock(page, { graph: graphWithCameraOnBooth });
  await save(page).click();

  await expect(dialog(page).getByRole("alert")).toHaveText(
    "「ブースA（1F）」には観測点があるため、QR 設置箇所にできません。別の場所を選んで、もう一度保存してください。",
  );
  await expect(page.getByText(MOCK_SERVER_MESSAGE)).toHaveCount(0);
  await expect(nameField(page)).toHaveValue("正面の掲示");
  await expect(kindField(page)).toHaveValue("展示");
  await expect(place(page)).toHaveValue("ブースA（1F）");

  await choosePlace(page, "壁展示（1F）");
  await save(page).click();
  await expect(row(page, "正面の掲示")).toContainText("場所: 壁展示（1F）");
});

test("ルート図にポイントがなければ、先に作るよう案内する", async ({ page }) => {
  await page.goto(`${event}/qr-locations`);
  await expect(add(page)).toBeVisible();
  await overrideMock(page, {
    graph: { nodes: [], edges: [] },
    graphMeta: null,
  });
  await page.reload();

  await expect(
    page.getByText("先にルート図でポイントを作成してください。"),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "ルート図を編集" }),
  ).toBeVisible();
  await expect(add(page)).toHaveCount(0);
});

test("場所は名前や階で絞り込め、一致しなければその旨を示す", async ({
  page,
}) => {
  await page.goto(`${event}/qr-locations`);
  await add(page).click();
  await nameField(page).fill("正面の掲示");
  await kindField(page).fill("展示");
  await place(page).fill("２ｆ 階段");
  await expect(page.getByRole("option").first()).toHaveText("2F 階段（2F）");
  for (const option of await page.getByRole("option").all())
    await expect(option).toContainText("2F 階段");

  await place(page).fill("存在しない場所");
  await expect(page.getByText("一致する場所がありません。")).toBeVisible();
  await place(page).press("Tab");
  await expect(place(page)).toHaveValue("");
  await expect(save(page)).toBeDisabled();
});

test("ルート図からポイントとルートを選んで登録できる", async ({ page }) => {
  await page.goto(`${event}/qr-locations`);
  await add(page).click();
  await nameField(page).fill("正面の掲示");
  await kindField(page).fill("展示");

  const picker = page.getByRole("dialog", { name: "ルート図から場所を選ぶ" });
  const open = page.getByRole("button", { name: "ルート図から選ぶ" });
  const confirm = picker.getByRole("button", { name: "この場所にする" });
  await open.click();
  await expect(confirm).toBeDisabled();
  await waitForGraphLayout(page);
  await picker.locator('.react-flow__node[data-id="ph_booth"]').click();
  await expect(picker.getByRole("status")).toHaveText("場所: ブースA（1F）");
  await confirm.click();
  await expect(picker).toHaveCount(0);
  await expect(nameField(page)).toHaveValue("正面の掲示");
  await expect(place(page)).toHaveValue("ブースA（1F）");
  await save(page).click();
  await expect(row(page, "正面の掲示")).toContainText("場所: ブースA（1F）");

  await row(page, "正面の掲示").getByRole("button", { name: "編集" }).click();
  await open.click();
  await expect(picker.getByRole("status")).toHaveText("場所: ブースA（1F）");
  await waitForGraphLayout(page);
  await picker.locator('.react-flow__edge[data-id="ph_e8"]').press("Enter");
  await expect(picker.getByRole("status")).toHaveText(
    "場所: 1F 階段（1F） ⇌ 2F 階段（2F）",
  );
  await picker.getByRole("button", { name: "キャンセル" }).click();
  await expect(place(page)).toHaveValue("ブースA（1F）");

  await open.click();
  await waitForGraphLayout(page);
  await picker.locator('.react-flow__edge[data-id="ph_e8"]').press("Enter");
  await confirm.click();
  await expect(place(page)).toHaveValue("1F 階段（1F） ⇌ 2F 階段（2F）");
  await save(page).click();
  await expect(row(page, "正面の掲示")).toContainText(
    "場所: 1F 階段（1F） ⇌ 2F 階段（2F）",
  );
});

test("ルート図でも、観測点がある場所は理由を示して選べない", async ({
  page,
}) => {
  await page.goto(`${event}/qr-locations`);
  await expect(add(page)).toBeVisible();
  await overrideMock(page, { graph: graphWithCameraOnBooth });
  await page.reload();
  await add(page).click();
  await page.getByRole("button", { name: "ルート図から選ぶ" }).click();

  const picker = page.getByRole("dialog", { name: "ルート図から場所を選ぶ" });
  await waitForGraphLayout(page);
  await picker.locator('.react-flow__node[data-id="ph_booth"]').click();
  await expect(picker.getByRole("status")).toContainText(
    "観測点があるため選べません",
  );
  await expect(
    picker.getByRole("button", { name: "この場所にする" }),
  ).toBeDisabled();
});

test("公開した QR 設置箇所の QR コードと URL を取得し、その URL からゲストページを開ける", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${event}/qr-locations`);
  await add(page).click();
  await nameField(page).fill("正面の掲示");
  await kindField(page).fill("展示");
  await choosePlace(page, "ブースA（1F）");
  await save(page).click();
  await expect(row(page, "正面の掲示")).toContainText(
    "QR コード: 公開すると表示されます",
  );
  await expect(showCode(page)).toHaveCount(0);

  await unpublished(page).getByRole("link", { name: "ルート図を編集" }).click();
  await page.getByRole("button", { name: "公開", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "公開", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("公開しました");
  await page.goBack();

  await showCode(page).click();
  await expect(
    page.getByRole("dialog", { name: "「正面の掲示」の QR コード" }),
  ).toBeVisible();
  await expect(
    dialog(page).getByRole("img", { name: "ゲストページの QR コード" }),
  ).toBeVisible();
  const url = new URL("/event/0000000000000002/guest/qr-location-1", page.url())
    .href;
  await expect(
    dialog(page).getByRole("textbox", { name: "発行 URL" }),
  ).toHaveValue(url);
  await dialog(page).getByRole("button", { name: "URL をコピー" }).click();
  await expect(
    dialog(page).getByRole("button", { name: "コピーしました" }),
  ).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);

  await page.goto(url);
  await expect(
    page.getByRole("heading", { level: 2, name: "案内マップ" }),
  ).toBeVisible();
});

test("公開した内容の反映を待っている間は、その旨を示す", async ({ page }) => {
  await page.goto(`${event}/qr-locations`);
  await expect(add(page)).toBeVisible();
  await overrideMock(page, { ...publishedLocation, issuedQrLocationIds: [] });
  await page.reload();

  await expect(row(page, "正面の掲示")).toContainText(
    "QR コード: 公開した内容の反映を待っています。",
  );
  await expect(showCode(page)).toHaveCount(0);
});

test("QR コードの取得に失敗しても QR 設置箇所を示し、再試行できる", async ({
  page,
}) => {
  await page.goto(`${event}/qr-locations`);
  await expect(add(page)).toBeVisible();
  await overrideMock(page, { ...publishedLocation, listIssuedUrlsError: true });
  await page.reload();

  const alert = page
    .getByRole("alert")
    .filter({ hasText: "QR コードと URL の取得に失敗しました" });
  await expect(alert).toBeVisible();
  await expect(row(page, "正面の掲示")).toContainText("場所: ブースA（1F）");
  await expect(showCode(page)).toHaveCount(0);

  await overrideMock(page, publishedLocation);
  await alert.getByRole("button", { name: "再試行" }).click();
  await expect(showCode(page)).toBeVisible();
  await expect(alert).toHaveCount(0);
});
