import { expect, type Page, test } from "@playwright/test";
import { sampleEdgeDevicesWire } from "@/mocks/fixtures/edges";
import type { MockRouterOverrides } from "@/mocks/router";

const main = (page: Page) => page.getByRole("main");
const step = (page: Page, name: string) =>
  expect(
    main(page).getByRole("heading", { level: 3, name, exact: true }),
  ).toBeVisible();
const press = (page: Page, name: string | RegExp) =>
  main(page)
    .getByRole("button", { name, exact: typeof name === "string" })
    .click();
const fill = (page: Page, label: string, name: string) =>
  main(page).getByRole("textbox", { name: label }).fill(name);
const query = (page: Page, key: string) =>
  new URL(page.url()).searchParams.get(key) ?? "";
const overrideMock = async (page: Page, overrides: MockRouterOverrides) => {
  await page.evaluate((value) => {
    sessionStorage.setItem("msw:overrides", value);
    window.dispatchEvent(new Event("msw:overrides"));
  }, JSON.stringify(overrides));
};
const [pageDevice] = sampleEdgeDevicesWire;

test.beforeEach(async ({ page }) => {
  await page.goto("/event/test/observation");
  await main(page).getByRole("link", { name: "セットアップ" }).click();
  await step(page, "使う機材");
});

test("スマホ・PC は、名前を付けて QR コードを開き、接続と観測点を確認して完了する", async ({
  page,
}) => {
  await press(page, /^スマホ・PC/);
  await step(page, "人数を数える端末");
  await expect(main(page).getByRole("button", { name: "次へ" })).toBeDisabled();
  await fill(page, "端末の名前", "受付ページ");
  await press(page, "次へ");

  await step(page, "人数を数える");
  await expect(
    main(page).getByRole("heading", { name: "人数を数える", exact: true }),
  ).toBeFocused();
  await expect(main(page).getByRole("img")).toHaveCount(0);
  await press(page, /^別の端末/);
  await expect(
    main(page).getByRole("img", { name: "観測ページの QR コード" }),
  ).toBeVisible();
  await expect(main(page)).toContainText("接続待ち");

  const registered = {
    ...pageDevice,
    edgeDeviceId: query(page, "page"),
    name: "受付ページ",
    online: true,
    observationPoints: [],
  };
  await overrideMock(page, { devices: [registered] });
  await expect(main(page)).toContainText("観測点待ち");
  await expect(main(page).getByRole("img")).toHaveCount(0);

  await overrideMock(page, {
    devices: [
      {
        ...registered,
        observationPoints: [
          { observationPointId: "a1b2c3d4e5f60718", name: "入口" },
        ],
      },
    ],
  });
  await expect(main(page)).toContainText("観測点: 入口");
  await press(page, "次へ");
  await step(page, "完了");
  await expect(
    main(page).getByRole("link", { name: "ルート図に紐づける" }),
  ).toHaveAttribute("href", "/event/test/management/graph");
});

test("ESP カメラは、端末、カメラ、Wi-Fi、映像の受け取りの順に進み、許可して戻ると人数を数える画面になる", async ({
  page,
}) => {
  await press(page, /^ESP カメラ/);
  await press(page, pageDevice.name);
  await press(page, "新しいカメラ");
  await fill(page, "カメラの名前", "監視カメラ");
  await press(page, "次へ");

  await step(page, "Wi-Fi 設定");
  await press(page, "書き込む");
  await expect(page.getByRole("dialog")).toContainText("監視カメラ");
  await page.keyboard.press("Escape");
  await overrideMock(page, {
    devices: [
      { ...pageDevice, online: false },
      {
        ...pageDevice,
        edgeDeviceId: query(page, "camera"),
        name: "監視カメラ",
        kind: "camera",
        online: null,
        lastHeartbeatAt: null,
        observationPoints: [],
        authorizationState: "active",
      },
    ],
  });
  await expect(main(page)).toContainText("設定済み");
  await press(page, "次へ");

  await step(page, "映像の受け取り");
  const allow = main(page).getByRole("link", { name: "許可する" });
  const href = new URL((await allow.getAttribute("href")) ?? "", page.url());
  const current = new URL(page.url());
  expect(href.searchParams.get("return")).toBe(
    current.pathname + current.search,
  );

  await page.goto(`${page.url()}&cameraConnection=failed`);
  await step(page, "映像の受け取り");
  await expect(main(page).getByRole("alert")).toHaveText(
    "許可できませんでした。もう一度お試しください。",
  );
  await page.goto(
    page
      .url()
      .replace("cameraConnection=failed", "cameraConnection=authorized"),
  );
  await step(page, "人数を数える");
});

test("ブラウザの戻るで前の画面へ戻り、登録済みの端末を二重に登録しない", async ({
  page,
}) => {
  await press(page, /^スマホ・PC/);
  await fill(page, "端末の名前", "受付ページ");
  await press(page, "次へ");
  await step(page, "人数を数える");
  await page.goBack();
  await step(page, "人数を数える端末");
  await page.goBack();
  await step(page, "使う機材");
  await page.goForward();
  await page.goForward();
  await step(page, "人数を数える");
  await press(page, "戻る");
  await press(page, "受付ページ");
  await press(page, "あとで");
  await main(page).getByRole("link", { name: "デバイス一覧" }).click();
  await expect(main(page)).toContainText("観測デバイス（6）");
});

test("登録に失敗すると理由が表示され、入力は残る", async ({ page }) => {
  await overrideMock(page, { registerEdgeDeviceError: "BAD_REQUEST" });
  await press(page, /^スマホ・PC/);
  await fill(page, "端末の名前", "受付ページ");
  await press(page, "次へ");
  await expect(main(page).getByRole("alert")).toHaveText(
    "デバイス名を確認してください。",
  );
  await expect(
    main(page).getByRole("textbox", { name: "端末の名前" }),
  ).toHaveValue("受付ページ");
});

test("セットアップに使った端末で、そのまま観測ページを開ける", async ({
  page,
}) => {
  await press(page, /^スマホ・PC/);
  await fill(page, "端末の名前", "受付ページ");
  await press(page, "次へ");
  await step(page, "人数を数える");
  const id = query(page, "page");
  await main(page)
    .getByRole("link", { name: /^この端末/ })
    .click();
  await expect(page).toHaveURL(`/event/test/observation/${id}`);
  await expect(
    page.getByRole("heading", { level: 2, name: "テストテナント 観測ページ" }),
  ).toBeVisible();
});
