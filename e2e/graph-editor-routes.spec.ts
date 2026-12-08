import { expect, type Page, test } from "@playwright/test";
import { tabTo } from "./keyboard-helpers";

test.use({ viewport: { width: 1600, height: 1000 } });

const panel = (page: Page) => page.getByRole("complementary");
const booth = (page: Page) => page.getByTestId("rf__node-ph_booth");
const routeToBooth = (page: Page) => page.getByTestId("rf__edge-ph_e2");
const routeFromEntrance = (page: Page) => page.getByTestId("rf__edge-ph_e1");

test.beforeEach(async ({ page }) => {
  await page.goto("/event/test/management/graph/edit");
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "0123456789abcdef ルート図編集",
    }),
  ).toBeVisible();
  await expect(booth(page)).toBeVisible();
});

test("キーボードで追加した地点をブースAに接続し、その経路を片方向にできる", async ({
  page,
}) => {
  const properties = panel(page);
  await tabTo(page, page.getByRole("button", { name: "ポイントを追加" }));
  await page.keyboard.press("Enter");
  const label = properties.getByRole("textbox", { name: "ラベル（日本語）" });
  await expect(label).toHaveValue("ポイント 12");
  await tabTo(page, label);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText("案内所");
  await expect(
    page.getByRole("button", { name: "「案内所」のラベルを編集" }),
  ).toBeVisible();

  await tabTo(page, properties.getByRole("button", { name: /接続先/ }));
  await page.keyboard.press("Enter");
  const destinations = page.getByRole("listbox", { name: "接続先" });
  const destination = destinations.getByRole("option", { name: /ブースA/ });
  await expect(destination).toBeVisible();
  await page.keyboard.press("Home");
  const count = await destinations.getByRole("option").count();
  const focused = destination.and(page.locator(":focus"));
  for (let step = 0; step < count && !(await focused.count()); step++) {
    await page.keyboard.press("ArrowDown");
  }
  await expect(destination).toBeFocused();
  await page.keyboard.press("Enter");

  const addRoute = properties.getByRole("button", {
    name: "このポイントからルートを追加",
  });
  await expect(addRoute).toBeEnabled();
  await tabTo(page, addRoute);
  await page.keyboard.press("Enter");
  await expect(properties).toContainText("案内所⇌ブースA");
  const routeId = properties.getByRole("code");
  await expect(routeId).toHaveText(/^e_/);
  const edge = page
    .getByTestId(`rf__edge-${await routeId.textContent()}`)
    .locator("path.react-flow__edge-path");
  await expect(edge).toHaveAttribute("marker-start", /^url\(/);

  const both = properties.getByRole("radio", { name: "両通行可 ⇌" });
  await tabTo(page, both);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(
    properties.getByRole("radio", { name: "片方向 →" }),
  ).toBeChecked();
  await expect(properties).toContainText("案内所→ブースA");
  await expect(edge).not.toHaveAttribute("marker-start");
  await expect(edge).toHaveAttribute("marker-end", /^url\(/);
});

test("ルートの操作メニューで片側通行にするとプロパティの方向が片方向になる", async ({
  page,
}) => {
  await routeToBooth(page).click({ button: "right", force: true });
  await page
    .getByRole("menuitem", {
      name: "片側通行にする（エントランスホール → ブースA）",
    })
    .click();

  await routeToBooth(page).click({ force: true });
  await expect(
    panel(page).getByRole("radio", { name: "片方向 →" }),
  ).toBeChecked();
});

test("ルートの操作メニューからルートを削除するとそのルートが消える", async ({
  page,
}) => {
  await routeToBooth(page).click({ button: "right", force: true });
  await page.getByRole("menuitem", { name: "このルートを削除" }).click();

  await expect(routeToBooth(page)).toHaveCount(0);
  await expect(booth(page)).toBeVisible();
});

test("ルートを選んで Delete キーを押すとそのルートが消える", async ({
  page,
}) => {
  await routeToBooth(page).click({ force: true });
  await expect(panel(page).getByRole("code")).toHaveText("ph_e2");

  await page.keyboard.press("Delete");

  await expect(routeToBooth(page)).toHaveCount(0);
  await expect(booth(page)).toBeVisible();
});

for (const { via, reverse } of [
  {
    via: "プロパティのボタン",
    reverse: (page: Page) =>
      panel(page)
        .getByRole("button", { name: "向きを反転（始点↔終点）" })
        .click(),
  },
  {
    via: "右クリックの操作メニュー",
    reverse: async (page: Page) => {
      await routeFromEntrance(page).click({ button: "right", force: true });
      await page
        .getByRole("menuitem", {
          name: "向きを反転（エントランスホール → 入口）",
        })
        .click();
    },
  },
]) {
  test(`片方向のルートの向きを${via}で反転すると始点と終点が入れ替わる`, async ({
    page,
  }) => {
    await routeFromEntrance(page).click({ force: true });
    await expect(panel(page)).toContainText("入口→エントランスホール");

    await reverse(page);

    await expect(panel(page)).toContainText("エントランスホール→入口");
  });
}

test("両通行のルートでは向きを反転できない", async ({ page }) => {
  await routeToBooth(page).click({ force: true });

  await expect(
    panel(page).getByRole("button", { name: "向きを反転（始点↔終点）" }),
  ).toBeDisabled();
});

test("プロパティで方向を両通行にするとルートの両端に矢印が付く", async ({
  page,
}) => {
  const path = routeFromEntrance(page).locator("path.react-flow__edge-path");
  await expect(path).not.toHaveAttribute("marker-start");
  await routeFromEntrance(page).click({ force: true });

  await panel(page).getByRole("radio", { name: "両通行可 ⇌" }).click();

  await expect(path).toHaveAttribute("marker-start", /^url\(/);
});

test("ルートの操作メニューで両方向通行にするとプロパティの方向が両通行になる", async ({
  page,
}) => {
  await routeFromEntrance(page).click({ button: "right", force: true });
  await page.getByRole("menuitem", { name: "両方向通行にする" }).click();

  const path = routeFromEntrance(page).locator("path.react-flow__edge-path");
  await expect(path).toHaveAttribute("marker-start", /^url\(/);
  // SVG グループの矩形中心は曲線上とは限らないため、実際の線上をクリックする。
  const point = await path.evaluate((element: SVGPathElement) => {
    const local = element.getPointAtLength(element.getTotalLength() / 2);
    const matrix = element.getScreenCTM();
    if (!matrix) throw new Error("route has no screen transform");
    const screen = new DOMPoint(local.x, local.y).matrixTransform(matrix);
    return { x: screen.x, y: screen.y };
  });
  await page.mouse.click(point.x, point.y);
  await expect(
    panel(page).getByRole("radio", { name: "両通行可 ⇌" }),
  ).toBeChecked();
});
