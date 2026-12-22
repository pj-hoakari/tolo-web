import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  type BrowserContext,
  expect,
  type Page,
  type Route,
  test,
} from "@playwright/test";
import type { DetectionSettings } from "@/features/tenant/detection/stores/detectionStore";
import { detectionSettingsStorageKey } from "@/features/tenant/observation/utils/persistedDetectionSettings";
import {
  createStaffStorageScope,
  scopeStaffStorageKey,
} from "@/lib/pwa/staff-storage";
import {
  sampleEdgeDevicesWire,
  sampleObservationDevicesWire,
} from "@/mocks/fixtures/edges";
import type { MockRouterOverrides } from "@/mocks/router";
import { selectRadio, tabTo } from "./keyboard-helpers";

test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

const code = (page: Page) =>
  page.getByRole("textbox", { name: "解除コード", exact: true });
const confirmation = (page: Page) =>
  page.getByRole("textbox", { name: "解除コード（確認）" });
const lockButton = (page: Page) =>
  page.getByRole("button", { name: "画面ロック" });

const setUpUnlockCode = async (page: Page, value: string) => {
  await code(page).fill(value);
  await confirmation(page).fill(value);
  await page.getByRole("button", { name: "設定して解除" }).click();
  await expect(lockButton(page)).toBeVisible();
};

const unlockPage = async (page: Page, value: string) => {
  await code(page).fill(value);
  await page.getByRole("button", { name: "ロック解除" }).click();
  await expect(lockButton(page)).toBeVisible();
};

const startButton = (page: Page) =>
  page.getByRole("button", { name: "カメラを起動" });
const stopButton = (page: Page) =>
  page.getByRole("button", { name: "停止", exact: true });
const lineName = (page: Page) =>
  page.getByRole("textbox", { name: "選択ラインの名前" });
const linePoint = (page: Page) =>
  page.getByRole("button", { name: /選択ラインの観測点/ });
const assignPoint = async (page: Page, name: string) => {
  await linePoint(page).click();
  await page.getByRole("option", { name, exact: true }).click();
};
const lineButtons = (page: Page) =>
  page.getByRole("button", { name: /(?:を編集|の編集を終了)$/ });
const wakeToggle = (page: Page) =>
  page.getByRole("button", { name: "画面の常時点灯" });
const wakeAlert = (page: Page) => page.getByRole("main").getByRole("alert");
const presetGroup = (page: Page, title: string) =>
  page
    .locator("div")
    .filter({ has: page.getByRole("radiogroup", { name: title }) })
    .last();
const lineCreationToggle = (page: Page) =>
  page.getByRole("radio", { name: "ライン生成" });
const areaWidth = (page: Page) =>
  page.getByRole("spinbutton", { name: "選択ラインのエリアの幅（%）" });
const areaOverlapWarning = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "エリアが重なっています" });

const canvasPoint = async (page: Page, u: number, v: number) => {
  const canvas = page.locator("canvas").first();
  await canvas.evaluate((element) =>
    element.scrollIntoView({ block: "center" }),
  );
  const box = await canvas.boundingBox();
  if (!box) throw new Error("canvas is not visible");
  return { x: box.x + box.width * u, y: box.y + box.height * v };
};

