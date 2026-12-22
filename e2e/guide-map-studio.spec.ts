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
  // プレビューは、ゲストページと同じ「案内マップ」に、描いた部屋が出る
  // （ゲストページの地図は、長い名前を部屋の幅に合わせて 2 行に分けることがあるので、地図全体の文字で確かめる）
  await expect(
    page
      .locator("[data-guest-preview]")
      .getByRole("img", { name: "案内マップ" }),
  ).toContainText("ワークショップ室");
  await selectRadio(page, viewMode, "編集", "ArrowLeft");
  await expect(page.locator("[data-guest-preview]")).toHaveCount(0);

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

test("⌘S（Ctrl+S）で、右上の保存と同じく保存する（名前を入力している途中でも）", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await page.keyboard.press("r");
  await drawRoom(page, [178, 151], [382, 241]);
  const name = page.getByRole("textbox", { name: "名前", exact: true });
  await tabTo(page, name);
  await page.keyboard.insertText("会議室");
  await expect(saveButton(page)).toHaveAccessibleName(
    /保存していない変更があります/,
  );

  await page.keyboard.press("ControlOrMeta+s");

  await expect(saveButton(page)).toHaveAccessibleName("保存しました");
  const stored = await page.evaluate(
    (key) => localStorage.getItem(key),
    SAVED_GUIDE_MAP_KEY,
  );
  expect(
    (JSON.parse(stored ?? "{}") as SavedGuideMap).layout.objects,
  ).toContainEqual(expect.objectContaining({ title: { ja: "会議室" } }));
  // 保存ポイントは作らない（保存ポイントは「ファイル」の「保存ポイント」から作る）
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("menuitem", { name: /^保存ポイント/ }).click();
  await expect(
    page.getByRole("dialog", { name: "保存ポイント" }),
  ).toContainText("まだ保存ポイントがありません");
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
  // 一時保存した地図に、KCG本館の誘導グラフ（階段・エレベーター・廊下など 28 か所）が入る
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
    .toBe(28);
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

type GuideMapGate = {
  guideMapRequests?: number;
  holdGuideMap?: () => void;
  releaseGuideMap?: () => void;
};

async function gateGuideMap(page: Page) {
  await page.addInitScript(() => {
    const w = window as typeof window & GuideMapGate;
    const fetch = window.fetch;
    let held = Promise.resolve();
    w.guideMapRequests = 0;
    w.holdGuideMap = () => {
      held = new Promise((resolve) => {
        w.releaseGuideMap = resolve;
      });
    };
    w.holdGuideMap();
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes("/rpc/graph/getGuideMapLayout")) {
        w.guideMapRequests = (w.guideMapRequests ?? 0) + 1;
        await held;
      }
      return fetch(input, init);
    };
  });
  const saves: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/rpc/graph/saveGuideMapLayout"))
      saves.push(request.url());
  });
  return {
    saves,
    requested: (n: number) =>
      expect
        .poll(() =>
          page.evaluate(
            () => (window as typeof window & GuideMapGate).guideMapRequests,
          ),
        )
        .toBe(n),
    hold: () =>
      page.evaluate(() =>
        (window as typeof window & GuideMapGate).holdGuideMap?.(),
      ),
    release: () =>
      page.evaluate(() =>
        (window as typeof window & GuideMapGate).releaseGuideMap?.(),
      ),
  };
}

async function expectStudioLocked(page: Page, saves: string[]) {
  await expect(floorTab(page, "1F")).toHaveCount(0);
  await expect(saveButton(page)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "書き出す", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "地図を読み込んでいます" }),
  ).toBeVisible();
  await page.keyboard.press("r");
  await page.keyboard.press("ControlOrMeta+s");
  await page.waitForTimeout(300);
  expect(saves).toEqual([]);
}

test("開いた地図を読み込み終えるまでは、白紙の地図を出さず、描くことも保存もできない", async ({
  page,
}) => {
  const gate = await gateGuideMap(page);
  await open(page);
  await gate.requested(1);

  await expectStudioLocked(page, gate.saves);

  await gate.release();
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "部屋・区画" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(saveButton(page)).toHaveAccessibleName("保存");
});

test("読み込めなかった地図をもう一度読み込む間も、白紙の地図は描くことも保存もできない", async ({
  page,
}) => {
  const gate = await gateGuideMap(page);
  await open(page, { overrides: { getGuideMapLayoutError: true } });
  await gate.release();
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "tolo-web から読み込めませんでした" });
  await expect(alert).toBeVisible();
  await expect(floorTab(page, "1F")).toBeVisible();

  await gate.hold();
  await page.evaluate(() => {
    sessionStorage.removeItem("msw:overrides");
    window.dispatchEvent(new Event("msw:overrides"));
  });
  await alert.getByRole("button", { name: "もう一度読み込む" }).click();
  await gate.requested(2);

  await expectStudioLocked(page, gate.saves);

  await gate.release();
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await expect(saveButton(page)).toHaveAccessibleName("保存");
});

