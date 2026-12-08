import { expect, type Page, test } from "@playwright/test";
import {
  createStaffStorageScope,
  scopeStaffStorageKey,
} from "@/lib/pwa/staff-storage";
import { SAVED_GUIDE_MAP_KEY } from "@/mocks/overrides";
import type { MockRouterOverrides } from "@/mocks/router";
import type { SavedGuideMap } from "@/server/router";
import { selectRadio, tabTo } from "./keyboard-helpers";

test.use({ viewport: { width: 1600, height: 1000 } });

const editPath = "/event/test/management/guide-map/edit";
const bookKey = `guide-map-studio:book:${scopeStaffStorageKey("test", createStaffStorageScope("0123456789abcdef", { type: "staff", userId: "user-owner" }))}`;
const floorTab = (page: Page, name: string) =>
  page.getByRole("tab", { name, exact: true });
// 「保存ポイント」と分けるため、名前が「保存」で始まるヘッダーの保存ボタンだけを取る
const saveButton = (page: Page) =>
  page
    .locator("[data-guide-map-toolbar]")
    .getByRole("button", { name: /^保存(?!ポイント)/ });

const open = async (
  page: Page,
  {
    overrides,
    saved,
    search = "",
  }: {
    overrides?: Pick<
      MockRouterOverrides,
      "saveGuideMapLayoutError" | "getGuideMapLayoutError"
    >;
    saved?: SavedGuideMap;
    search?: string;
  } = {},
) => {
  await page.addInitScript(
    ({ overrides, saved, key }) => {
      if (overrides) sessionStorage.setItem("msw:overrides", overrides);
      if (saved) localStorage.setItem(key, saved);
    },
    {
      overrides: overrides && JSON.stringify(overrides),
      saved: saved && JSON.stringify(saved),
      key: SAVED_GUIDE_MAP_KEY,
    },
  );
  await page.goto(`${editPath}${search}`);
};

async function saveEditedMap(page: Page) {
  const save = saveButton(page);
  await tabTo(page, save);
  await page.keyboard.press("Enter");
  await expect(save).toHaveAccessibleName("保存しました");
  const stored = await page.evaluate(
    (key) => localStorage.getItem(key),
    SAVED_GUIDE_MAP_KEY,
  );
  expect(stored).not.toBeNull();
  return JSON.parse(stored ?? "{}") as SavedGuideMap;
}

async function mapOrigin(page: Page) {
  const panel = page.getByRole("tabpanel", { name: "1F", exact: true });
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  if (!box) throw new Error("案内マップの描画面が表示されていません");
  return box;
}

async function drawRoom(
  page: Page,
  start: [number, number],
  end: [number, number],
) {
  const { x, y } = await mapOrigin(page);
  await page.mouse.move(x + start[0], y + start[1]);
  await page.mouse.down();
  await page.mouse.move(x + end[0], y + end[1], { steps: 8 });
  await page.mouse.up();
}

test("同一区画を描画し、名前・色・幅・位置を編集してプレビューし、保存できる", async ({
  page,
}) => {
  await open(page);
  const firstFloor = floorTab(page, "1F");
  await expect(firstFloor).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("r");
  await expect(
    page.getByRole("button", { name: "部屋・区画" }),
  ).toHaveAttribute("aria-pressed", "true");
  await drawRoom(page, [178, 151], [382, 241]);

  const name = page.getByRole("textbox", { name: "名前", exact: true });
  await tabTo(page, name);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText("ワークショップ室");
  await expect(name).toHaveValue("ワークショップ室");
  const room = page
    .getByRole("tabpanel", { name: "1F", exact: true })
    .getByText("ワークショップ室", { exact: true });
  await expect(room).toBeVisible();

  const width = page.getByRole("button", { name: /^幅を数字で入力/ });
  await tabTo(page, width);
  await page.keyboard.press("Enter");
  const widthInput = page.getByRole("textbox", { name: "幅", exact: true });
  await expect(widthInput).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("280");
  await page.keyboard.press("Enter");
  await expect(width).toHaveAccessibleName(/280\s*px/);

  const navy = page.getByRole("button", { name: "基本（藍色）", exact: true });
  await tabTo(page, navy);
  await page.keyboard.press("Enter");
  await expect(navy).toHaveAttribute("aria-pressed", "true");

  const before = await room.boundingBox();
  expect(before).not.toBeNull();
  await page.keyboard.press("Shift+ArrowLeft");
  await expect
    .poll(async () => (await room.boundingBox())?.x ?? Infinity)
    .toBeLessThan(before?.x ?? 0);

  await tabTo(page, firstFloor);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(floorTab(page, "2F")).toHaveAttribute("aria-selected", "true");
  await expect(room).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(firstFloor).toHaveAttribute("aria-selected", "true");
  await expect(room).toBeVisible();

  const viewMode = page.getByRole("radiogroup", { name: "表示の切り替え" });
  await selectRadio(page, viewMode, "プレビュー");
  await expect(page.getByText("プレビュー中", { exact: true })).toBeVisible();
  await expect(room).toBeVisible();
  await selectRadio(page, viewMode, "編集", "ArrowLeft");

  const saved = await saveEditedMap(page);
  expect(saved.layout.objects).toContainEqual(
    expect.objectContaining({
      kind: "place",
      shape: "rect",
      title: { ja: "ワークショップ室" },
      color: "navy",
      w: 280,
    }),
  );
  await page.reload();
  await expect(room).toBeVisible();
});