const dragOnCanvas = async (
  page: Page,
  from: [number, number],
  to: [number, number],
) => {
  const start = await canvasPoint(page, ...from);
  const end = await canvasPoint(page, ...to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
};

const addLine = async (page: Page) => {
  await lineCreationToggle(page).click();
  await dragOnCanvas(page, [0.2, 0.2], [0.5, 0.3]);
  await expect(page.getByRole("radio", { name: "編集モード" })).toBeChecked();
};

const overrideMock = async (
  page: Page,
  overrides: Pick<
    MockRouterOverrides,
    | "devices"
    | "listObservationPointsError"
    | "heartbeatError"
    | "reportMeasurementsError"
  >,
) => {
  await page.evaluate(
    (value) => {
      sessionStorage.setItem("msw:overrides", value);
      window.dispatchEvent(new Event("msw:overrides"));
    },
    JSON.stringify({ devices: sampleEdgeDevicesWire, ...overrides }),
  );
};

const holdModelRequest = async (context: BrowserContext) => {
  const held = Promise.withResolvers<Route>();
  await context.route("**/models/*.onnx", held.resolve);
  return () => held.promise;
};

test.beforeEach(async ({ page, context }) => {
  // 推論はモックに置き換えるため、有効な ONNX バイナリは不要。
  // 各テストの context.route で取得失敗や待機状態に上書きできる。
  await context.route("**/models/*.onnx", (route) =>
    route.fulfill({
      contentType: "application/octet-stream",
      body: "mock-model",
    }),
  );
  // このファイルのテストはローカルカメラ（dev モード）を対象にする。
  // 委任カメラを外しておき、ESP モードの自動接続とタブは
  // observation-multi-camera.spec.ts で確認する。
  await page.addInitScript((devices) => {
    if (!sessionStorage.getItem("msw:overrides")) {
      sessionStorage.setItem("msw:overrides", JSON.stringify({ devices }));
    }
  }, sampleEdgeDevicesWire);
  await page.goto("/event/test/observation/8c1f0e2a5d4b3c6e");
  await expect(
    page.getByText("テストテナント 観測ページ", { exact: true }),
  ).toBeVisible();
});

test("AUTH_MOCKING では、この端末で観測する導線を出さない", async ({
  page,
}) => {
  await setUpUnlockCode(page, "1234");
  await expect(
    page.getByRole("button", { name: "カメラを起動" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "この端末で観測する" }),
  ).toHaveCount(0);
});

test("ESP カメラが紐づいていない観測ページは PC カメラを使い、その理由を示す", async ({
  page,
}) => {
  await setUpUnlockCode(page, "1234");

  await expect(page.getByText("使うカメラ: この PC のカメラ")).toBeVisible();
  await expect(page.getByText("ESP カメラが紐づいていません")).toBeVisible();
  await expect(
    page.getByRole("radio", { name: /ESP カメラ|この PC のカメラ/ }),
  ).toHaveCount(0);
});

test.describe("画面ロック", () => {
  test("初めて観測ページを開くと解除コードの設定を求められページは操作できない", async ({
    page,
  }) => {
    await expect(
      page.getByRole("heading", { level: 2, name: "解除コードを設定" }),
    ).toBeVisible();
    await expect(
      page.locator("[inert]").getByText("カメラを起動", { exact: true }),
    ).toHaveCount(1);
  });

  test("ロック中は Tab キーでヘッダーや画面の常時点灯にも移動できない", async ({
    page,
  }) => {
    await expect(
      page.getByRole("heading", { level: 2, name: "解除コードを設定" }),
    ).toBeVisible();
    const reached = new Set<string>();
    for (let i = 0; i < 20; i++) {
      await page.keyboard.press("Tab");
      reached.add(
        await page.evaluate(
          () =>
            document.activeElement?.getAttribute("aria-label") ??
            document.activeElement?.textContent?.trim() ??
            "",
        ),
      );
    }

    expect(reached).toContain("設定して解除");
    expect(reached).not.toContain("アプリをインストール");
    expect(reached).not.toContain("言語を切り替え");
    expect(reached).not.toContain("テーマを切り替え");
    expect(reached).not.toContain("イベント管理へ戻る");
    expect(reached).not.toContain("メンバー管理");
    expect(reached).not.toContain("画面の常時点灯");
  });

  test("4 文字未満の解除コードを設定しようとすると文字数不足のエラーが表示される", async ({
    page,
  }) => {
    await code(page).fill("123");
    await confirmation(page).fill("123");
    await page.getByRole("button", { name: "設定して解除" }).click();

    await expect(
      page.getByText("解除コードは4文字以上で入力してください"),
    ).toBeVisible();
    await expect(lockButton(page)).toBeHidden();
  });

  test("確認用の解除コードが一致しないと不一致のエラーが表示される", async ({
    page,
  }) => {
    await code(page).fill("1234");
    await confirmation(page).fill("1235");
    await page.getByRole("button", { name: "設定して解除" }).click();

    await expect(
      page.getByText("確認用の解除コードが一致しません"),
    ).toBeVisible();
    await expect(lockButton(page)).toBeHidden();
  });

  test("解除コードを設定するとロックが解除されページを操作できるようになる", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");

    await expect(page.locator("[inert]")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "カメラを起動" }),
    ).toBeEnabled();
  });

  test("画面ロックを押すとロック中になり設定済みの解除コードで解除できる", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");

    await lockButton(page).click();
    await expect(
      page.getByRole("heading", { level: 2, name: "画面ロック中" }),
    ).toBeVisible();

    await code(page).fill("1234");
    await page.getByRole("button", { name: "ロック解除" }).click();
    await expect(lockButton(page)).toBeVisible();
  });

  test("ロック中に誤った解除コードを入力するとエラーが表示されロックは解除されない", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");
    await lockButton(page).click();

    await code(page).fill("9999");
    await page.getByRole("button", { name: "ロック解除" }).click();

    await expect(page.getByText("解除コードが正しくありません")).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "画面ロック中" }),
    ).toBeVisible();
  });

  test("解除コードを設定した後に再読み込みするとロック中の状態で開く", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");

    await page.reload();

    await expect(
      page.getByRole("heading", { level: 2, name: "画面ロック中" }),
    ).toBeVisible();
    await expect(confirmation(page)).toHaveCount(0);
  });

  test("ロック中に 4 文字未満の解除コードで解除しようとすると文字数不足のエラーが表示される", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");
    await lockButton(page).click();

    await code(page).fill("123");
    await page.getByRole("button", { name: "ロック解除" }).click();

    await expect(
      page.getByText("解除コードは4文字以上で入力してください"),
    ).toBeVisible();
    await expect(lockButton(page)).toBeHidden();
  });

  test("ロック中に解除コード入力欄で Enter を押すと解除コードが送信される", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");
    await lockButton(page).click();

    await code(page).fill("1234");
    await code(page).press("Enter");

    await expect(lockButton(page)).toBeVisible();
  });

  test("解除コードはイベントごとに設定する", async ({ page }) => {
    await setUpUnlockCode(page, "1234");

    await page.goto("/event/other/observation/8c1f0e2a5d4b3c6e");

    await expect(
      page.getByRole("heading", { level: 2, name: "解除コードを設定" }),
    ).toBeVisible();
  });
});