test("プレビュー中は階を足す「＋」と階のタブを出さず（階はゲストページと同じ地図の中で切り替える）、編集に戻すと一度押すだけで階を足せる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const addFloor = page.getByRole("button", { name: "フロアを追加" });
  const viewMode = page.getByRole("radiogroup", { name: "表示の切り替え" });
  const floors = page
    .getByRole("tablist", { name: "階のタブ" })
    .getByRole("tab");
  await expect(floors).toHaveCount(6);

  await selectRadio(page, viewMode, "プレビュー");
  await expect(addFloor).toHaveCount(0);
  await expect(floorTab(page, "2F")).toBeHidden();
  // 階の切り替えは、ゲストページと同じ地図の中でできる
  const preview = page.locator("[data-guest-preview]");
  await preview.getByRole("radio", { name: "2F" }).click();
  await expect(preview.getByRole("radio", { name: "2F" })).toBeChecked();

  await selectRadio(page, viewMode, "編集", "ArrowLeft");
  await expect(floors).toHaveCount(6);
  await addFloor.click();
  await expect(floors).toHaveCount(7);
});

test("階の外枠を引き継いで階を足すと、外枠だけが写り、元の階は変わらない", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();

  await page
    .getByRole("button", { name: "この階の外枠を引き継いで、階を追加" })
    .click();

  const added = floorTab(page, "7F");
  await expect(added).toHaveAttribute("aria-selected", "true");
  const saved = await saveEditedMap(page);
  const group = saved.layout.groups.at(-1)?.groupId;
  const onAdded = saved.layout.objects.filter((o) => o.groupId === group);
  // 外枠（建物）が 1 つ。部屋や目印は写らない（階段・エレベーターは「＋」と同じく置かれる）
  expect(onAdded.filter((o) => o.kind === "area")).toEqual([
    expect.objectContaining({ color: "building" }),
  ]);
  expect(
    onAdded.filter(
      (o) => o.kind === "place" && !("connector" in o && o.connector),
    ),
  ).toEqual([]);
});

test("マップのタブを整理：選んだタブだけを、名前と件数を確かめてから削除する", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const mapTabs = page
    .getByRole("tablist", { name: "マップのタブ" })
    .getByRole("tab");
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "ファイル", exact: true }).click();
    await page.getByRole("menuitem", { name: /^新規作成/ }).click();
  }
  await expect(mapTabs).toHaveCount(4);

  const openManager = async () => {
    await page.getByRole("button", { name: "マップのタブを整理" }).click();
    return page.getByRole("dialog", { name: "マップのタブを整理" });
  };
  // チェックボックスは見た目だけの部品で、本体の入力欄は隠れているので、人と同じく名前を押す
  let manager = await openManager();
  await manager.getByText("マップ2", { exact: true }).click();
  await manager.getByText("マップ3", { exact: true }).click();
  await manager
    .getByRole("button", { name: "選んだタブを削除（2件）" })
    .click();
  const confirm = page.getByRole("dialog", {
    name: "次の 2件のタブを削除しますか？",
  });
  await expect(confirm).toContainText("マップ2");
  await expect(confirm).toContainText("マップ3");
  // キャンセルすると何も消さない
  await confirm.getByRole("button", { name: "キャンセル" }).click();
  await expect(
    manager.getByRole("button", { name: "選んだタブを削除（2件）" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(manager).toHaveCount(0);
  await expect(mapTabs).toHaveCount(4);

  manager = await openManager();
  await manager.getByText("マップ2", { exact: true }).click();
  await manager.getByText("マップ3", { exact: true }).click();
  await manager
    .getByRole("button", { name: "選んだタブを削除（2件）" })
    .click();
  await page.getByRole("button", { name: "削除する（2件）" }).click();
  await expect(mapTabs).toHaveText(["マップ1", "マップ4"]);
});

test("マップが多くても、書き出すマップを選ぶ画面は画面に収まり、一覧だけがスクロールする", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  for (let i = 0; i < 10; i++) {
    await page.getByRole("button", { name: "ファイル", exact: true }).click();
    await page.getByRole("menuitem", { name: /^新規作成/ }).click();
  }
  await page.getByRole("button", { name: "書き出す", exact: true }).click();

  const picker = page.getByRole("dialog", {
    name: "どのマップを書き出しますか？",
  });
  const inView = async (name: string | RegExp) =>
    picker.getByRole("button", { name }).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight;
    });
  expect(await inView("キャンセル")).toBe(true);
  const last = picker.getByRole("button", { name: /^マップ11/ });
  await last.scrollIntoViewIfNeeded();
  expect(await inView(/^マップ11/)).toBe(true);
  expect(await inView("キャンセル")).toBe(true);
});