test("丸い区画・目印・階段・エレベーターを地図に配置して保存できる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "1F")).toHaveAttribute("aria-selected", "true");
  const name = page.getByRole("textbox", { name: "名前", exact: true });

  await page.keyboard.press("c");
  await drawRoom(page, [580, 171], [730, 321]);
  await expect(
    page.getByRole("button", { name: /^幅を数字で入力/ }),
  ).toBeVisible();

  await page.keyboard.press("p");
  const { x, y } = await mapOrigin(page);
  await page.mouse.click(x + 240, y + 465);
  await expect(name).toHaveValue("新しい場所");

  for (const [connector, position] of [
    ["階段", 575],
    ["エレベーター", 680],
  ] as const) {
    await page.keyboard.press("e");
    await selectRadio(
      page,
      page.getByRole("radiogroup", { name: "置く種類" }),
      connector,
    );
    await page.mouse.click(x + position, y + 480);
    await expect(name).toHaveValue(connector);
  }

  const saved = await saveEditedMap(page);
  // 階段とエレベーターは配置した階と、同じ link を持つ別の階にも保存される。
  const placed = saved.layout.objects.slice(
    -2 - 2 * saved.layout.groups.length,
  );
  expect(placed.slice(0, 2)).toEqual([
    expect.objectContaining({ kind: "place", shape: "circle" }),
    expect.objectContaining({
      kind: "place",
      shape: "pin",
      title: { ja: "新しい場所" },
    }),
  ]);
  for (const connector of ["stairs", "elevator"]) {
    const copies = placed.filter(
      (object) => object.kind === "place" && object.connector === connector,
    );
    expect(copies.map((object) => object.groupId).sort()).toEqual(
      saved.layout.groups.map((group) => group.groupId).sort(),
    );
    const links = new Set(
      copies.map((object) => (object.kind === "place" ? object.link : null)),
    );
    expect([...links]).toEqual([expect.any(String)]);
  }
});

test("開発サーバーのモックでは、スタジオに KCG本館の見本が最初から入っている", async ({
  page,
}) => {
  await open(page);

  await expect(floorTab(page, "1F")).toBeVisible();
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  // 保存されている地図そのままなので、保存していない変更は無い
  await expect(saveButton(page)).toHaveAccessibleName("保存");
});

test("保存した地図はブラウザのモックに残り、開き直すとその地図が開く", async ({
  page,
}) => {
  await open(page, {
    saved: {
      layout: {
        version: 1,
        groups: [{ groupId: "g_0eb36458" }],
        objects: [
          {
            id: "t-1",
            kind: "text",
            groupId: "g_0eb36458",
            color: "slate",
            title: { ja: "保存した地図" },
            x: 100,
            y: 100,
            size: 20,
          },
        ],
        north: 0,
        scale: 0,
      },
      groupLabels: { g_0eb36458: { ja: "1F" } },
    },
  });

  await expect(floorTab(page, "1F")).toBeVisible();
  await expect(floorTab(page, "6Fホール")).toHaveCount(0);
});

test("保存すると、保存した地図をブラウザのモックに残す", async ({ page }) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();

  await saveButton(page).click();

  await expect(saveButton(page)).toHaveAccessibleName("保存しました");
  const stored = await page.evaluate(
    (key) => localStorage.getItem(key),
    SAVED_GUIDE_MAP_KEY,
  );
  expect(
    (JSON.parse(stored ?? "{}") as SavedGuideMap).layout.groups,
  ).toHaveLength(6);
});

test("保存を断られると、地図の中身を確かめるよう案内する", async ({ page }) => {
  await open(page, { overrides: { saveGuideMapLayoutError: "BAD_REQUEST" } });
  await expect(floorTab(page, "6Fホール")).toBeVisible();

  await saveButton(page).click();

  await expect(page.getByRole("dialog")).toContainText(
    "tolo-web が地図を受け付けませんでした",
  );
});

test("開くと、イベントのグラフを取って地図に結び付ける", async ({ page }) => {
  const request = page.waitForRequest("**/rpc/graph/getGraph");

  await open(page, { search: "?layoutFixture=guide-map" });

  expect((await request).postDataJSON()).toEqual({
    json: { eventId: "test" },
  });
  // 一時保存した地図に、KCG本館の誘導グラフ（階段・エレベーター・廊下など 23 か所）が入る
  await expect
    .poll(() =>
      page.evaluate((key) => {
        const raw = localStorage.getItem(key);
        const book = raw
          ? (JSON.parse(raw) as {
              pages: { doc: { graph?: { points: unknown[] } } }[];
            })
          : undefined;
        return book?.pages[0]?.doc.graph?.points.length ?? 0;
      }, bookKey),
    )
    .toBe(23);
});

test("保存した地図を読み込めないと知らせ、もう一度読み込める", async ({
  page,
}) => {
  await open(page, { overrides: { getGuideMapLayoutError: true } });

  const alert = page
    .getByRole("alert")
    .filter({ hasText: "tolo-web から読み込めませんでした" });
  await expect(alert).toBeVisible();
  await expect(floorTab(page, "6Fホール")).toHaveCount(0);

  // 失敗の設定を外してから、もう一度読み込む
  await page.evaluate(() => {
    sessionStorage.removeItem("msw:overrides");
    window.dispatchEvent(new Event("msw:overrides"));
  });
  await alert.getByRole("button", { name: "もう一度読み込む" }).click();

  await expect(alert).toHaveCount(0);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
});