test.describe("検出設定", () => {
  test.beforeEach(async ({ page }) => {
    await setUpUnlockCode(page, "1234");
  });

  test("選択ラインの名前を変えるとラインの表示名が変わる", async ({ page }) => {
    await page
      .getByRole("textbox", { name: "選択ラインの名前" })
      .fill("ホールA入口");

    await expect(
      page.getByRole("button", { name: "ホールA入口の編集を終了" }),
    ).toBeVisible();
  });

  for (const { preset, field, value } of [
    { preset: "厳しめ", field: "検出感度", value: "0.3" },
    { preset: "追従優先", field: "追跡のつながりやすさ", value: "0.95" },
    { preset: "省負荷", field: "検出間隔 ms", value: "250" },
  ]) {
    test(`プリセット「${preset}」を選ぶと詳細調整の「${field}」が ${value} になる`, async ({
      page,
    }) => {
      await page.getByRole("radio", { name: preset }).click();
      await page.getByRole("button", { name: "詳細調整" }).click();

      await expect(page.getByRole("spinbutton", { name: field })).toHaveValue(
        value,
      );
    });
  }

  for (const { field, input, value } of [
    { field: "検出感度", input: "5", value: "1" },
    { field: "検出感度", input: "0", value: "0.05" },
    { field: "追跡のつながりやすさ", input: "0", value: "0.1" },
    { field: "検出間隔 ms", input: "2000", value: "1000" },
    { field: "検出間隔 ms", input: "123.6", value: "124" },
  ]) {
    test(`詳細調整の「${field}」に ${input} を入れると ${value} に丸められる`, async ({
      page,
    }) => {
      await page.getByRole("button", { name: "詳細調整" }).click();
      const spinbutton = page.getByRole("spinbutton", { name: field });

      await spinbutton.fill(input);

      await expect(spinbutton).toHaveValue(value);
    });
  }

  for (const { title, preset, value, standard } of [
    { title: "検出感度", preset: "広め", value: "0.10", standard: "0.15" },
    {
      title: "追跡のつながりやすさ",
      preset: "安定",
      value: "0.60",
      standard: "0.80",
    },
    { title: "検出頻度", preset: "高頻度", value: "50ms", standard: "100ms" },
  ]) {
    test(`「${title}」のプリセット「${preset}」を選ぶと見出しの値が ${value} になり「標準」で ${standard} に戻る`, async ({
      page,
    }) => {
      const group = presetGroup(page, title);
      await expect(group).toContainText(standard);

      await group.getByRole("radio", { name: preset }).click();
      await expect(group).toContainText(value);
      await expect(group.getByRole("radio", { name: preset })).toBeChecked();

      await group.getByRole("radio", { name: "標準" }).click();
      await expect(group).toContainText(standard);
    });
  }

  test("詳細調整を閉じると入力欄が消える", async ({ page }) => {
    const advancedFields = page.getByRole("spinbutton", {
      name: /^(検出感度|追跡のつながりやすさ|検出間隔 ms)$/,
    });
    await page.getByRole("button", { name: "詳細調整" }).click();
    await expect(advancedFields).toHaveCount(3);

    await page.getByRole("button", { name: "詳細調整を閉じる" }).click();

    await expect(advancedFields).toHaveCount(0);
  });

  for (const { input, value } of [
    { input: "0", value: "1" },
    { input: "250", value: "100" },
    { input: "25", value: "25" },
  ]) {
    test(`選択ラインのエリアの幅は既定で 10% で、${input} を入れると ${value} になる`, async ({
      page,
    }) => {
      await expect(areaWidth(page)).toHaveValue("10");

      await areaWidth(page).fill(input);

      await expect(areaWidth(page)).toHaveValue(value);
    });
  }

  test("ラインのエリアを変えたら新しい観測点を割り当てるよう案内する", async ({
    page,
  }) => {
    await expect(
      page.getByText(
        "ラインの位置やエリアの幅を変えたときは、人数の履歴を切り直すために新しい観測点を追加してラインに割り当ててください。",
      ),
    ).toBeVisible();
  });
});