test("範囲は、部屋・目印とは別の範囲だけの色で描き始め、範囲の色から選べる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await page.keyboard.press("a");
  await drawRoom(page, [178, 151], [382, 241]);

  await expect(page.getByText("範囲の色", { exact: true })).toBeVisible();
  const stone = page.getByRole("button", {
    name: "石色（そのほかの区域）",
    exact: true,
  });
  await expect(stone).toHaveAttribute("aria-pressed", "true");
  // 部屋の色（トイレなどの種類）は範囲には出さない
  await expect(
    page.getByRole("button", { name: "トイレ（男性）", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "若草（芝生・広場）", exact: true })
    .click();

  const saved = await saveEditedMap(page);
  expect(saved.layout.objects).toContainEqual(
    expect.objectContaining({ kind: "area", color: "area-sage" }),
  );
});

test("名前で探す：候補を全部出し、矢印キーで選んで Enter でその階のその場所へ移り、Esc で一覧を閉じる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const search = page.getByRole("combobox", { name: "名前で探す" });
  await page.keyboard.press("ControlOrMeta+f");
  await expect(search).toBeFocused();
  await page.keyboard.type("エレベーター");

  const options = page.getByRole("option");
  // 1〜6F の各 3 台、全部で 18 件（12 件で切らない）。同じ名前は番号と階で見分ける
  await expect(options).toHaveCount(18);
  await expect(page.getByText("18件", { exact: true })).toBeVisible();
  await expect(options.last()).toContainText("エレベーター 3");
  await expect(options.last()).toContainText("6Fホール");

  // 13 件目（5F の 1 台目）まで矢印キーで移って Enter
  for (let i = 0; i < 13; i++) await page.keyboard.press("ArrowDown");
  await expect(options.nth(12)).toContainText("5F");
  await page.keyboard.press("Enter");
  await expect(floorTab(page, "5F")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  // フォーカスは地図へ移り、探した言葉は残る（続けて探せる）
  await expect(search).not.toBeFocused();
  await expect(search).toHaveValue("エレベーター");

  await search.focus();
  await page.keyboard.press("Backspace");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(search).toBeFocused();
});

test("保存してから戻すとき、いまの地図を保存ポイントにできなければ戻さず、もう一度か保存せずに戻すかを選べる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("menuitem", { name: /^保存ポイント/ }).click();
  const dialog = page.getByRole("dialog", { name: "保存ポイント" });
  await dialog.getByRole("textbox", { name: "保存ポイントの名前" }).fill("案A");
  await dialog.getByRole("button", { name: "いまの状態を保存" }).click();
  await expect(dialog.getByText("案A")).toBeVisible();
  await dialog.getByRole("button", { name: "閉じる", exact: true }).click();

  // 保存ポイントのあとで地図を変える（階を足す）
  await page.getByRole("button", { name: "フロアを追加" }).click();
  const floors = page
    .getByRole("tablist", { name: "階のタブ" })
    .getByRole("tab");
  await expect(floors).toHaveCount(7);

  // ここから、保存ポイントを作れない（ブラウザの保存に失敗する）
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => {
      throw new DOMException("quota", "QuotaExceededError");
    };
  });
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("menuitem", { name: /^保存ポイント/ }).click();
  await dialog.getByRole("button", { name: "この状態に戻す" }).first().click();
  await dialog.getByRole("button", { name: "保存してから戻す" }).click();

  await expect(dialog.getByRole("alert")).toContainText("戻していません");
  await expect(floors).toHaveCount(7);
  await expect(
    dialog.getByRole("button", { name: "もう一度、保存してから戻す" }),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "保存せずに戻す" }).click();
  await expect(floors).toHaveCount(6);
});

test("チェック：指摘が 0 件でも、混雑とのつなぎの状況を件数とは別に出し、結び付いていないものの一覧へ移れる", async ({
  page,
}) => {
  await open(page, { search: "?layoutFixture=guide-map" });
  await expect(floorTab(page, "1F")).toBeVisible();
  await page.getByRole("button", { name: /^チェック/ }).click();
  const check = page.getByRole("dialog", { name: /チェック/ });
  await expect(check).toContainText("問題は見つかりませんでした。");
  await expect(check).toContainText(
    "地図と結び付いていないもの：ポイント 6件・ルート 37件",
  );

  await check
    .getByRole("button", { name: "結び付いていないものを見る" })
    .click();
  const links = page.getByRole("dialog", { name: "混雑とのつなぎ" });
  await expect(links).toBeVisible();
  await expect(
    links.getByRole("checkbox", { name: "結び付いていないものだけ" }),
  ).toBeChecked();
});

