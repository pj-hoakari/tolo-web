import type { Locator, Page } from "@playwright/test";
import { type DemoActor, expect, test } from "./demo-actor";
import {
  mockOnlySkipReason,
  remoteBaseURL,
  writableEventId,
  writableSkipReason,
} from "./target";

const sampleEventId = "0000000000000001";
const editPath = `/event/${sampleEventId}/management/graph/edit`;

const panel = (page: Page) => page.getByRole("complementary");
const node = (page: Page, id: string) => page.getByTestId(`rf__node-${id}`);
const edge = (page: Page, id: string) => page.getByTestId(`rf__edge-${id}`);
const pane = (page: Page) => page.locator(".react-flow__pane");
const labelField = (page: Page) =>
  panel(page).getByRole("textbox", { name: "ラベル（日本語）" });

const pressNode = async (
  demo: DemoActor,
  target: Locator,
  options?: { modifiers?: "Shift"[] },
) => {
  const box = await target.boundingBox();
  if (!box) throw new Error("ポイントが画面にありません");
  await demo.clickAt(box.x + 10, box.y + 10, options);
};

const edgeMiddle = (target: Locator, at = 0.5) =>
  target
    .locator(".react-flow__edge-interaction")
    .evaluate((el: SVGPathElement, at) => {
      const point = el.getPointAtLength(el.getTotalLength() * at);
      const matrix = el.getScreenCTM();
      if (!matrix) throw new Error("ルートの位置が分かりません");
      const screen = point.matrixTransform(matrix);
      return { x: screen.x, y: screen.y };
    }, at);

const pressEdge = async (
  demo: DemoActor,
  target: Locator,
  options?: { button?: "left" | "right" },
) => {
  const { x, y } = await edgeMiddle(target);
  await demo.clickAt(x, y, options);
};

const addPointAt = async (
  page: Page,
  demo: DemoActor,
  x: number,
  y: number,
  label: string,
) => {
  const box = await pane(page).boundingBox();
  if (!box) throw new Error("キャンバスがありません");
  await demo.clickAt(box.x + x, box.y + y, { button: "right" });
  await demo.wait(600);
  await demo.press(
    page
      .getByRole("menu", { name: "キャンバスの操作" })
      .getByRole("menuitem", { name: "ポイントを追加", exact: true }),
  );
  await expect(labelField(page)).toBeVisible();
  await demo.type(labelField(page), label);
  await expect(
    page.getByRole("button", { name: `「${label}」のラベルを編集` }),
  ).toBeVisible();
};

const connectTo = async (page: Page, demo: DemoActor, target: string) => {
  await demo.press(panel(page).getByRole("button", { name: /接続先/ }));
  await demo.wait(500);
  await demo.press(
    page
      .getByRole("listbox", { name: "接続先" })
      .getByRole("option", { name: new RegExp(target) }),
  );
  await demo.wait(400);
  await demo.press(
    panel(page).getByRole("button", { name: "このポイントからルートを追加" }),
  );
};