test.describe("カウントライン", () => {
  test.use({ permissions: ["camera"] });

  test.beforeEach(async ({ page, context }) => {
    await context.route("**/models/*.onnx", (route) =>
      route.fulfill({
        path: path.resolve("e2e/fixtures/line-editor.onnx"),
        contentType: "application/octet-stream",
      }),
    );
    await setUpUnlockCode(page, "1234");
    await expect(stopButton(page)).toHaveCount(0);
    await expect(lineCreationToggle(page)).toHaveCount(0);
    await startButton(page).click();
    await expect(page.getByText("検出状態: 検出中")).toBeVisible({
      timeout: 20_000,
    });
    await expect(stopButton(page)).toBeVisible();
    await expect(page.getByRole("radio", { name: "編集モード" })).toBeChecked();
  });

  test("ライン生成モードで映像上をドラッグすると新しいラインが追加され選択される", async ({
    page,
  }) => {
    await lineName(page).fill("ホールA入口");
    await lineCreationToggle(page).click();
    await expect(lineCreationToggle(page)).toBeChecked();

    await dragOnCanvas(page, [0.2, 0.2], [0.5, 0.3]);

    await expect(
      page.getByRole("button", { name: "ライン 2の編集を終了" }),
    ).toBeVisible();
    await expect(lineName(page)).toHaveValue("");
  });

  test("生成ラインの微調整後に生成モードへ戻り、既存ラインは編集モードを維持する", async ({
    page,
  }) => {
    await lineName(page).fill("ホールA入口");
    await addLine(page);
    await dragOnCanvas(page, [0.2, 0.2], [0.2, 0.35]);
    await expect(lineCreationToggle(page)).toBeChecked();

    await page.getByRole("button", { name: "ホールA入口を編集" }).click();
    await expect(page.getByRole("radio", { name: "編集モード" })).toBeChecked();
    await dragOnCanvas(page, [0.7, 0.6], [0.7, 0.8]);
    await expect(page.getByRole("radio", { name: "編集モード" })).toBeChecked();
    await expect(lineName(page)).toHaveValue("ホールA入口");
    await page.getByRole("button", { name: "ホールA入口の編集を終了" }).click();
    await expect(
      page.getByRole("button", { name: "ホールA入口を編集" }),
    ).toBeVisible();
  });

  test("2本目のラインだけの forward 方向をキーボードで反転できる", async ({
    page,
  }) => {
    await selectRadio(
      page,
      page.getByRole("radiogroup", { name: "ライン操作モード" }),
      "ライン生成",
    );
    await dragOnCanvas(page, [0.2, 0.2], [0.5, 0.3]);
    await expect(
      page.getByRole("button", { name: "ライン 2の編集を終了" }),
    ).toBeVisible();

    const key = scopeStaffStorageKey(
      detectionSettingsStorageKey("test", "8c1f0e2a5d4b3c6e", "local-camera"),
      createStaffStorageScope("0123456789abcdef", {
        type: "staff",
        userId: "user-owner",
      }),
    );
    const savedLines = () =>
      page.evaluate((storageKey) => {
        const raw = localStorage.getItem(storageKey);
        return raw ? (JSON.parse(raw) as DetectionSettings).countingLines : [];
      }, key);
    await expect.poll(savedLines).toHaveLength(2);
    const [first, second] = await savedLines();
    expect(second.p1).not.toEqual(second.p2);

    const reverse = page.getByRole("button", { name: "forward方向を反転" });
    await tabTo(page, reverse);
    await page.keyboard.press("Enter");
    await expect
      .poll(savedLines)
      .toEqual([first, { ...second, p1: second.p2, p2: second.p1 }]);
  });

  test("違う観測点のラインのエリアが重なると警告が出て、ラインを離すと警告が消える", async ({
    page,
  }) => {
    await lineName(page).fill("ゲート");
    await assignPoint(page, "入口");
    await lineCreationToggle(page).click();
    await dragOnCanvas(page, [0.2, 0.58], [0.5, 0.58]);
    await expect(page.getByRole("radio", { name: "編集モード" })).toBeChecked();
    await lineName(page).fill("ホール");
    await assignPoint(page, "出口");

    await expect(areaOverlapWarning(page)).toHaveText(
      "「ゲート」と「ホール」のエリアが重なっています。重なった場所にいる人は両方の観測点に数えます。",
    );

    await dragOnCanvas(page, [0.35, 0.58], [0.35, 0.2]);

    await expect(areaOverlapWarning(page)).toHaveCount(0);
  });

  test("重なったラインに同じ観測点を割り当てると、同じ観測点のエリアになり警告が消える", async ({
    page,
  }) => {
    await lineName(page).fill("ゲート");
    await assignPoint(page, "入口");
    await lineCreationToggle(page).click();
    await dragOnCanvas(page, [0.2, 0.58], [0.5, 0.58]);
    await expect(page.getByRole("radio", { name: "編集モード" })).toBeChecked();
    await lineName(page).fill("ホール");
    await assignPoint(page, "出口");
    await expect(areaOverlapWarning(page)).toBeVisible();

    await assignPoint(page, "入口");

    await expect(areaOverlapWarning(page)).toHaveCount(0);
  });

  test("選択ラインのエリアの幅を広げると、離れた違う観測点のラインのエリアと重なって警告が出る", async ({
    page,
  }) => {
    await lineName(page).fill("ゲート");
    await assignPoint(page, "入口");
    await addLine(page);
    await lineName(page).fill("ホール");
    await assignPoint(page, "出口");
    await expect(areaOverlapWarning(page)).toHaveCount(0);

    await areaWidth(page).fill("100");

    await expect(areaOverlapWarning(page)).toBeVisible();
    await page.getByRole("button", { name: "ゲートを編集" }).click();
    await expect(areaWidth(page)).toHaveValue("10");
  });

  test("停止すると停止ボタンとラインのモード切り替えを非表示にする", async ({
    page,
  }) => {
    await stopButton(page).click();
    await expect(page.getByText("検出状態: 停止中")).toBeVisible();
    await expect(stopButton(page)).toHaveCount(0);
    await expect(lineCreationToggle(page)).toHaveCount(0);
    await expect(page.getByRole("radio", { name: "編集モード" })).toHaveCount(
      0,
    );
  });

  test("ラインが 1 本のときは選択ラインを削除できず 2 本あれば削除できる", async ({
    page,
  }) => {
    const deleteButton = page.getByRole("button", { name: "選択ラインを削除" });
    await expect(deleteButton).toBeDisabled();

    await addLine(page);
    await expect(deleteButton).toBeEnabled();
    await deleteButton.click();

    await expect(
      page.getByRole("button", { name: "ライン 2の編集を終了" }),
    ).toHaveCount(0);
    await expect(lineButtons(page)).toHaveCount(1);
    await expect(deleteButton).toBeDisabled();
  });

  test("ラインを初期位置に戻すと追加したラインと名前が消え初期のラインだけになる", async ({
    page,
  }) => {
    await lineName(page).fill("ホールA入口");
    await addLine(page);

    await page.getByRole("button", { name: "ラインを初期位置に戻す" }).click();

    await expect(lineButtons(page)).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "ライン 1の編集を終了" }),
    ).toBeVisible();
    await expect(lineName(page)).toHaveValue("");
  });

  test("ライン一覧のボタンを押すとそのラインが選択される", async ({ page }) => {
    await lineName(page).fill("ホールA入口");
    await addLine(page);
    await expect(lineName(page)).toHaveValue("");

    await page.getByRole("button", { name: "ホールA入口を編集" }).click();

    await expect(lineName(page)).toHaveValue("ホールA入口");
  });
});

