import { expect, type Page, test } from "@playwright/test";
import { PLACEHOLDER_GRAPH } from "@/features/graph/placeholderGraph";
import { isPointNode } from "@/features/tenant/management/graph/type";
import { sampleEdgeDevicesWire } from "@/mocks/fixtures/edges";
import type { MockRouterOverrides } from "@/mocks/router";

type MockOverrides = Pick<
  MockRouterOverrides,
  | "devices"
  | "unregisterEdgeDeviceError"
  | "graph"
  | "flowElementStates"
  | "getFlowElementStatesError"
  | "getGraphError"
>;

const edgeA = "入口カメラ";
const edgeB = "3b9d77f41e2a5c08";
const offlineEdge = "ホールカメラ";
const cameraEdge = "ESP32 カメラ";
const cameraObservationPage = "入口カメラ";
const secondCameraEdge = "ESP32 カメラ 2";

const main = (page: Page) => page.getByRole("main");
const cameraBadge = (page: Page) => page.getByText("カメラ", { exact: true });
const observationPageRows = (page: Page) =>
  main(page)
    .getByRole("listitem")
    .filter({ hasNot: cameraBadge(page) });
const edgeRow = (page: Page, name: string) =>
  observationPageRows(page).filter({
    has: page.getByText(name, { exact: true }),
  });
const cameraRow = (page: Page) =>
  main(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(cameraEdge, { exact: true }) })
    .filter({ has: cameraBadge(page) });
const secondCameraRow = (page: Page) =>
  main(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(secondCameraEdge, { exact: true }) })
    .filter({ has: cameraBadge(page) });
const openRowMenu = async (page: Page, name: string) => {
  await main(page)
    .getByRole("button", { name: `「${name}」の操作` })
    .click();
  return page.getByRole("menu", { name: `「${name}」の操作` });
};
const overrideMock = async (page: Page, overrides: MockOverrides) => {
  await page.evaluate((value) => {
    sessionStorage.setItem("msw:overrides", value);
    window.dispatchEvent(new Event("msw:overrides"));
  }, JSON.stringify(overrides));
};

test.beforeEach(async ({ page }) => {
  await page.goto("/event/test/observation");
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "テストテナント 観測デバイス管理",
    }),
  ).toBeVisible();
});

test("ID のない観測ページの URL を開くと観測デバイス管理ページが表示され画面ロックは出ない", async ({
  page,
}) => {
  await expect(main(page)).toContainText("観測デバイス（5）");
  await expect(
    page.getByRole("heading", { level: 2, name: "解除コードを設定" }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "画面ロック" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "画面の常時点灯" }),
  ).toHaveCount(0);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest?audience=staff",
  );
});

test("観測デバイス管理ページから同じイベントのイベント管理に戻る", async ({
  page,
}) => {
  await page.getByRole("button", { name: "イベント管理へ戻る" }).click();
  await expect(page).toHaveURL("/event/test/management");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "イベント管理",
    }),
  ).toBeVisible();
});

test("観測デバイス管理ページから同じイベントのルート図を開ける", async ({
  page,
}) => {
  await page.getByRole("link", { name: "ルート図", exact: true }).click();
  await expect(page).toHaveURL("/event/test/management/graph");
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "テストテナント ルート図",
    }),
  ).toBeVisible();
});

test("観測デバイス管理ページを開くとオフラインのものを含む観測デバイスの一覧が表示される", async ({
  page,
}) => {
  const list = main(page);
  await expect(list).toContainText("観測デバイス（5）");
  const items = list.getByRole("listitem");
  await expect(items).toHaveCount(5);
  await expect(items.nth(0)).toContainText(edgeA);
  await expect(items.nth(1)).toContainText(edgeB);
  await expect(items.nth(2)).toContainText(offlineEdge);
  await expect(items.nth(2)).toContainText("オフライン");
  await expect(items.nth(3)).toContainText(cameraEdge);
  await expect(items.nth(3)).toContainText("カメラ");
  await expect(items.nth(4)).toContainText(secondCameraEdge);
  await expect(items.nth(4)).toContainText("カメラ");
  await expect(
    list.getByRole("button", { name: `「${offlineEdge}」の映像を見る` }),
  ).toHaveCount(0);
  await expect(items.nth(2).getByRole("button")).toHaveCount(2);
  await expect(items.nth(2).getByRole("link")).toHaveCount(0);
  await expect(
    list.getByRole("button", { name: `「${edgeA}」の映像を見る` }),
  ).toBeEnabled();
});

test("観測デバイスの一覧にはオフラインのものだけ最終応答時刻が表示される", async ({
  page,
}) => {
  await expect(edgeRow(page, edgeA)).not.toContainText("最終応答");
  await expect(edgeRow(page, edgeB)).not.toContainText("最終応答");
  await expect(edgeRow(page, offlineEdge)).toContainText("最終応答: 18:00:00");
});

