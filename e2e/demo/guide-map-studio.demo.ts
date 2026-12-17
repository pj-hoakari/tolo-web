import { expect, type Page, test } from "@playwright/test";
import { DemoActor } from "./demo-actor";
import { guideMapEventId, guideMapSkipReason, remoteBaseURL } from "./target";

// 発表で流す「案内マップ・スタジオ」の紹介動画を撮る（1 本・約 3 分）。
//   pnpm test:e2e:demo
// 動画は test-results/ の中の video.webm。場面の区切りの秒数は chapters.txt に残る（字幕を入れる目安）。
//
// 流れ
//  1. 白紙の地図を作る：部屋を描いて名前と種類を付け、目印を置く
//  2. 階をつなぐ：階を増やし、エレベーターを置くと全部の階に出る
//  3. 見本の地図：KCG本館（1F〜6F）を見て、お客さんの見え方をプレビューする
//  4. 混雑を避けた誘導：目的地までの道を出し、エレベーターを混ませると道が変わる
//  5. まとめて設定：並んだエレベーターをグループにして、名前を一緒に変える
//  6. 右クリックで、使っていない部屋を案内から外す
//  7. 確かめる：チェック・つなぎ・一覧
//  8. 保存して、ゲストページの案内マップで確かめる

const editPath = `/event/${guideMapEventId}/management/guide-map/edit`;
const guestPath = `/event/${guideMapEventId}/guest`;

const floorTab = (page: Page, name: string) =>
  page
    .getByRole("tablist", { name: "階のタブ" })
    // 道がある階は名前に印が付くので、前方一致で探す
    .getByRole("tab", { name: new RegExp(`^${name}`) });
const mapPanel = (page: Page, floor: string) =>
  page.getByRole("tabpanel", { name: floor, exact: true });
const nameField = (page: Page) =>
  page.getByRole("textbox", { name: "名前", exact: true });
const tool = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "道具" }).getByRole("button", {
    name,
    exact: true,
  });
const saveButton = (page: Page) =>
  page
    .locator("[data-guide-map-toolbar]")
    .getByRole("button", { name: /^保存(?!ポイント)/ });