test.describe("検出の開始", () => {
  test.use({ permissions: ["camera"] });

  test("モデルファイルなしで検出を開始し、停止・再起動できる", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");

    await startButton(page).click();
    await expect(page.getByText("検出状態: 検出中")).toBeVisible();
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);

    await stopButton(page).click();
    await expect(page.getByText("検出状態: 停止中")).toBeVisible();

    await startButton(page).click();
    await expect(page.getByText("検出状態: 検出中")).toBeVisible();
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });

  test("検出モデルを取得できないときにカメラを起動すると検出状態がエラーになり理由が表示される", async ({
    page,
    context,
  }) => {
    await context.route("**/models/*.onnx", (route) =>
      route.fulfill({ status: 404 }),
    );
    await setUpUnlockCode(page, "1234");

    await page.getByRole("button", { name: "カメラを起動" }).click();

    await expect(page.getByText("検出状態: エラー")).toBeVisible();
    await expect(
      page.getByText(
        "検出モデルの読み込みに失敗しました（404: /models/yolo26n.onnx）",
      ),
    ).toBeVisible();
  });

  test("カメラを起動すると起動中になり停止すると後から検出モデルの取得に失敗してもエラーにならない", async ({
    page,
    context,
  }) => {
    await setUpUnlockCode(page, "1234");
    const heldModelRequest = await holdModelRequest(context);

    await startButton(page).click();
    await expect(page.getByText("検出状態: 起動中")).toBeVisible();
    await expect(page.getByText("起動中…")).toBeVisible();
    await expect(startButton(page)).toBeDisabled();
    await expect(stopButton(page)).toBeEnabled();
    const route = await heldModelRequest();

    await stopButton(page).click();
    await expect(page.getByText("検出状態: 停止中")).toBeVisible();
    const response = page.waitForResponse("**/models/*.onnx");
    await route.fulfill({ status: 404 });
    await response;
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );

    await expect(page.getByText("検出状態: 停止中")).toBeVisible();
    await expect(
      page.getByText("検出モデルの読み込みに失敗しました"),
    ).toHaveCount(0);
  });

  test("検出モデルの取得に失敗した後にもう一度起動すると取得を再試行する", async ({
    page,
    context,
  }) => {
    await setUpUnlockCode(page, "1234");
    let requests = 0;
    await context.route("**/models/*.onnx", (route) => {
      requests += 1;
      return route.fulfill({ status: 404 });
    });
    await expect(page.getByText("検出状態: 停止中")).toBeVisible();
    await expect(stopButton(page)).toHaveCount(0);

    await startButton(page).click();
    await expect(page.getByText("検出状態: エラー")).toBeVisible();
    await expect(stopButton(page)).toHaveCount(0);
    await expect(startButton(page)).toBeEnabled();

    await startButton(page).click();

    await expect.poll(() => requests).toBe(2);
    await expect(page.getByText("検出状態: エラー")).toBeVisible();
    await expect(
      page.getByText(/^検出モデルの読み込みに失敗しました/),
    ).toHaveCount(1);
  });

  test("カメラの使用が拒否されるとブラウザの文言ではなく翻訳済みの理由が表示される", async ({
    page,
  }) => {
    await overrideMock(page, { devices: sampleEdgeDevicesWire });
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(
          new DOMException("Permission denied", "NotAllowedError"),
        );
    });
    await page.reload();
    await setUpUnlockCode(page, "1234");

    await startButton(page).click();

    await expect(page.getByText("検出状態: エラー")).toBeVisible();
    await expect(
      page.getByText(
        "カメラの使用が許可されていません。ブラウザの設定でカメラへのアクセスを許可してください。",
      ),
    ).toBeVisible();
    await expect(page.getByText("Permission denied")).toHaveCount(0);
  });
});

