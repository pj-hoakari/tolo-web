// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createOrpcHandlers } from "@/mocks/handlers";
import { server } from "@/mocks/server";
import type { CameraAuthorizationState } from "@/server/router";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { enableMsw } from "@/test/msw";
import type { ConnectionStatus, EdgeDeviceItem } from "../type";
import { cameraConnectionPath } from "../utils/cameraConnection";
import { AliveEdgeList } from "./AliveEdgeList";

enableMsw();

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderList = (
  receiveStatus: ConnectionStatus,
  onDisconnect: () => void = vi.fn(),
  {
    connectedOnline = true,
    onUnregistered = vi.fn(),
  }: { connectedOnline?: boolean; onUnregistered?: () => void } = {},
) => {
  const edges: EdgeDeviceItem[] = [
    {
      edgeDeviceId: "edge-a",
      name: "入口カメラ",
      kind: "observation_page",
      cameraLinks: [],
      online: connectedOnline,
      lastHeartbeatAt: null,
      observationPoints: [],
    },
    {
      edgeDeviceId: "edge-b",
      name: "ホールカメラ",
      kind: "observation_page",
      cameraLinks: [],
      online: true,
      lastHeartbeatAt: null,
      observationPoints: [],
    },
    {
      edgeDeviceId: "edge-c",
      name: "倉庫カメラ",
      kind: "observation_page",
      cameraLinks: [
        {
          cameraEdgeDeviceId: "camera-a",
          observationPageEdgeDeviceId: "edge-c",
        },
      ],
      online: false,
      lastHeartbeatAt: new Date("2026-06-14T09:00:00.000Z"),
      observationPoints: [{ observationPointId: "point-c", name: "倉庫" }],
    },
    {
      edgeDeviceId: "camera-a",
      name: "ESP32 カメラ",
      kind: "camera",
      cameraLinks: [
        {
          cameraEdgeDeviceId: "camera-a",
          observationPageEdgeDeviceId: "edge-c",
        },
      ],
      online: null,
      lastHeartbeatAt: null,
      observationPoints: [],
    },
  ];
  return render(
    <AliveEdgeList
      eventId="e"
      edges={edges}
      status="ready"
      error={null}
      onRefresh={vi.fn()}
      connectedEdgeId="edge-a"
      receiveStatus={receiveStatus}
      onConnect={vi.fn()}
      onDisconnect={onDisconnect}
      onUnregistered={onUnregistered}
    />,
    { wrapper: IntlTestProvider },
  );
};

const renderCamera = (authorizationState: CameraAuthorizationState) =>
  render(
    <AliveEdgeList
      eventId="e"
      edges={[
        {
          edgeDeviceId: "camera-a",
          name: "ESP32 カメラ",
          kind: "camera",
          cameraLinks: [],
          online: null,
          lastHeartbeatAt: null,
          observationPoints: [],
          authorizationState,
        },
      ]}
      status="ready"
      error={null}
      onRefresh={vi.fn()}
      connectedEdgeId={null}
      receiveStatus="idle"
      onConnect={vi.fn()}
      onDisconnect={vi.fn()}
      onUnregistered={vi.fn()}
    />,
    { wrapper: IntlTestProvider },
  );

const row = (name: string) =>
  screen
    .getAllByRole("listitem")
    .find((item) => item.textContent?.includes(name));

const openMenu = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: `「${name}」の操作` }));
  return within(screen.getByRole("menu", { name: `「${name}」の操作` }));
};