test("案内マップ・スタジオの紹介", async ({ page }, testInfo) => {
  test.skip(!guideMapEventId, guideMapSkipReason);
  const demo = new DemoActor(page);
  await demo.install();
  await page.goto(editPath);
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await page.mouse.move(720, 460);
  await demo.wait(1500);

  /** 地図の描画面の左上からの位置 */
  const at = async (floor: string, x: number, y: number) => {
    const box = await mapPanel(page, floor).boundingBox();
    if (!box) throw new Error("地図の描画面がありません");
    return { x: box.x + x, y: box.y + y };
  };
  /** 道具を選ぶ。道具の列にカーソルを置いたままだと説明が開くので、押したら地図の方へ外す */
  const pickTool = async (name: string) => {
    await demo.press(tool(page, name));
    const panel = await mapPanel(page, "1F").boundingBox();
    if (panel) await demo.glide(panel.x + 300, panel.y + 300, 400);
  };
  const deselect = async () => {
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await demo.wait(300);
  };
  const room = async (
    from: [number, number],
    to: [number, number],
    title: string,
  ) => {
    await pickTool("部屋・区画");
    await demo.drag(await at("1F", ...from), await at("1F", ...to), 800);
    await demo.type(nameField(page), title);
    await expect(
      mapPanel(page, "1F").getByText(title, { exact: true }),
    ).toBeVisible();
  };

  // ---- 1. 白紙の地図を作る ----
  demo.chapter("1. 白紙の地図を作る");
  await demo.press(page.getByRole("button", { name: "ファイル" }));
  await demo.wait(600);
  await demo.press(page.getByRole("menuitem", { name: /^新規作成/ }));
  await demo.wait(900);
  await demo.press(page.getByRole("button", { name: /^建物（階あり）/ }));
  await expect(floorTab(page, "1F")).toBeVisible();
  await expect(floorTab(page, "2F")).toHaveCount(0);
  await demo.wait(1200);
  await demo.press(
    page
      .getByRole("region", { name: "案内マップを作りましょう" })
      .getByRole("button", { name: "閉じる" }),
  );

  await room([120, 100], [280, 220], "受付");
  // 受付は「受付・案内」の種類にする（色とマークが付き、お客さんの画面と同じ見た目になる）
  await demo.press(page.getByRole("button", { name: /^種類を選ぶ/ }));
  await demo.wait(500);
  await demo.press(
    page.getByRole("button", { name: "受付・案内", exact: true }),
  );
  await demo.wait(900);
  await deselect();
  await room([320, 100], [480, 220], "101教室");
  await deselect();
  await room([520, 100], [680, 220], "102教室");
  await deselect();
  await room([720, 100], [840, 220], "トイレ");
  await demo.press(page.getByRole("button", { name: /^種類を選ぶ/ }));
  await demo.wait(500);
  await demo.press(
    page.getByRole("button", { name: "トイレ（男女）", exact: true }),
  );
  await demo.wait(900);
  await deselect();

  await pickTool("目印（ピン）");
  const entrance = await at("1F", 200, 400);
  await demo.clickAt(entrance.x, entrance.y);
  await demo.type(nameField(page), "入口");
  await expect(
    mapPanel(page, "1F").getByText("入口", { exact: true }),
  ).toBeVisible();
  await deselect();
  await demo.wait(1200);

  // ---- 2. 階をつなぐ ----
  demo.chapter("2. 階を増やし、エレベーターでつなぐ");
  await demo.press(page.getByRole("button", { name: "フロアを追加" }));
  await expect(floorTab(page, "2F")).toBeVisible();
  await demo.wait(1200);
  await demo.press(floorTab(page, "1F"));
  await expect(floorTab(page, "1F")).toHaveAttribute("aria-selected", "true");
  await pickTool("階段・EV");
  await demo.press(
    page
      .getByRole("radiogroup", { name: "置く種類" })
      .getByRole("radio", { name: "エレベーター", exact: true }),
  );
  const elevatorAt = await at("1F", 440, 380);
  await demo.clickAt(elevatorAt.x, elevatorAt.y);
  await expect(nameField(page)).toHaveValue("エレベーター");
  await demo.wait(1200);
  await deselect();
  // 全部の階の同じ位置に置かれる
  await demo.press(floorTab(page, "2F"));
  await expect(
    mapPanel(page, "2F").getByText("エレベーター", { exact: true }),
  ).toBeVisible();
  await demo.wait(2200);
  await demo.press(floorTab(page, "1F"));
  await demo.wait(800);

  // ---- 3. 見本の地図 ----
  demo.chapter("3. 見本の地図（KCG本館）とプレビュー");
  await demo.press(
    page
      .getByRole("tablist", { name: "マップのタブ" })
      .getByRole("tab", { name: "マップ1" }),
  );
  await expect(floorTab(page, "6Fホール")).toBeVisible();
  await demo.wait(1200);
  for (const floor of ["2F", "3F"]) {
    await demo.press(floorTab(page, floor));
    await demo.wait(1300);
  }
  await demo.press(floorTab(page, "1F"));
  await demo.wait(600);
  const viewMode = page.getByRole("radiogroup", { name: "表示の切り替え" });
  await demo.press(viewMode.getByRole("radio", { name: "プレビュー" }));
  await expect(page.getByText("プレビュー中", { exact: true })).toBeVisible();
  await demo.wait(2400);
  await demo.press(viewMode.getByRole("radio", { name: "編集" }));
  await demo.wait(600);

  // ---- 4. 混雑を避けた誘導 ----
  demo.chapter("4. 混雑を避けた誘導（プレビュー）");
  const side = page.getByRole("complementary");
  await demo.press(side.getByRole("tab", { name: "誘導" }));
  await demo.wait(900);
  await demo.press(side.getByRole("button", { name: /目的地/ }));
  await demo.wait(600);
  await demo.press(page.getByRole("option", { name: "教室（3F）" }).first());
  const toThirdFloor = page.getByText(/エレベーターで3Fへ/).first();
  await expect(toThirdFloor).toBeVisible();
  await demo.wait(2400);
  await demo.press(floorTab(page, "3F"));
  await demo.wait(2200);
  await demo.press(floorTab(page, "1F"));
  await demo.wait(800);
  // いま使っているエレベーターを混ませると、別のエレベーターへの道に変わる
  await demo.press(side.getByRole("button", { name: /^混雑を試す/ }));
  await demo.wait(900);
  await demo.press(
    side.getByRole("button", { name: "エレベーター 2", exact: true }),
  );
  await expect(toThirdFloor).toBeVisible();
  await demo.wait(3500);
  await demo.press(side.getByRole("button", { name: "リセット" }));
  await expect(page.getByText(/エレベーターで3Fへ/)).toHaveCount(0);
  await demo.wait(800);
  await demo.press(side.getByRole("tab", { name: "設定" }));
  await demo.wait(600);

  // ---- 5. まとめて設定（グループ） ----
  demo.chapter("5. 並んだエレベーターをグループにする");
  const elevators = mapPanel(page, "1F").getByText("エレベーター", {
    exact: true,
  });
  await expect(elevators).toHaveCount(3);
  // ラベルの少し上がエレベーターのマーク。Shift を押しながら 3 つ選ぶ
  for (let i = 0; i < 3; i++) {
    const label = await elevators.nth(i).boundingBox();
    if (!label) throw new Error("エレベーターが見つかりません");
    await demo.clickAt(label.x + label.width / 2, label.y - 20, {
      modifiers: i === 0 ? [] : ["Shift"],
    });
  }
  await expect(
    page.getByRole("heading", { name: "選択中（3件）" }),
  ).toBeVisible();
  await demo.wait(900);
  await demo.press(
    page.getByRole("button", { name: "グループにする（設定をまとめる）" }),
  );
  await demo.wait(1500);
  // 1 つを選んで名前を変えると、グループの全部が変わる
  await deselect();
  const first = await elevators.first().boundingBox();
  if (!first) throw new Error("エレベーターが見つかりません");
  await demo.clickAt(first.x + first.width / 2, first.y - 20);
  await expect(page.getByText(/グループ：エレベーター 3つ/)).toBeVisible();
  await demo.wait(1200);
  await demo.type(nameField(page), "EV");
  await expect(
    mapPanel(page, "1F").getByText("EV", { exact: true }),
  ).toHaveCount(3);
  await demo.wait(1800);
  await deselect();

  // ---- 6. 右クリックで案内から外す ----
  demo.chapter("6. 右クリックで、使っていない部屋を案内から外す");
  await demo.press(floorTab(page, "2F"));
  await demo.wait(900);
  await demo.press(
    mapPanel(page, "2F").getByText("職員室", { exact: true }).first(),
    { button: "right" },
  );
  await demo.wait(900);
  await demo.press(page.getByRole("menuitem", { name: /^案内から外す/ }));
  await expect(
    page.getByRole("button", { name: /案内から外しています/ }),
  ).toBeVisible();
  await demo.wait(2400);
  await deselect();

  // ---- 7. 確かめる ----
  demo.chapter("7. チェック・つなぎ・一覧で確かめる");
  for (const name of [/^チェック/, /^つなぎ/, /^一覧/]) {
    await demo.press(page.getByRole("button", { name }).first());
    await expect(page.getByRole("dialog")).toBeVisible();
    await demo.wait(2800);
    await demo.press(
      page
        .getByRole("dialog")
        .getByRole("button", { name: "閉じる", exact: true })
        .last(),
    );
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await demo.wait(500);
  }

  // ---- 8. 保存して、ゲストページで確かめる ----
  demo.chapter("8. 保存して、ゲストページの案内マップで確かめる");
  await demo.press(saveButton(page));
  await expect(saveButton(page)).toHaveAccessibleName("保存しました");
  await demo.wait(1800);
  if (!remoteBaseURL) {
    await page.goto(guestPath);
    const guideMap = page.locator("section").filter({
      has: page.getByRole("heading", { level: 2, name: "案内マップ" }),
    });
    await expect(guideMap).toBeVisible();
    await demo.hover(guideMap.getByRole("heading", { name: "案内マップ" }));
    await demo.wait(1200);
    await demo.press(page.getByRole("button", { name: /目的地/ }));
    await demo.wait(800);
    // 案内から外した職員室（2F）は、目的地に出ない
    await expect(page.getByRole("option", { name: /職員室.*2F/ })).toHaveCount(
      0,
    );
    await demo.press(page.getByRole("option", { name: /教室/ }).first());
    await demo.wait(3500);
  }

  demo.chapter("おわり");
  await demo.attachChapters(testInfo);
});