test.describe("計測値の送信", () => {
  test.use({ permissions: ["camera"] });

  const REPORT_INTERVAL_MS = 30_000;

  const sentWindows = (page: Page) => {
    const windows: { windowStart: string; windowEnd: string }[][] = [];
    page.on("request", (request) => {
      if (request.url().includes("/rpc/observation/reportMeasurements")) {
        windows.push(
          request
            .postDataJSON()
            .json.measurements.map(
              ({
                windowStart,
                windowEnd,
              }: {
                windowStart: string;
                windowEnd: string;
              }) => ({ windowStart, windowEnd }),
            ),
        );
      }
    });
    return windows;
  };

  const startEspDetection = async (page: Page) => {
    await overrideMock(page, { devices: sampleObservationDevicesWire });
    await page.reload();
    await unlockPage(page, "1234");
    await expect(page.getByRole("tab").first()).toHaveAttribute(
      "aria-selected",
      "true",
      { timeout: 20_000 },
    );
    await expect
      .poll(
        async () => {
          const labels = await page.getByRole("tab").allTextContents();
          return labels.some((label) =>
            /撮影中|人数を数えています|更新済み/.test(label),
          );
        },
        { timeout: 20_000 },
      )
      .toBe(true);

    await assignPoint(page, "入口");
    await page.getByRole("tab").nth(1).click();
    await assignPoint(page, "出口");
    await page.getByRole("tab").nth(0).click();
  };

  test.beforeEach(async ({ page }) => {
    await page.clock.install();
    await setUpUnlockCode(page, "1234");
  });

  test("送信に失敗したウィンドウの計測値は開始と終了の時刻を変えずに次の送信に含めて再送する", async ({
    page,
  }) => {
    await startEspDetection(page);
    const windows = sentWindows(page);
    await overrideMock(page, {
      reportMeasurementsError: "SERVICE_UNAVAILABLE",
    });
    await page.clock.fastForward(REPORT_INTERVAL_MS);
    await expect.poll(() => windows.length).toBe(1);

    await overrideMock(page, { devices: sampleObservationDevicesWire });
    await page.clock.fastForward(REPORT_INTERVAL_MS);
    await expect.poll(() => windows.length).toBe(2);

    expect(windows[1]).toHaveLength(4);
    expect(windows[1].slice(0, 2)).toEqual(windows[0]);
    expect(windows[1].slice(2).map(({ windowStart }) => windowStart)).toEqual([
      windows[0][0].windowEnd,
      windows[0][1].windowEnd,
    ]);
  });

  test("送信に失敗したウィンドウの計測値は検出を停止して再開した後の送信に含めて再送する", async ({
    page,
  }) => {
    await assignPoint(page, "入口");
    await startButton(page).click();
    await expect(page.getByText("検出状態: 検出中")).toBeVisible();
    const windows = sentWindows(page);
    await overrideMock(page, {
      reportMeasurementsError: "SERVICE_UNAVAILABLE",
    });
    await page.clock.fastForward(REPORT_INTERVAL_MS);
    await expect.poll(() => windows.length).toBe(1);

    await stopButton(page).click();
    await expect(page.getByText("検出状態: 停止中")).toBeVisible();
    await overrideMock(page, {});
    await startButton(page).click();
    await expect(page.getByText("検出状態: 検出中")).toBeVisible();
    await page.clock.fastForward(REPORT_INTERVAL_MS);
    await expect.poll(() => windows.length).toBe(2);

    expect(windows[1]).toHaveLength(2);
    expect(windows[1][0]).toEqual(windows[0][0]);
  });

  test("送信に成功したウィンドウの計測値は次の送信に含めない", async ({
    page,
  }) => {
    await startEspDetection(page);
    const windows = sentWindows(page);
    await page.clock.fastForward(REPORT_INTERVAL_MS);
    await page.clock.fastForward(REPORT_INTERVAL_MS);
    await expect.poll(() => windows.length).toBe(2);

    expect(windows[1]).toHaveLength(2);
    expect(windows[1]).toEqual(
      windows[0].map(() => ({
        windowStart: windows[0][0].windowEnd,
        windowEnd: expect.any(String),
      })),
    );
  });
});