test.describe("ルート図エディタ", () => {
  test.skip(!!remoteBaseURL, mockOnlySkipReason);

  test.beforeEach(async ({ page, demo }) => {
    await page.goto(editPath);
    await expect(node(page, "ph_booth")).toBeVisible();
    await page.mouse.move(720, 460);
    await demo.wait(1500);
  });

  test("1. 地点を追加してルートでつなぐ", async ({ page, demo }) => {
    await addPointAt(page, demo, 880, 240, "案内所");
    await connectTo(page, demo, "展示室B");
    await expect(panel(page)).toContainText("案内所⇌展示室B");
    await demo.wait(1200);

    await addPointAt(page, demo, 880, 380, "休憩所");
    await connectTo(page, demo, "案内所");
    await expect(panel(page)).toContainText("休憩所⇌案内所");
    await page.keyboard.press("Escape");
    await demo.wait(1800);
  });

  test("2. ルートを一方通行にする", async ({ page, demo }) => {
    const route = edge(page, "ph_e2");
    await pressEdge(demo, route, { button: "right" });
    await demo.wait(800);
    await demo.press(
      page.getByRole("menuitem", {
        name: "片側通行にする（エントランスホール → ブースA）",
      }),
    );
    const path = route.locator("path.react-flow__edge-path");
    await expect(path).not.toHaveAttribute("marker-start");
    await demo.wait(1000);

    await pressEdge(demo, route);
    await expect(
      panel(page).getByRole("radio", { name: "片方向 →" }),
    ).toBeChecked();
    await expect(panel(page)).toContainText("エントランスホール→ブースA");
    await demo.wait(1200);

    await demo.press(
      panel(page).getByRole("button", { name: "向きを反転（始点↔終点）" }),
    );
    await expect(panel(page)).toContainText("ブースA→エントランスホール");
    await demo.wait(1800);
  });

  test("3. 地点をグループにまとめる", async ({ page, demo }) => {
    await pressNode(demo, node(page, "ph_booth"));
    await pressNode(demo, node(page, "ph_wall"), { modifiers: ["Shift"] });
    await expect(
      panel(page).getByText("ノード: 2件", { exact: true }),
    ).toBeVisible();
    await demo.wait(800);
    await demo.press(
      panel(page).getByRole("button", {
        name: "選択したポイントをグループ化",
        exact: true,
      }),
    );
    await expect(labelField(page)).toHaveValue(/^グループ/);
    await demo.type(labelField(page), "展示エリア");
    await expect(
      page.locator(".react-flow__node-graphGroup").filter({
        hasText: "展示エリア",
      }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await demo.wait(1800);
  });

  test("4. 保存して公開する", async ({ page, demo }) => {
    await pressNode(demo, node(page, "ph_booth"));
    await demo.type(labelField(page), "物販ブース");
    await expect(node(page, "ph_booth")).toContainText("物販ブース");
    await demo.wait(800);

    await demo.press(page.getByRole("button", { name: "保存", exact: true }));
    await expect(page.getByRole("status")).toHaveText("保存しました");
    await demo.wait(1500);
    await expect(page.getByRole("status")).toHaveText("未公開の変更があります");

    await demo.press(page.getByRole("button", { name: "公開", exact: true }));
    await demo.wait(900);
    await demo.press(
      page
        .getByRole("alertdialog")
        .getByRole("button", { name: "公開", exact: true }),
    );
    await expect(page.getByRole("status")).toHaveText("公開しました");
    await expect(
      page.getByRole("button", { name: "公開", exact: true }),
    ).toBeDisabled();
    await demo.wait(1800);
  });
});

test.describe("観測点と観測設定", () => {
  test.skip(!writableEventId, writableSkipReason);

  const graphPath = `/event/${writableEventId}/management/graph`;
  const settingsPath = `/event/${writableEventId}/management/settings`;
  const settings = (page: Page) =>
    page.getByRole("region", { name: "観測設定" });

  test.beforeEach(async ({ page, demo }) => {
    await page.goto(graphPath);
    await expect(
      page.getByRole("heading", { level: 2, name: /ルート図$/ }),
    ).toBeVisible();
    await expect(page.getByTestId(/^rf__node-/).first()).toBeVisible();
    await page.mouse.move(720, 460);
    await demo.wait(1500);
  });

  test("5. 地点とルートに観測点を紐づける", async ({ page, demo }) => {
    const point = page
      .locator(".react-flow__node-graph")
      .filter({ hasNotText: /^外部/ })
      .first();
    await point.scrollIntoViewIfNeeded();
    const box = await point.boundingBox();
    if (!box) throw new Error("ポイントが画面にありません");
    await demo.glide(box.x + box.width / 2, box.y + box.height / 2, 700);
    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(0, -120);
      await demo.wait(80);
    }
    await demo.wait(800);

    const observationPoints = panel(page).getByRole("group", {
      name: "観測点",
    });
    const linkFirstFree = async () => {
      const value = await observationPoints
        .getByRole("checkbox", { checked: false, disabled: false })
        .first()
        .getAttribute("value");
      const row = observationPoints
        .locator("label")
        .filter({ has: page.locator(`input[value="${value}"]`) });
      await demo.press(row);
      await expect(row.getByRole("checkbox")).toBeChecked();
    };

    await pressNode(demo, point);
    await expect(panel(page).getByRole("code")).toBeVisible();
    await demo.wait(800);
    await linkFirstFree();
    await expect(panel(page)).toContainText(/観測点（[1-9]/);
    await demo.wait(1500);

    const area = await pane(page).boundingBox();
    if (!area) throw new Error("キャンバスがありません");
    const routes = await page.locator(".react-flow__edge").all();
    let route: { x: number; y: number } | undefined;
    for (const candidate of routes) {
      const { x, y } = await edgeMiddle(candidate);
      const inside =
        x > area.x + 40 &&
        x < area.x + area.width - 220 &&
        y > area.y + 40 &&
        y < area.y + area.height - 40;
      if (inside) {
        route = { x, y };
        break;
      }
    }
    if (!route) throw new Error("画面の中にルートがありません");
    await demo.clickAt(route.x, route.y);
    await expect(
      panel(page).getByText("ルート", { exact: true }),
    ).toBeVisible();
    await demo.wait(800);
    await linkFirstFree();
    await expect(panel(page)).toContainText(/観測点（[1-9]/);
    await demo.wait(1800);
  });

  test("6. 観測設定を保存する", async ({ page, demo }) => {
    await page.goto(settingsPath);
    await expect(settings(page)).toBeVisible();
    await demo.press(
      settings(page).getByRole("button", { name: /イベント種別/ }),
    );
    await demo.wait(900);
    await demo.press(page.getByRole("option", { name: /長期/ }));
    await expect(
      settings(page).getByRole("button", { name: /イベント種別/ }),
    ).toContainText("長期");
    await demo.wait(600);

    await demo.type(
      settings(page).getByRole("spinbutton", { name: "履歴期間（日）" }),
      "14",
    );
    await demo.wait(600);

    const proposals = settings(page).getByRole("switch", {
      name: /通行制限の提案/,
    });
    if (await proposals.isChecked()) await demo.hover(proposals, 600);
    else await demo.press(proposals);
    await expect(proposals).toBeChecked();
    await demo.wait(900);

    await demo.press(settings(page).getByRole("button", { name: "保存" }));
    await expect(settings(page).getByRole("status")).toHaveText(
      "観測設定を保存しました。",
    );
    await demo.wait(1800);
  });

  test("7. 信頼度を見ながらルートに観測点を紐づける", async ({
    page,
    demo,
  }) => {
    test.skip(!!remoteBaseURL, mockOnlySkipReason);
    const hub = node(page, "n_5a1c0e03");
    await hub.scrollIntoViewIfNeeded();
    const box = await hub.boundingBox();
    if (!box) throw new Error("ポイントが画面にありません");
    await demo.glide(box.x + box.width / 2, box.y + box.height / 2, 700);
    for (let i = 0; i < 9; i++) {
      await page.mouse.wheel(0, -120);
      await demo.wait(80);
    }
    await demo.wait(1200);

    const summary = panel(page).getByText(/^観測点のあるルート:/);
    await demo.hover(summary, 1200);

    const observationPoints = panel(page).getByRole("group", {
      name: "観測点",
    });
    const linkRoute = async (id: string, at: number, preview: RegExp) => {
      const { x, y } = await edgeMiddle(edge(page, id), at);
      await demo.clickAt(x, y);
      await expect(panel(page)).toContainText(preview);
      await demo.hover(panel(page).getByText(preview), 1800);
      const value = await observationPoints
        .getByRole("checkbox", { checked: false, disabled: false })
        .first()
        .getAttribute("value");
      const row = observationPoints
        .locator("label")
        .filter({ has: page.locator(`input[value="${value}"]`) });
      await demo.press(row);
      await expect(row.getByRole("checkbox")).toBeChecked();
      await expect(panel(page)).toContainText(
        "このルートには観測点があります。",
      );
      await demo.wait(1500);
    };

    await linkRoute("e_5a1c0e13", 0.5, /廊下: 50% → 67%/);
    await linkRoute("e_5a1c0e23", 0.15, /階段: 67% → 83%/);

    await pressNode(demo, hub);
    await expect(panel(page)).toContainText(
      "つながるルート 3 本のうち 2 本を観測しています（83%）。",
    );
    await demo.wait(2000);
  });
});