test("チェック：同じ種類の指摘をまとめ（階の結び付けを先に）、指摘は非表示にして表示に戻せる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await page.getByRole("button", { name: /^チェック/ }).click();
  const check = page.getByRole("dialog", { name: /チェック/ });
  // まとまりの見出し（件数付き）。いちばん上は階とグラフの階の結び付け
  const groups = check.getByRole("button", { name: /件$/ });
  await expect(groups.first()).toContainText("グラフの階との結び付け");
  await expect(groups.first()).toContainText("6件");

  // 4 件以上のまとまりはたたんであるので、開いてから 1 つを非表示にする
  await groups.first().click();
  const hide = check.getByRole("button", { name: "指摘を非表示" });
  await expect(hide).toHaveCount(6);
  await hide.first().click();
  await expect(hide).toHaveCount(5);
  await check.getByRole("button", { name: "非表示にした指摘（1件）" }).click();
  await check.getByRole("button", { name: "表示に戻す" }).click();
  await expect(hide).toHaveCount(6);
});

test("狭い画面でも、地図の全体表示・拡大縮小のボタンは地図の枠の中で押せる（右の設定は地図に重ねて出す）", async ({
  page,
}) => {
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    await expect(floorTab(page, "6Fホール")).toBeVisible();
    for (const name of ["全体を表示", "拡大"]) {
      const button = page.getByRole("button", { name, exact: true });
      // ほかの物（重ねた右の設定など）に隠れず、そのボタン自身が押せる位置にある
      expect(
        await button.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(
            r.x + r.width / 2,
            r.y + r.height / 2,
          );
          return (
            r.right <= window.innerWidth && Boolean(hit && el.contains(hit))
          );
        }),
      ).toBe(true);
    }
  }
});

test("名前で探す：ひらがなで打っても見つかり、候補が開いているときは Tab・Shift+Tab でも候補を移れる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const search = page.getByRole("combobox", { name: "名前で探す" });
  await search.click();
  await page.keyboard.insertText("だんしといれ");
  const options = page.getByRole("option");
  await expect(options.first()).toContainText("男子トイレ");
  for (const text of await options.allTextContents())
    expect(text).toContain("男子トイレ");

  await search.fill("");
  await page.keyboard.insertText("かいだん");
  await expect(options.first()).toContainText("階段");
  const active = () =>
    search.evaluate((el) => {
      const id = el.getAttribute("aria-activedescendant");
      return id ? document.getElementById(id)?.textContent : null;
    });
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  expect(await active()).toBe(await options.nth(0).textContent());
  await page.keyboard.press("Tab");
  expect(await active()).toBe(await options.nth(1).textContent());
  await page.keyboard.press("Shift+Tab");
  expect(await active()).toBe(await options.nth(0).textContent());
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

for (const width of [1280, 390]) {
  test(`書き出すマップを選ぶ画面：長いマップ名は折り返して全部出し、画面からはみ出さない（幅 ${width}px）`, async ({
    page,
  }) => {
    const longNames = [
      "KyotoComputerGakuinFestivalMap",
      "京都コンピュータ学院本館学園祭2026当日用案内マップ",
    ];
    {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      await expect(floorTab(page, "6Fホール")).toBeVisible();
      const mapTabs = page
        .getByRole("tablist", { name: "マップのタブ" })
        .getByRole("tab");
      for (const name of longNames) {
        await page
          .getByRole("button", { name: "ファイル", exact: true })
          .click();
        await page.getByRole("menuitem", { name: /^新規作成/ }).click();
        // 足したタブ（表示中）の名前を変える
        const added = mapTabs.and(page.locator("[aria-selected=true]"));
        await added.dblclick();
        const input = page.getByRole("textbox", { name: "マップ名" });
        await input.fill(name);
        await input.press("Enter");
        await expect(mapTabs.filter({ hasText: name.slice(0, 8) })).toHaveCount(
          1,
        );
      }
      await page.getByRole("button", { name: "書き出す", exact: true }).click();
      const picker = page.getByRole("dialog", {
        name: "どのマップを書き出しますか？",
      });
      for (const name of longNames) {
        const item = picker.getByRole("button", { name: new RegExp(name) });
        await expect(item).toBeVisible();
        // 名前は省かずに全部出し、ボタンもダイアログも画面の中に収まる
        expect(
          await item.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const box = el.closest("[role=dialog]")?.getBoundingClientRect();
            return (
              el.scrollWidth <= el.clientWidth &&
              !!box &&
              r.right <= box.right + 0.5 &&
              box.right <= window.innerWidth
            );
          }),
        ).toBe(true);
      }
      await picker.getByRole("button", { name: "キャンセル" }).click();
    }
  });
}