test.describe("登録解除された観測デバイス", () => {
  test.use({ permissions: ["camera"] });

  const REPORT_INTERVAL_MS = 30_000;
  const unregisteredAlert = (page: Page) =>
    page
      .getByRole("alert")
      .filter({ hasText: "この観測デバイスは登録解除されています" });

  const sentRequests = (page: Page) => {
    const sent = { heartbeat: 0, reportMeasurements: 0 };
    page.on("request", (request) => {
      if (request.url().includes("/rpc/observation/heartbeat")) {
        sent.heartbeat++;
      }
      if (request.url().includes("/rpc/observation/reportMeasurements")) {
        sent.reportMeasurements++;
      }
    });
    return sent;
  };

  const fastForwardAndSettle = async (page: Page, ms: number) => {
    await page.clock.fastForward(ms);
    await page.waitForTimeout(1_000);
  };

  const startDetecting = async (page: Page, { linked = true } = {}) => {
    if (linked) await assignPoint(page, "入口");
    await startButton(page).click();
    await expect(page.getByText("検出状態: 検出中")).toBeVisible();
  };

  test.beforeEach(async ({ page }) => {
    await page.clock.install();
  });

  test("観測点の取得を登録解除で断られると登録解除されていると表示し、検出を始めても Heartbeat と計測値を送らない", async ({
    page,
  }) => {
    await overrideMock(page, {
      listObservationPointsError: "PRECONDITION_FAILED",
    });
    await page.reload();
    await setUpUnlockCode(page, "1234");
    const sent = sentRequests(page);

    await expect(unregisteredAlert(page)).toBeVisible();
    await expect(linePoint(page)).toHaveCount(0);
    await startDetecting(page, { linked: false });
    await fastForwardAndSettle(page, REPORT_INTERVAL_MS * 2);

    expect(sent).toEqual({ heartbeat: 0, reportMeasurements: 0 });
  });

  test("Heartbeat を登録解除で断られると登録解除されていると表示し、以後は Heartbeat と計測値を送らない", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");
    const sent = sentRequests(page);
    await overrideMock(page, { heartbeatError: "PRECONDITION_FAILED" });

    await startDetecting(page);
    await expect(unregisteredAlert(page)).toBeVisible();
    await fastForwardAndSettle(page, REPORT_INTERVAL_MS * 2);

    expect(sent).toEqual({ heartbeat: 1, reportMeasurements: 0 });
  });

  test("計測値の送信を登録解除で断られると登録解除されていると表示し、以後は Heartbeat と計測値を送らない", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");
    const sent = sentRequests(page);
    await startDetecting(page);
    await overrideMock(page, {
      reportMeasurementsError: "PRECONDITION_FAILED",
    });

    await page.clock.fastForward(REPORT_INTERVAL_MS);
    await expect.poll(() => sent.reportMeasurements).toBe(1);
    await expect(unregisteredAlert(page)).toBeVisible();
    const heartbeatsUntilUnregistered = sent.heartbeat;
    await overrideMock(page, {});
    await fastForwardAndSettle(page, REPORT_INTERVAL_MS * 2);

    expect(sent).toEqual({
      heartbeat: heartbeatsUntilUnregistered,
      reportMeasurements: 1,
    });
  });
});

test.describe("画面の常時点灯", () => {
  test.use({ permissions: ["screen-wake-lock"] });

  test.beforeEach(async ({ page }) => {
    await setUpUnlockCode(page, "1234");
  });

  test("常時点灯を ON にすると案内が変わり OFF にすると戻る", async ({
    page,
  }) => {
    await expect(wakeToggle(page)).toHaveAttribute("aria-pressed", "false");

    await wakeToggle(page).click();
    await expect(wakeToggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByText("観測中は画面が自動で消灯しません"),
    ).toBeVisible();

    await wakeToggle(page).click();
    await expect(wakeToggle(page)).toHaveAttribute("aria-pressed", "false");
    await expect(
      page.getByText("観測中は画面が自動で消灯しません"),
    ).toHaveCount(0);
  });

  test("常時点灯は Space キーでも切り替えられる", async ({ page }) => {
    await wakeToggle(page).focus();

    await page.keyboard.press("Space");
    await expect(wakeToggle(page)).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("Space");
    await expect(wakeToggle(page)).toHaveAttribute("aria-pressed", "false");
  });
});

test.describe("画面の常時点灯が許可されないとき", () => {
  test.beforeEach(async ({ page }) => {
    await setUpUnlockCode(page, "1234");
  });

  test("常時点灯を ON にしようとすると OFF に戻りエラーが表示される", async ({
    page,
  }) => {
    await wakeToggle(page).click();

    await expect(wakeAlert(page)).toHaveText(
      "画面の常時点灯を有効化できませんでした",
    );
    await expect(wakeAlert(page)).toBeVisible();
    await expect(wakeToggle(page)).toHaveAttribute("aria-pressed", "false");
    await expect(wakeToggle(page)).toHaveText("画面の常時点灯: OFF");
    await expect(
      page.getByText("観測中は画面が自動で消灯しません"),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "観測中に画面が消灯し、観測が中断される可能性があります。タップして ON にしてください",
      ),
    ).toHaveCount(0);
  });

  test("取得失敗のエラーも選択中の言語に合わせて切り替わる", async ({
    page,
  }) => {
    await wakeToggle(page).click();
    await expect(wakeAlert(page)).toHaveText(
      "画面の常時点灯を有効化できませんでした",
    );

    await page.getByRole("button", { name: "言語を切り替え" }).click();
    await page.getByRole("menuitemradio", { name: "English" }).click();

    const englishToggle = page.getByRole("button", {
      name: "Keep the screen awake",
    });
    await expect(wakeAlert(page)).toHaveText("Could not keep the screen awake");
    await expect(englishToggle).toHaveAttribute("aria-pressed", "false");
    await englishToggle.click();
    await expect(wakeAlert(page)).toHaveText("Could not keep the screen awake");
    await expect(englishToggle).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("button", { name: "Change language" }).click();
    await page.getByRole("menuitemradio", { name: "日本語" }).click();

    await expect(wakeAlert(page)).toHaveText(
      "画面の常時点灯を有効化できませんでした",
    );
    await expect(wakeToggle(page)).toHaveAttribute("aria-pressed", "false");
  });
});