describe("AliveEdgeList", () => {
  it("接続に失敗した観測デバイスの行に接続状態を表示する", () => {
    renderList("error");

    expect(
      within(row("入口カメラ") as HTMLElement).getByText("接続失敗"),
    ).toBeTruthy();
    expect(
      within(row("ホールカメラ") as HTMLElement).queryByText("接続失敗"),
    ).toBeNull();
  });

  it("接続済みの観測デバイスの行に接続状態を表示する", () => {
    renderList("connected");

    expect(
      within(row("入口カメラ") as HTMLElement).getByText("接続済み"),
    ).toBeTruthy();
  });

  it.each<ConnectionStatus>(["disconnected", "error"])(
    "%s の行では状態を表示し、切断の代わりに映像を見るを出し、閉じるはメニューに出す",
    (status) => {
      const onDisconnect = vi.fn();
      renderList(status, onDisconnect);

      const connected = within(row("入口カメラ") as HTMLElement);
      expect(
        connected.getByText(
          status === "disconnected" ? "切断済み" : "接続失敗",
        ),
      ).toBeTruthy();
      expect(
        connected.getByRole("button", { name: "「入口カメラ」の映像を見る" }),
      ).toBeTruthy();
      expect(connected.queryByRole("button", { name: /切断$/ })).toBeNull();

      fireEvent.click(
        openMenu("入口カメラ").getByRole("menuitem", { name: "閉じる" }),
      );
      expect(onDisconnect).toHaveBeenCalledOnce();
    },
  );

  it.each<ConnectionStatus>(["connecting", "negotiating", "connected"])(
    "%s の行では映像を見るを出さずに切断だけを出し、メニューに閉じるを出さない",
    (status) => {
      renderList(status);

      const connected = within(row("入口カメラ") as HTMLElement);
      expect(
        connected.getByRole("button", { name: "「入口カメラ」から切断" }),
      ).toBeTruthy();
      expect(
        connected.queryByRole("button", { name: /の映像を見る$/ }),
      ).toBeNull();
      expect(
        openMenu("入口カメラ").queryByRole("menuitem", { name: "閉じる" }),
      ).toBeNull();
    },
  );

  it.each<ConnectionStatus>(["connecting", "negotiating", "connected"])(
    "%s の端末がオフラインになっても、切断できる",
    (status) => {
      const onDisconnect = vi.fn();
      renderList(status, onDisconnect, { connectedOnline: false });

      const connected = within(row("入口カメラ") as HTMLElement);
      expect(connected.getByText("オフライン")).toBeTruthy();

      fireEvent.click(
        connected.getByRole("button", { name: "「入口カメラ」から切断" }),
      );
      expect(onDisconnect).toHaveBeenCalledOnce();
    },
  );

  it("オフラインの端末の行にオフラインと最終応答時刻を表示し、再接続と操作メニューだけを出す", () => {
    renderList("idle");

    const offline = within(row("倉庫カメラ") as HTMLElement);
    expect(offline.getByText("オフライン")).toBeTruthy();
    expect(offline.getByText(/^最終応答: \S+/)).toBeTruthy();
    expect(offline.queryByText(/不明/)).toBeNull();
    expect(
      offline.getAllByRole("button").map((button) => button.ariaLabel),
    ).toEqual(["「倉庫カメラ」を再接続", "「倉庫カメラ」の操作"]);
    expect(offline.queryByRole("link")).toBeNull();

    const online = within(row("ホールカメラ") as HTMLElement);
    expect(online.queryByText("オフライン")).toBeNull();
    expect(online.queryByText(/最終応答/)).toBeNull();
    expect(online.queryByRole("link")).toBeNull();
    expect(
      online
        .getByRole("button", { name: "「ホールカメラ」の映像を見る" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });

  it.each<ConnectionStatus>(["disconnected", "error"])(
    "%s の端末がオフラインになっても、メニューから映像を閉じられる",
    (status) => {
      const onDisconnect = vi.fn();
      renderList(status, onDisconnect, { connectedOnline: false });

      const connected = within(row("入口カメラ") as HTMLElement);
      expect(connected.getByText("オフライン")).toBeTruthy();
      expect(
        connected.queryByRole("button", { name: /の映像を見る$/ }),
      ).toBeNull();

      fireEvent.click(
        openMenu("入口カメラ").getByRole("menuitem", { name: "閉じる" }),
      );
      expect(onDisconnect).toHaveBeenCalledOnce();
    },
  );

  it.each([
    {
      status: "オンライン",
      name: "ホールカメラ",
      id: "edge-b",
      title: "観測ページの URL",
      open: () =>
        openMenu("ホールカメラ").getByRole("menuitem", {
          name: "観測ページの URL",
        }),
    },
    {
      status: "オフライン",
      name: "倉庫カメラ",
      id: "edge-c",
      title: "「倉庫カメラ」を再接続",
      open: () =>
        screen.getByRole("button", { name: "「倉庫カメラ」を再接続" }),
    },
  ])(
    "$status の観測ページの行から、QR コードを表示して URL をコピーできる",
    async ({ id, title, open }) => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
      renderList("idle");

      fireEvent.click(open());

      const dialog = within(screen.getByRole("dialog", { name: title }));
      expect(
        dialog.getByRole("img", { name: "観測ページの QR コード" }),
      ).toBeTruthy();
      expect(dialog.queryByRole("textbox")).toBeNull();

      fireEvent.click(dialog.getByRole("button", { name: "URL をコピー" }));
      expect(
        await dialog.findByRole("button", { name: "コピーしました" }),
      ).toBeTruthy();
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/event/e/observation/${id}`,
      );
    },
  );

  it("URL をコピーできないときは、選んでコピーできる欄を出す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    renderList("idle");

    fireEvent.click(
      screen.getByRole("button", { name: "「倉庫カメラ」を再接続" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "URL をコピー" }));

    expect(
      (
        await screen.findByRole<HTMLInputElement>("textbox", {
          name: "発行 URL",
        })
      ).value,
    ).toBe(`${window.location.origin}/event/e/observation/edge-c`);
  });

  it("行ごとの映像を見ると切断のボタンの名前に観測デバイス名を含める", () => {
    renderList("connected");

    expect(
      screen.getByRole("button", { name: "「入口カメラ」から切断" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "「ホールカメラ」の映像を見る" }),
    ).toBeTruthy();
  });

  it("カメラが紐づく観測ページの行のメニューにだけ、観測ページの接続を許可を出す", () => {
    renderList("idle");

    expect(
      openMenu("倉庫カメラ")
        .getByRole("menuitem", { name: "観測ページの接続を許可" })
        .getAttribute("href"),
    ).toBe(
      cameraConnectionPath({
        eventId: "e",
        pageEdgeDeviceId: "edge-c",
        returnPath: "/",
      }),
    );
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    expect(
      openMenu("ホールカメラ").queryByRole("menuitem", {
        name: "観測ページの接続を許可",
      }),
    ).toBeNull();
  });

  it("認可の状態が分からないカメラの行にバッジと紐づけ先を表示し、行には設定とメニューだけを出す", () => {
    renderList("idle");

    const camera = within(row("ESP32 カメラ") as HTMLElement);
    expect(camera.getByText("カメラ")).toBeTruthy();
    expect(camera.getByText("紐づけ先: 倉庫カメラ")).toBeTruthy();
    expect(camera.queryByText("オフライン")).toBeNull();
    expect(camera.queryByText(/最終応答/)).toBeNull();
    expect(camera.queryByRole("link")).toBeNull();
    expect(
      camera.getAllByRole("button").map((button) => button.ariaLabel),
    ).toEqual(["「ESP32 カメラ」を設定", "「ESP32 カメラ」の操作"]);

    expect(
      openMenu("ESP32 カメラ")
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["カメラの認可をやり直す", "停止", "登録解除"]);
  });

  it.each<{
    state: CameraAuthorizationState;
    badges: string[];
    buttons: string[];
    menu: string[];
  }>([
    {
      state: "unapproved",
      badges: ["カメラ", "未設定"],
      buttons: ["「ESP32 カメラ」を設定"],
      menu: ["登録解除"],
    },
    {
      state: "active",
      badges: ["カメラ"],
      buttons: [],
      menu: ["Wi-Fi を設定し直す", "一時停止", "登録解除"],
    },
    {
      state: "suspended",
      badges: ["カメラ", "一時停止中"],
      buttons: ["「ESP32 カメラ」を再開"],
      menu: ["登録解除"],
    },
    {
      state: "expired",
      badges: ["カメラ", "期限切れ"],
      buttons: ["「ESP32 カメラ」を設定"],
      menu: ["登録解除"],
    },
    {
      state: "revoked",
      badges: ["カメラ"],
      buttons: ["「ESP32 カメラ」を設定"],
      menu: ["カメラの認可をやり直す", "停止", "登録解除"],
    },
  ])(
    "認可の状態が $state のカメラの行に、状態に合うバッジとボタンを出す",
    ({ state, badges, buttons, menu }) => {
      renderCamera(state);

      const camera = row("ESP32 カメラ") as HTMLElement;
      expect(
        Array.from(camera.querySelectorAll(".rounded-full")).map(
          (badge) => badge.textContent,
        ),
      ).toEqual(badges);
      expect(
        within(camera)
          .getAllByRole("button")
          .map((button) => button.ariaLabel),
      ).toEqual([...buttons, "「ESP32 カメラ」の操作"]);
      expect(
        openMenu("ESP32 カメラ")
          .getAllByRole("menuitem")
          .map((item) => item.textContent),
      ).toEqual(menu);
    },
  );

  it("一時停止中のカメラの再開で一時停止の解除を明示した初期設定ダイアログを開く", () => {
    renderCamera("suspended");

    fireEvent.click(
      screen.getByRole("button", { name: "「ESP32 カメラ」を再開" }),
    );

    expect(
      screen.getByText(/一時停止中のカメラの認可をやり直します/),
    ).toBeTruthy();
  });

  it("有効なカメラのメニューの Wi-Fi を設定し直すで初期設定ダイアログを開く", () => {
    renderCamera("active");

    fireEvent.click(
      openMenu("ESP32 カメラ").getByRole("menuitem", {
        name: "Wi-Fi を設定し直す",
      }),
    );

    expect(screen.getByText("ESP32 カメラの初期設定")).toBeTruthy();
    expect(
      screen.queryByText(/一時停止中のカメラの認可をやり直します/),
    ).toBeNull();
  });

  it("メニューのカメラの認可をやり直すで一時停止の解除を明示した初期設定ダイアログを開く", () => {
    renderList("idle");

    fireEvent.click(
      openMenu("ESP32 カメラ").getByRole("menuitem", {
        name: "カメラの認可をやり直す",
      }),
    );

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(
      screen.getByText(/一時停止中のカメラの認可をやり直します/),
    ).toBeTruthy();
  });

  it("メニューからカメラを一時停止すると登録は解除せず一覧の更新を求める", async () => {
    const onUnregistered = vi.fn();
    renderList("idle", vi.fn(), { onUnregistered });

    fireEvent.click(
      openMenu("ESP32 カメラ").getByRole("menuitem", { name: "停止" }),
    );
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain(
      "「ESP32 カメラ」の配信を一時停止します。",
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "一時停止する" }),
    );

    await waitFor(() => expect(onUnregistered).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("カメラの設定ボタンで初期設定ダイアログを開く", () => {
    renderList("idle");

    fireEvent.click(
      screen.getByRole("button", { name: "「ESP32 カメラ」を設定" }),
    );

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("ESP32 カメラの初期設定")).toBeTruthy();
  });

  it("メニューから登録解除を確認すると端末の登録を解除し、一覧の更新を求める", async () => {
    const onUnregistered = vi.fn();
    renderList("idle", vi.fn(), { onUnregistered });

    fireEvent.click(
      openMenu("倉庫カメラ").getByRole("menuitem", { name: "登録解除" }),
    );
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain("「倉庫カメラ」の登録を解除します。");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "登録を解除する" }),
    );

    await waitFor(() => expect(onUnregistered).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("登録解除に失敗すると確認ダイアログに理由を表示し、一覧の更新を求めない", async () => {
    server.use(
      ...createOrpcHandlers({ unregisterEdgeDeviceError: "NOT_FOUND" }),
    );
    const onUnregistered = vi.fn();
    renderList("idle", vi.fn(), { onUnregistered });

    fireEvent.click(
      openMenu("倉庫カメラ").getByRole("menuitem", { name: "登録解除" }),
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "登録を解除する",
      }),
    );

    expect(
      (await within(screen.getByRole("alertdialog")).findByRole("alert"))
        .textContent,
    ).toBe(
      "観測デバイスが見つからないか、既に登録が解除されています。一覧を更新してください。",
    );
    expect(onUnregistered).not.toHaveBeenCalled();
  });
});