test("名前の大きさ・幅をスライダーで変えたあと、⌘Z で元に戻し、⌘⇧Z でやり直せる", async ({
  page,
}) => {
  await open(page);
  const roomTool = page.getByRole("button", { name: "部屋・区画" });
  await roomTool.click();
  await expect(roomTool).toHaveAttribute("aria-pressed", "true");
  await drawRoom(page, [178, 151], [382, 241]);
  const name = page.getByRole("textbox", { name: "名前", exact: true });
  await tabTo(page, name);
  await page.keyboard.insertText("会議室");
  await expect(name).toHaveValue("会議室");

  // 名前の大きさ：つまみにフォーカスを残したまま ⌘Z を押す
  const labelSize = page.getByRole("slider", { name: "名前の大きさ" });
  await tabTo(page, labelSize);
  await expect(labelSize).toHaveValue("100");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(labelSize).toHaveValue("110");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(labelSize).toHaveValue("100");
  await expect(labelSize).toBeFocused();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(labelSize).toHaveValue("110");
  // 名前は消えない（名前の入力とは別の手順として戻る）
  await expect(name).toHaveValue("会議室");

  // 幅：同じく、つまみにフォーカスがあっても戻せる
  const width = page.getByRole("slider", { name: "幅", exact: true });
  await tabTo(page, width);
  const before = await width.inputValue();
  await page.keyboard.press("ArrowRight");
  await expect(width).not.toHaveValue(before);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(width).toHaveValue(before);
});

test("色は「基本の色」と、トイレ・飲食などの種類の色を、開かなくても全部出す", async ({
  page,
}) => {
  await open(page);
  const roomTool = page.getByRole("button", { name: "部屋・区画" });
  await roomTool.click();
  await expect(roomTool).toHaveAttribute("aria-pressed", "true");
  await drawRoom(page, [178, 151], [382, 241]);
  const side = page.locator("aside");
  await expect(side.getByRole("button", { name: /^種類を選ぶ/ })).toHaveCount(
    0,
  );
  const toilet = side.getByRole("button", {
    name: "トイレ（男女）",
    exact: true,
  });
  await expect(toilet).toBeVisible();
  await toilet.click();
  // 種類の色を選んだあとも、基本の色は出たまま（いつでも戻せる）
  await expect(toilet).toBeVisible();
  await expect(side.getByText("基本の色", { exact: true })).toBeVisible();
});

test("右の設定の長い説明はチップ（ⓘ）にたたみ、押すと開いて Esc で閉じる（選んでいる物はそのまま）", async ({
  page,
}) => {
  await open(page);
  const roomTool = page.getByRole("button", { name: "部屋・区画" });
  await roomTool.click();
  await expect(roomTool).toHaveAttribute("aria-pressed", "true");
  await drawRoom(page, [178, 151], [382, 241]);
  const side = page.locator("aside");
  const text = "普通の部屋は「基本の色」から選びます";
  // 説明は、はじめは出さない
  await expect(page.getByText(text)).toHaveCount(0);
  const tip = side.getByRole("button", { name: "色の説明" });
  await tabTo(page, tip);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "色の説明" });
  await expect(dialog).toContainText(text);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(tip).toBeFocused();
  // 選んでいる部屋の設定は出たまま
  await expect(
    side.getByRole("textbox", { name: "名前", exact: true }),
  ).toBeVisible();
  // 案内から外す の説明もチップ
  await expect(page.getByText("案内したくない場所に使います")).toHaveCount(0);
  await side.getByRole("button", { name: "案内から外すの説明" }).click();
  await expect(
    page.getByRole("dialog", { name: "案内から外すの説明" }),
  ).toContainText("案内したくない場所に使います");
});

