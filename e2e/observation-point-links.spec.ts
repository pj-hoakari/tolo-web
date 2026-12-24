import { expect, type Page, test } from "@playwright/test";
import { PLACEHOLDER_GRAPH } from "@/features/graph/placeholderGraph";
import { isPointNode } from "@/features/tenant/management/graph/type";
import { MOCK_SERVER_MESSAGE, type MockRouterOverrides } from "@/mocks/router";

type MockOverrides = Pick<
  MockRouterOverrides,
  "devicesError" | "graph" | "qrLocations" | "saveGraphError"
>;

const graphPath = "/event/test/management/graph";
const pointA = "入口";
const pointB = "ブース前";
const offlinePointId = "0f1e2d3c4b5a6978";
const panel = (page: Page) => page.getByRole("complementary");
const booth = (page: Page) => page.getByTestId("rf__node-ph_booth");
const wall = (page: Page) => page.getByTestId("rf__node-ph_wall");
const route = (page: Page) => page.getByTestId("rf__edge-ph_e2");
const checkbox = (page: Page, name: string) =>
  panel(page).getByRole("checkbox", { name });
const row = (page: Page, name: string) =>
  panel(page)
    .getByRole("group", { name: "観測点" })
    .locator("label")
    .filter({ hasText: name });
const status = (page: Page) => page.getByRole("status");
const alert = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "観測点" });
const save = (page: Page) =>
  page.getByRole("button", { name: "保存", exact: true }).click();
const overrideMock = async (page: Page, overrides: MockOverrides) => {
  await page.evaluate((value) => {
    sessionStorage.setItem("msw:overrides", value);
    window.dispatchEvent(new Event("msw:overrides"));
  }, JSON.stringify(overrides));
};
const graphWithOfflineLink = {
  ...PLACEHOLDER_GRAPH,
  nodes: PLACEHOLDER_GRAPH.nodes.map((node) =>
    isPointNode(node) && node.id === "ph_booth"
      ? {
          ...node,
          data: { ...node.data, observationPointIds: [offlinePointId] },
        }
      : node,
  ),
};

test.beforeEach(async ({ page }) => {
  await page.goto(graphPath);
  await expect(booth(page)).toBeVisible();
});

test("ポイントとルートの紐づけを保存すると、開き直しても残り、未公開の変更として編集ページから公開できる", async ({
  page,
}) => {
  await booth(page).click();
  await row(page, pointA).click();
  await route(page).click({ force: true });
  await row(page, pointB).click();
  const request = page.waitForRequest("**/rpc/graph/saveObservationPointLinks");
  await save(page);

  expect((await request).postDataJSON().json).toEqual({
    eventId: "test",
    links: [
      {
        observationPointId: "a1b2c3d4e5f60718",
        element: { kind: "node", id: "ph_booth" },
      },
      {
        observationPointId: "b2c3d4e5f6071829",
        element: { kind: "edge", id: "ph_e2" },
      },
    ],
  });
  await expect(status(page)).toHaveText("保存しました");
  await expect(status(page)).toHaveText("未公開の変更があります");

  await page.getByRole("link", { name: "ルート図を編集" }).click();
  await expect(status(page)).toHaveText("未公開の変更があります");
  await expect(
    page.getByRole("button", { name: "公開", exact: true }),
  ).toBeEnabled();

  await page.goto(graphPath);
  await booth(page).click();
  await expect(checkbox(page, pointA)).toBeChecked();
  await expect(checkbox(page, pointB)).toBeDisabled();
  await route(page).click({ force: true });
  await expect(checkbox(page, pointB)).toBeChecked();
});

test("保存済みの観測点は紐づけ先の名前を示して他の要素では選べず、外して付け替えて保存できる", async ({
  page,
}) => {
  await booth(page).click();
  await row(page, pointA).click();
  await save(page);
  await expect(status(page)).toHaveText("保存しました");
  await page.reload();

  await wall(page).click();
  await expect(checkbox(page, `${pointA} 「ブースA」で使用中`)).toBeDisabled();

  await booth(page).click();
  await row(page, pointA).click();
  await wall(page).click();
  await row(page, pointA).click();
  await save(page);
  await expect(status(page)).toHaveText("保存しました");
  await page.reload();

  await wall(page).click();
  await expect(checkbox(page, pointA)).toBeChecked();
  await booth(page).click();
  await expect(checkbox(page, pointA)).toBeDisabled();
});