test("未接続の観測デバイスの行には映像を見るボタンと操作メニューだけが表示され、カメラが紐づくのでメニューに接続の許可が出る", async ({
  page,
}) => {
  const row = edgeRow(page, edgeA);
  await expect(row.getByRole("button")).toHaveCount(2);
  await expect(
    row.getByRole("button", { name: `「${edgeA}」の映像を見る` }),
  ).toBeEnabled();

  const menu = await openRowMenu(page, edgeA);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "観測ページの接続を許可",
    "観測ページの URL",
    "登録解除",
  ]);
});

test("認可が有効なカメラの行にはボタンを出さず、メニューに Wi-Fi を設定し直す・一時停止・登録解除を出す", async ({
  page,
}) => {
  const row = cameraRow(page);
  await expect(row).toContainText("カメラ");
  await expect(row).toContainText(`紐づけ先: ${cameraObservationPage}`);
  await expect(row.getByRole("button")).toHaveCount(1);
  await expect(row.getByRole("link")).toHaveCount(0);

  const menu = await openRowMenu(page, cameraEdge);
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Wi-Fi を設定し直す",
    "一時停止",
    "登録解除",
  ]);
});

test("未設定のカメラの行には未設定のバッジと設定ボタンを出し、メニューは登録解除だけにする", async ({
  page,
}) => {
  const row = secondCameraRow(page);
  await expect(row).toContainText("未設定");
  await expect(row.getByRole("button")).toHaveCount(2);

  const menu = await openRowMenu(page, secondCameraEdge);
  await expect(menu.getByRole("menuitem")).toHaveText(["登録解除"]);
});

test("未設定のカメラの設定ボタンで初期設定ダイアログを開く", async ({
  page,
}) => {
  await secondCameraRow(page)
    .getByRole("button", { name: `「${secondCameraEdge}」を設定` })
    .click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(`「${secondCameraEdge}」`);
  await expect(dialog).not.toContainText(
    "一時停止中のカメラの認可をやり直します",
  );
});

test("カメラを一時停止すると一覧に残ったまま一時停止中になり、再開で一時停止解除の注意を表示する", async ({
  page,
}) => {
  const menu = await openRowMenu(page, cameraEdge);
  await menu.getByRole("menuitem", { name: "一時停止" }).click();

  const alert = page.getByRole("alertdialog");
  await expect(alert).toContainText(
    `「${cameraEdge}」の配信を一時停止します。`,
  );
  await alert.getByRole("button", { name: "一時停止する" }).click();

  await expect(alert).toBeHidden();
  await expect(secondCameraRow(page)).toHaveCount(1);
  await expect(main(page)).toContainText("観測デバイス（5）");
  await expect(cameraRow(page)).toContainText("一時停止中");

  await cameraRow(page)
    .getByRole("button", { name: `「${cameraEdge}」を再開` })
    .click();
  const dialog = page.getByRole("dialog", { name: "ESP32 カメラの初期設定" });
  await expect(dialog).toContainText(
    "一時停止中のカメラの認可をやり直します。この操作で一時停止が解除され、端末が再び接続できるようになります。",
  );
});

test("観測デバイスへの接続に失敗するとその行に接続失敗と表示され映像を見るボタンが残りメニューに閉じるが出る", async ({
  page,
}) => {
  const row = edgeRow(page, edgeA);
  await row.getByRole("button", { name: `「${edgeA}」の映像を見る` }).click();

  await expect(row).toContainText("接続失敗");
  await expect(row.getByRole("button")).toHaveCount(2);
  await expect(
    row.getByRole("button", { name: `「${edgeA}」の映像を見る` }),
  ).toBeEnabled();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();

  const menu = await openRowMenu(page, edgeA);
  await expect(menu.getByRole("menuitem", { name: "閉じる" })).toBeVisible();
});

test("接続に失敗した観測デバイスがオフラインになっても行が残りメニューの閉じるを押すと映像の枠が消えて未接続の行に戻る", async ({
  page,
}) => {
  const list = main(page);
  const row = edgeRow(page, edgeA);
  await row.getByRole("button", { name: `「${edgeA}」の映像を見る` }).click();
  await expect(row).toContainText("接続失敗");

  await overrideMock(page, {
    devices: sampleEdgeDevicesWire.map((device) =>
      device.name === edgeA ? { ...device, online: false } : device,
    ),
  });
  await list.getByRole("button", { name: "更新" }).click();

  await expect(row).toContainText("オフライン");
  await expect(row).toContainText("接続失敗");
  await expect(
    row.getByRole("button", { name: `「${edgeA}」の映像を見る` }),
  ).toHaveCount(0);

  const menu = await openRowMenu(page, edgeA);
  await menu.getByRole("menuitem", { name: "閉じる" }).click();

  await expect(list.getByRole("alert")).toHaveCount(0);
  await expect(list).toContainText("観測デバイス（3）");
  await expect(row).toContainText("オフライン");
  await expect(row).not.toContainText("接続失敗");
  await expect(row.getByRole("button")).toHaveCount(2);
});