test("名前の右の鍵のボタンで固定・解除でき、説明の見出しに「任意」の注記は出さない", async ({
  page,
}) => {
  await open(page);
  const roomTool = page.getByRole("button", { name: "部屋・区画" });
  await roomTool.click();
  await expect(roomTool).toHaveAttribute("aria-pressed", "true");
  await drawRoom(page, [178, 151], [382, 241]);
  const side = page.locator("aside");
  await expect(side.getByText("（任意・タップで表示）")).toHaveCount(0);
  await expect(
    side.getByRole("textbox", { name: "説明", exact: true }),
  ).toBeVisible();

  const lock = side.getByRole("button", {
    name: "固定する（動かないようにする）",
  });
  await tabTo(page, lock);
  await page.keyboard.press("Enter");
  const locked = side.getByRole("button", { name: "固定中（押すと外す）" });
  await expect(locked).toHaveAttribute("aria-pressed", "true");
  // 固定中は削除できない
  await expect(side.getByRole("button", { name: "削除" })).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(lock).toHaveAttribute("aria-pressed", "false");
  await expect(side.getByRole("button", { name: "削除" })).toBeEnabled();
  // くわしい設定には、固定はもう無い（形だけ）
  await side.getByRole("button", { name: /^くわしい設定/ }).click();
  await expect(side.getByRole("radio", { name: "四角い区画" })).toBeVisible();
  await expect(side.getByRole("button", { name: /^固定/ })).toHaveCount(1);
});

test("ファイルのメニューは名前と説明の印だけを並べ、カーソルを合わせた項目の説明を横に出す。新規作成はすぐ白紙のタブを作り、始め方は白紙とファイルの 2 つ", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const file = page.getByRole("button", { name: "ファイル", exact: true });
  await file.click();
  const newItem = page.getByRole("menuitem", { name: "新規作成" });
  await expect(newItem).toBeVisible();
  // 説明は読み上げ用の説明として持つ
  await expect(newItem).toHaveAccessibleDescription(
    /白紙のマップを新しいタブで作ります/,
  );
  // カーソルを合わせた項目の説明だけを、横に出す
  const bubble = page.locator("body > [data-studio-popup][aria-hidden]");
  await page.getByRole("menuitem", { name: "作り方の見本を見る" }).hover();
  await expect(bubble).toHaveText(
    /案内マップの作り方の例（KCG本館）を、新しいタブで開きます/,
  );
  await expect(bubble).toHaveCount(1);
  await newItem.hover();
  await expect(bubble).toHaveText(/白紙のマップを新しいタブで作ります/);
  // 矢印キーで移ったときも出る
  await page.keyboard.press("ArrowDown");
  await expect(bubble).toHaveText(
    /案内マップの作り方の例（KCG本館）を、新しいタブで開きます/,
  );
  await page.keyboard.press("ArrowUp");
  await expect(bubble).toHaveText(/白紙のマップを新しいタブで作ります/);
  // 説明のチップ（ボタン）は、ファイルの横には置かない
  await expect(
    page.getByRole("button", { name: "ファイルの説明" }),
  ).toHaveCount(0);

  // 新規作成：階あり・階なしを聞かずに、白紙のタブ（1F）を作る
  await newItem.click();
  await expect(
    page.getByRole("tablist", { name: "マップのタブ" }).getByRole("tab"),
  ).toHaveCount(2);
  await expect(floorTab(page, "1F")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // 始め方のカード：見本から始めるは無く、白紙から作る・ファイルを読み込むの 2 つ
  const start = page.getByRole("region", { name: "案内マップを作りましょう" });
  await expect(
    start.getByRole("button", { name: /^白紙から作る/ }),
  ).toBeVisible();
  await expect(
    start.getByRole("button", { name: /^ファイルを読み込む/ }),
  ).toBeVisible();
  await expect(start.getByRole("button", { name: /見本/ })).toHaveCount(0);
  await expect(
    start.getByRole("button", { name: /階のない|建物を/ }),
  ).toHaveCount(0);
  await start.getByRole("button", { name: /^白紙から作る/ }).click();
  await expect(start).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "部屋・区画" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("マップのタブにカーソルを合わせると右上に × が出て、確かめてから削除する（タブで Delete キーでも）", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const mapTabs = page
    .getByRole("tablist", { name: "マップのタブ" })
    .getByRole("tab");
  // タブが 1 つのときは × を出さない（最後の 1 つは消せない）
  await mapTabs.first().hover();
  await expect(page.getByRole("button", { name: /のタブを削除$/ })).toHaveCount(
    0,
  );

  await page.getByRole("button", { name: "新しいマップのタブを追加" }).click();
  await expect(mapTabs).toHaveCount(2);
  const second = mapTabs.nth(1);
  const secondName = (await second.textContent())?.trim() ?? "";
  const close = page.getByRole("button", {
    name: `「${secondName}」のタブを削除`,
  });
  // カーソルを合わせたときだけ見える
  await mapTabs.first().hover();
  await expect(close).toHaveCSS("opacity", "0");
  await second.hover();
  await expect(close).toHaveCSS("opacity", "1");

  // キャンセルすると消えない
  await close.click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText(
    `「${secondName}」のタブを削除します。よろしいですか？`,
  );
  await confirm.getByRole("button", { name: "キャンセル" }).click();
  await expect(mapTabs).toHaveCount(2);

  // 削除するを押すと消える
  await second.hover();
  await close.click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(mapTabs).toHaveCount(1);

  // キーボード：タブにフォーカスして Delete でも、同じ確認が出る
  await page.getByRole("button", { name: "新しいマップのタブを追加" }).click();
  await expect(mapTabs).toHaveCount(2);
  await mapTabs.nth(1).focus();
  await page.keyboard.press("Delete");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(mapTabs).toHaveCount(1);
});

test("作り方の見本は、いつも新しいタブで開き、見本の案内の帯は出さない。見本のタブを保存・書き出すときは確かめる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const mapTabs = page
    .getByRole("tablist", { name: "マップのタブ" })
    .getByRole("tab");
  const file = page.getByRole("button", { name: "ファイル", exact: true });
  // 白紙のタブにいても、見本はそのタブを置き換えず、新しいタブで開く
  await file.click();
  await page.getByRole("menuitem", { name: "新規作成" }).click();
  await expect(mapTabs).toHaveCount(2);
  await file.click();
  await page.getByRole("menuitem", { name: "作り方の見本を見る" }).click();
  await expect(mapTabs).toHaveCount(3);
  await expect(
    page.getByRole("tab", { name: "見本（KCG本館）", exact: true }),
  ).toHaveAttribute("aria-selected", "true");

  // 見本の案内の帯（見どころ）は出さない
  await expect(page.getByRole("region", { name: "作り方の見本" })).toHaveCount(
    0,
  );

  // 見本のタブを保存するときは確かめる（キャンセルすると保存しない）
  await saveButton(page).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText(
    "これは作り方の見本です。このまま保存すると",
  );
  await confirm.getByRole("button", { name: "キャンセル" }).click();
  await expect(saveButton(page)).not.toHaveAccessibleName("保存しました");
  // ⌘S でも同じ
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByRole("alertdialog")).toContainText(
    "これは作り方の見本です",
  );
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "キャンセル" })
    .click();

  // 書き出すときも、見本のタブを選ぶと確かめる
  await page.getByRole("button", { name: "書き出す", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /見本（KCG本館）/ })
    .click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "これは作り方の見本です。書き出したファイル",
  );
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "キャンセル" })
    .click();

  // 自分のマップのタブに戻れる
  await mapTabs.first().click();
  await expect(mapTabs.first()).toHaveAttribute("aria-selected", "true");
});