test.describe("Screen Wake Lock に対応していないブラウザ", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      delete (Navigator.prototype as { wakeLock?: unknown }).wakeLock;
    });
    await page.reload();
  });

  test("非対応の案内が表示され常時点灯の切り替えは出ない", async ({ page }) => {
    await expect(page.getByRole("note")).toContainText(
      "画面の常時点灯（Screen Wake Lock）に対応していません",
    );
    await expect(wakeToggle(page)).toHaveCount(0);
  });
});

test.describe("端末での計測値の記録", () => {
  const record = {
    eventId: "test",
    edgeDeviceId: "8c1f0e2a5d4b3c6e",
    observationPointId: "a1b2c3d4e5f60718",
    observationPointName: "入口",
    windowStart: "2026-11-11T01:00:00.000Z",
    windowEnd: "2026-11-11T01:00:30.000Z",
    countIn: 3,
    countOut: 1,
    sent: false,
  };

  test("記録した計測値を再読み込みの後も JSON Lines で書き出せる", async ({
    page,
  }) => {
    const hydrationErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error" && /hydrat/i.test(message.text())) {
        hydrationErrors.push(message.text());
      }
    });
    await setUpUnlockCode(page, "1234");
    await page.evaluate(
      ({ value, key }) => {
        localStorage.setItem(key, JSON.stringify([value]));
      },
      {
        value: record,
        key: scopeStaffStorageKey(
          "tolo:observation-measurements:test:8c1f0e2a5d4b3c6e",
          createStaffStorageScope("0123456789abcdef", {
            type: "staff",
            userId: "user-owner",
          }),
        ),
      },
    );
    await page.reload();
    await unlockPage(page, "1234");

    await expect(
      page.getByText("端末の記録: 1 件（未送信 1 件）"),
    ).toBeVisible();
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "記録を書き出す" }).click();
    const download = await downloading;
    const file = await download.path();
    expect(await readFile(file, "utf8")).toBe(`${JSON.stringify(record)}\n`);
    expect(download.suggestedFilename()).toMatch(
      /^observation-test-8c1f0e2a5d4b3c6e-[0-9TZ-]+\.jsonl$/,
    );
    expect(hydrationErrors).toEqual([]);
  });

  test("記録を消すと件数が 0 になる", async ({ page }) => {
    await setUpUnlockCode(page, "1234");
    await page.evaluate(
      ({ value, key }) => {
        localStorage.setItem(key, JSON.stringify([value]));
      },
      {
        value: record,
        key: scopeStaffStorageKey(
          "tolo:observation-measurements:test:8c1f0e2a5d4b3c6e",
          createStaffStorageScope("0123456789abcdef", {
            type: "staff",
            userId: "user-owner",
          }),
        ),
      },
    );
    await page.reload();
    await unlockPage(page, "1234");

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "記録を消す" }).click();

    await expect(
      page.getByText("端末の記録: 0 件（未送信 0 件）"),
    ).toBeVisible();
  });
});

test.describe("カウントラインの保存", () => {
  test("観測ページで追加した観測点を選択ラインに割り当て、同じ名前は登録済みの観測点を割り当てる", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");
    const newPoint = page.getByRole("textbox", { name: "新しい観測点の名前" });

    await newPoint.fill("受付");
    await page.getByRole("button", { name: "観測点を追加" }).click();

    await expect(linePoint(page)).toContainText("受付");
    await expect(lineButtons(page)).toContainText(["ライン 1（受付）"]);
    await expect(newPoint).toHaveValue("");

    await newPoint.fill("入口");
    await page.getByRole("button", { name: "観測点を追加" }).click();

    await expect(linePoint(page)).toContainText("入口");
    await expect(
      page.getByText("「入口」は登録済みのため、その観測点を割り当てました。"),
    ).toBeVisible();
  });

  test("観測点と同じ名前のラインは紐づかず、観測点を割り当てると警告が消え、再読み込みしても残る", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");
    await lineName(page).fill("入口");
    await expect(
      page.getByText("観測点に紐づかないため、計測値を送りません: 入口"),
    ).toBeVisible();

    await assignPoint(page, "入口");
    await expect(
      page.getByText("観測点に紐づかないため、計測値を送りません"),
    ).toHaveCount(0);

    await page.reload();
    await unlockPage(page, "1234");
    await expect(linePoint(page)).toContainText("入口");
    await expect(
      page.getByText("観測点に紐づかないため、計測値を送りません"),
    ).toHaveCount(0);
  });

  test("セットアップ手順どおりに最初のラインを動かして観測点を追加すると、警告が消える", async ({
    page,
  }) => {
    await setUpUnlockCode(page, "1234");
    await startButton(page).click();
    const warning = page
      .getByRole("status")
      .filter({ hasText: "観測点に紐づかないため、計測値を送りません" });
    await expect(warning).toContainText("ライン 1");

    await dragOnCanvas(page, [0.5, 0.6], [0.5, 0.4]);
    await page
      .getByRole("textbox", { name: "新しい観測点の名前" })
      .fill("受付");
    await page.getByRole("button", { name: "観測点を追加" }).click();

    await expect(lineButtons(page)).toHaveCount(1);
    await expect(lineButtons(page)).toContainText(["ライン 1（受付）"]);
    await expect(warning).toHaveCount(0);
  });
});