test("QR 設置箇所がある要素への紐づけは理由と要素名を示して弾き、編集を残して付け替えれば保存できる", async ({
  page,
}) => {
  await overrideMock(page, {
    qrLocations: [
      {
        qrLocationId: "qr-1",
        name: "ブースの掲示",
        kind: "展示",
        element: { kind: "node", id: "ph_booth" },
      },
    ],
  });
  await route(page).click({ force: true });
  await row(page, pointB).click();
  await booth(page).click();
  await row(page, pointA).click();
  await save(page);

  await expect(alert(page)).toHaveText(
    "「ブースA」には QR 設置箇所があるため、観測点を紐づけられません。観測点の紐づけを外すか、別のポイントまたはルートに変えて、もう一度保存してください。",
  );
  await expect(page.getByText(MOCK_SERVER_MESSAGE)).toHaveCount(0);
  await expect(checkbox(page, pointA)).toBeChecked();

  await row(page, pointA).click();
  await save(page);
  await expect(status(page)).toHaveText("保存しました");
  await expect(alert(page)).toHaveCount(0);
  await page.reload();

  await route(page).click({ force: true });
  await expect(checkbox(page, pointB)).toBeChecked();
  await expect(checkbox(page, pointA)).toBeEnabled();
});

test("オフラインの観測点の紐づけは表示され、ほかの紐づけを保存しても送り直されない", async ({
  page,
}) => {
  await overrideMock(page, { graph: graphWithOfflineLink });
  await page.reload();
  await booth(page).click();
  await expect(checkbox(page, offlinePointId)).toBeChecked();
  await expect(row(page, offlinePointId)).toContainText("オフライン");

  await wall(page).click();
  await row(page, pointA).click();
  const request = page.waitForRequest("**/rpc/graph/saveObservationPointLinks");
  await save(page);
  expect((await request).postDataJSON().json.links).toHaveLength(1);
  await expect(status(page)).toHaveText("保存しました");
  await page.reload();

  await booth(page).click();
  await expect(checkbox(page, offlinePointId)).toBeChecked();
});

test("観測点の一覧を取得できなくても、紐づけ済みの観測点は表示され外せる", async ({
  page,
}) => {
  await overrideMock(page, { graph: graphWithOfflineLink, devicesError: true });
  await page.reload();
  await booth(page).click();

  await expect(panel(page)).toContainText("観測点の取得に失敗しました");
  await row(page, offlinePointId).click();
  await expect(checkbox(page, offlinePointId)).toHaveCount(0);
  await save(page);
  await expect(status(page)).toHaveText("保存しました");
  await page.reload();

  await booth(page).click();
  await expect(panel(page)).toContainText("観測点の取得に失敗しました");
  await expect(checkbox(page, offlinePointId)).toHaveCount(0);
});

test("観測点が紐づいたポイントを削除した編集は、要素名と対処を示して保存を断る", async ({
  page,
}) => {
  await page.goto(`${graphPath}/edit`);
  await overrideMock(page, {
    saveGraphError: {
      code: "PRECONDITION_FAILED",
      placement: {
        reason: "linkedElementRemoved",
        elements: [{ kind: "node", id: "ph_booth" }],
      },
    },
  });
  await booth(page).click({ position: { x: 8, y: 8 } });
  await page.keyboard.press("Delete");
  await expect(booth(page)).toHaveCount(0);
  await save(page);

  await expect(alert(page)).toContainText(
    "「ブースA」には観測点または QR 設置箇所が紐づいているため、削除や外部ポイントへの変更を保存できません。",
  );
  await expect(booth(page)).toHaveCount(0);
});

test("観測点の紐づけを外して保存すると、開き直しても外れたままで他の要素から選べる", async ({
  page,
}) => {
  await booth(page).click();
  await row(page, pointA).click();
  await save(page);
  await expect(status(page)).toHaveText("保存しました");
  await page.reload();

  await booth(page).click();
  await expect(checkbox(page, pointA)).toBeChecked();
  await row(page, pointA).click();
  await save(page);
  await expect(status(page)).toHaveText("保存しました");
  await page.reload();

  await booth(page).click();
  await expect(checkbox(page, pointA)).not.toBeChecked();
  await wall(page).click();
  await expect(checkbox(page, pointA)).toBeEnabled();
});