test("作り方の見本のタブだけ、地図の物にカーソルを合わせると、その作り方が出る", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const howTo = page.locator("[data-sample-howto]");
  const panelOf = (floor: string) =>
    page.getByRole("tabpanel", { name: floor, exact: true });

  // 自分のマップのタブでは出さない
  await floorTab(page, "3F").click();
  await panelOf("3F").getByText("男子トイレ", { exact: true }).hover();
  await expect(howTo).toHaveCount(0);

  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("menuitem", { name: "作り方の見本を見る" }).click();
  await floorTab(page, "3F").click();

  // 種類の色の部屋：道具・名前・色の選び方
  await panelOf("3F").getByText("男子トイレ", { exact: true }).hover();
  await expect(howTo).toContainText("作り方：男子トイレ（種類の色）");
  await expect(howTo).toContainText("「部屋・区画」（R）");
  await expect(howTo).toContainText("「色」で「トイレ（男性）」を選びます");

  // 文字
  await panelOf("3F").getByText("KCG本館３F", { exact: true }).hover();
  await expect(howTo).toContainText("作り方：文字");

  // 地図の外に出ると消える
  await page.mouse.move(5, 5);
  await expect(howTo).toHaveCount(0);

  // プレビュー中は出さない
  await page
    .getByRole("radiogroup", { name: "表示の切り替え" })
    .getByRole("radio", { name: "プレビュー" })
    .click();
  const preview = page
    .locator("[data-guest-preview]")
    .getByRole("img", { name: "案内マップ" });
  await expect(preview).toBeVisible();
  await preview.hover();
  await expect(howTo).toHaveCount(0);
});