test("オフラインの観測デバイスの行の再接続を押すと、観測ページの QR コードが表示される", async ({
  page,
}) => {
  await edgeRow(page, offlineEdge)
    .getByRole("button", { name: `「${offlineEdge}」を再接続` })
    .click();

  const dialog = page.getByRole("dialog", {
    name: `「${offlineEdge}」を再接続`,
  });
  await expect(
    dialog.getByRole("img", { name: "観測ページの QR コード" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "URL をコピー" }),
  ).toBeVisible();
});

test("登録解除を確認するとその観測デバイスが一覧から消える", async ({
  page,
}) => {
  await (await openRowMenu(page, offlineEdge))
    .getByRole("menuitem", { name: "登録解除" })
    .click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(`「${offlineEdge}」の登録を解除します。`);
  await dialog.getByRole("button", { name: "登録を解除する" }).click();

  await expect(dialog).toBeHidden();
  await expect(main(page)).toContainText("観測デバイス（4）");
  await expect(edgeRow(page, offlineEdge)).toHaveCount(0);
});

test("登録解除の確認でキャンセルすると観測デバイスは一覧に残る", async ({
  page,
}) => {
  await (await openRowMenu(page, offlineEdge))
    .getByRole("menuitem", { name: "登録解除" })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "キャンセル" })
    .click();

  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(main(page)).toContainText("観測デバイス（5）");
  await expect(edgeRow(page, offlineEdge)).toHaveCount(1);
});

test("登録解除に失敗すると確認ダイアログに理由が表示され観測デバイスは一覧に残る", async ({
  page,
}) => {
  await overrideMock(page, {
    unregisterEdgeDeviceError: "PRECONDITION_FAILED",
  });
  await (await openRowMenu(page, offlineEdge))
    .getByRole("menuitem", { name: "登録解除" })
    .click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "登録を解除する" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "観測デバイスが見つからないか、既に登録が解除されています。一覧を更新してください。",
  );
  await expect(main(page)).toContainText("観測デバイス（5）");
});

test.describe("flow-control の判定できない状態", () => {
  const observationPoints = (page: Page, edgeName: string) =>
    edgeRow(page, edgeName).getByRole("group", { name: "観測点" });
  const linkedGraph = {
    nodes: PLACEHOLDER_GRAPH.nodes.map((node) =>
      isPointNode(node) && node.id === "ph_booth"
        ? {
            ...node,
            data: { ...node.data, observationPointIds: ["a1b2c3d4e5f60718"] },
          }
        : node,
    ),
    edges: PLACEHOLDER_GRAPH.edges.map((edge) =>
      edge.id === "ph_e2" && edge.data
        ? {
            ...edge,
            data: { ...edge.data, observationPointIds: ["b2c3d4e5f6071829"] },
          }
        : edge,
    ),
  };

  test("観測デバイス管理ページの観測点の一覧にも、判定できない理由と対処が表示される", async ({
    page,
  }) => {
    await overrideMock(page, {
      graph: linkedGraph,
      flowElementStates: [
        {
          target: { kind: "point", id: "ph_booth" },
          observation: "ok",
          history: "none",
          linePoints: 5,
          skipped: ["surge", "highStagnation", "combined", "puncture"],
        },
        {
          target: { kind: "route", id: "ph_e2" },
          observation: "hold",
          history: "established",
          linePoints: 1,
          skipped: [],
        },
      ],
    });
    await page.reload();

    const entrance = observationPoints(page, edgeA);
    await expect(entrance).toContainText("入口");
    await expect(entrance).toContainText("判定に使う履歴がまだありません");
    await expect(entrance).toContainText(
      "履歴がたまるまでしばらく待ってください",
    );
    await expect(entrance).toContainText(
      "急増、停滞警戒、組合せ発火、パンクを判定できません",
    );

    const booth = observationPoints(page, edgeB);
    await expect(booth).toContainText("ブース前");
    await expect(booth).toContainText("計測値が届かず、値が止まっています");
    await expect(booth).toContainText(
      "直近の流量の計測値が 1 点しかありません",
    );
    await expect(booth).not.toContainText("判定できません");
  });

  test("判定に問題のない観測点には何も表示されない", async ({ page }) => {
    await overrideMock(page, {
      graph: linkedGraph,
      flowElementStates: [
        {
          target: { kind: "point", id: "ph_booth" },
          observation: "ok",
          history: "established",
          linePoints: 5,
          skipped: [],
        },
      ],
    });
    await page.reload();

    await expect(observationPoints(page, edgeA)).toHaveText("入口出口");
    await expect(observationPoints(page, edgeB)).toHaveText("ブース前");
  });

  test("判定の状態を取得できないときは、観測デバイスの一覧に取得できなかった旨が表示される", async ({
    page,
  }) => {
    await overrideMock(page, { getFlowElementStatesError: true });
    await page.reload();

    await expect(main(page)).toContainText("判定の状態を取得できませんでした");
  });

  test("ルート図を取得できないときも、観測デバイスの一覧に判定の状態を取得できなかった旨が表示される", async ({
    page,
  }) => {
    await overrideMock(page, { getGraphError: true });
    await page.reload();

    await expect(main(page)).toContainText("判定の状態を取得できませんでした");
  });
});