test("階を削除すると、タブのときと同じく「削除しました」と「元に戻す」が出て、その階と中身を元の位置に戻せる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const floorTabs = page.getByRole("tablist", { name: /階/ }).getByRole("tab");
  const before = await floorTabs.allTextContents();

  // 3F を消す（何も選んでいないときの右の設定の「削除」）
  await floorTab(page, "3F").click();
  await page
    .locator("aside")
    .getByRole("button", { name: "削除", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "削除する" })
    .click();
  await expect(floorTab(page, "3F")).toHaveCount(0);
  const toast = page
    .getByRole("status")
    .filter({ hasText: "階「3F」を削除しました" });
  await expect(toast).toBeVisible();

  // 元に戻すと、同じ位置に戻り、中身（3F の部屋）も戻る
  await toast.getByRole("button", { name: "元に戻す" }).click();
  await expect(floorTab(page, "3F")).toBeVisible();
  await expect(floorTabs).toHaveText(before);
  await floorTab(page, "3F").click();
  await expect(
    page
      .getByRole("tabpanel", { name: "3F", exact: true })
      .getByText("マジック体験", { exact: true }),
  ).toBeVisible();
  await expect(toast).toHaveCount(0);
});

test("プレビューは、ゲストページの「案内マップ」と同じ部品で出す（目的地を選ぶと同じ道順が出る）", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await page
    .getByRole("radiogroup", { name: "表示の切り替え" })
    .getByRole("radio", { name: "プレビュー" })
    .click();
  const preview = page.locator("[data-guest-preview]");
  // ゲストページと同じ見出し・目的地の選択・階の切り替え
  await expect(
    preview.getByRole("heading", { level: 2, name: "案内マップ" }),
  ).toBeVisible();
  await expect(preview.getByRole("img", { name: "案内マップ" })).toBeVisible();
  await expect(
    page.getByText("ゲストページの案内マップと同じ表示です"),
  ).toBeVisible();
  // 目的地を選ぶと、ゲストページと同じく道順が出る
  await preview.getByRole("button", { name: /目的地/ }).click();
  await page
    .getByRole("option", { name: "男子・女子トイレ", exact: true })
    .first()
    .click();
  await expect(preview.getByRole("list", { name: "道順" })).toBeVisible();
  await expect(preview.getByText(/で 1F → 2F$/)).toBeVisible();
});

test("左の「色」は、範囲の道具・区域を選んでいるときは範囲の色を並べ、選んだ色で範囲を描く。部屋の道具では部屋の色を並べる", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  const rail = page.getByRole("navigation").filter({
    has: page.getByRole("button", { name: "部屋・区画" }),
  });
  const colorButton = rail.getByRole("button", { name: "色", exact: true });
  const picker = page.getByRole("dialog", { name: "色" });

  // 範囲の道具：範囲の色だけを並べる
  const areaTool = page.getByRole("button", { name: "範囲" });
  await areaTool.click();
  await expect(areaTool).toHaveAttribute("aria-pressed", "true");
  await colorButton.click();
  await expect(picker.getByText("範囲の色", { exact: true })).toBeVisible();
  await expect(
    picker.getByRole("button", { name: "トイレ（男性）", exact: true }),
  ).toHaveCount(0);
  await picker
    .getByRole("button", { name: "若草（芝生・広場）", exact: true })
    .click();
  await drawRoom(page, [178, 151], [382, 241]);
  // 描いた範囲は若草。区域を選んでいるので、右の設定でも若草が選ばれている
  await expect(
    page
      .locator("aside")
      .getByRole("button", { name: "若草（芝生・広場）", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  // 部屋の道具：部屋の色を並べる（範囲の色は出さない）
  const roomTool = page.getByRole("button", { name: "部屋・区画" });
  await roomTool.click();
  await expect(roomTool).toHaveAttribute("aria-pressed", "true");
  await colorButton.click();
  await expect(
    picker.getByRole("button", { name: "トイレ（男性）", exact: true }),
  ).toBeVisible();
  await expect(
    picker.getByRole("button", { name: "若草（芝生・広場）", exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");

  const saved = await saveEditedMap(page);
  expect(saved.layout.objects).toContainEqual(
    expect.objectContaining({ kind: "area", color: "area-sage" }),
  );
});

test("保存ポイントの小さな画像は、地図の色（ゲストページと同じ色の変数）を実際の色に置き換えて描く", async ({
  page,
}) => {
  await open(page);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("menuitem", { name: "保存ポイント" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "いまの状態を保存" }).click();
  const thumb = dialog.locator("img").first();
  await expect(thumb).toBeVisible();
  const svg = decodeURIComponent((await thumb.getAttribute("src")) ?? "");
  // 画像の中では CSS の変数が効かないので、変数のまま残っていない（色の書き方は CSS の組み立てで変わるので問わない）
  expect(svg).toContain("<rect");
  expect(svg).not.toContain("var(--guest-map");
});
