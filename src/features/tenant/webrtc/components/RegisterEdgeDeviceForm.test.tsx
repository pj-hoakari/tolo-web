// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createOrpcHandlers } from "@/mocks/handlers";
import { server } from "@/mocks/server";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { enableMsw } from "@/test/msw";
import type { EdgeDeviceItem } from "../type";
import { RegisterEdgeDeviceForm } from "./RegisterEdgeDeviceForm";

enableMsw();

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const observationPageEdges: EdgeDeviceItem[] = [
  {
    edgeDeviceId: "8c1f0e2a5d4b3c6e",
    name: "入口端末",
    kind: "observation_page",
    cameraLinks: [],
    online: true,
    lastHeartbeatAt: null,
    observationPoints: [
      { observationPointId: "a1b2c3d4e5f60718", name: "入口" },
      { observationPointId: "b2c3d4e5f6071829", name: "出口" },
    ],
  },
  {
    edgeDeviceId: "3b9d77f41e2a5c08",
    name: "",
    kind: "observation_page",
    cameraLinks: [],
    online: true,
    lastHeartbeatAt: null,
    observationPoints: [
      { observationPointId: "c3d4e5f60718293a", name: "ホール" },
    ],
  },
  {
    edgeDeviceId: "6f708192a3b4c5d6",
    name: "受付ページ",
    kind: "observation_page",
    cameraLinks: [],
    online: false,
    lastHeartbeatAt: null,
    observationPoints: [],
  },
  {
    edgeDeviceId: "5e6f708192a3b4c5",
    name: "既存のカメラ",
    kind: "camera",
    cameraLinks: [
      {
        cameraEdgeDeviceId: "5e6f708192a3b4c5",
        observationPageEdgeDeviceId: "8c1f0e2a5d4b3c6e",
      },
    ],
    online: null,
    lastHeartbeatAt: null,
    observationPoints: [],
  },
];

const renderForm = (
  onRegistered: () => void = vi.fn(),
  edges: EdgeDeviceItem[] = observationPageEdges,
) =>
  render(
    <RegisterEdgeDeviceForm
      eventId="e"
      onRegistered={onRegistered}
      edges={edges}
    />,
    {
      wrapper: IntlTestProvider,
    },
  );

const kindField = () => screen.getByRole("button", { name: /種類/ });

async function chooseKind(label: string) {
  fireEvent.click(kindField());
  fireEvent.click(await screen.findByRole("option", { name: label }));
}

async function chooseCameraPage(label: string) {
  fireEvent.click(screen.getByRole("button", { name: /紐づける観測ページ/ }));
  fireEvent.click(await screen.findByRole("option", { name: label }));
}

const nameField = () => screen.getByRole("textbox", { name: "デバイス名" });
const submit = () => screen.getByRole("button", { name: "登録" });

const fill = (name: string) => {
  fireEvent.change(nameField(), { target: { value: name } });
};

describe("RegisterEdgeDeviceForm", () => {
  it("登録すると発行 URL とこの端末で開くリンクを表示し、入力を空にして一覧の更新を求める", async () => {
    const onRegistered = vi.fn();
    renderForm(onRegistered);

    fill("受付カメラ");
    fireEvent.click(submit());

    const url = (await screen.findByRole("textbox", {
      name: "発行 URL",
    })) as HTMLInputElement;
    expect(url.value).toMatch(
      new RegExp(
        `^${window.location.origin}/event/e/observation/[0-9a-f]{16}$`,
      ),
    );
    expect(
      screen.getByRole("link", { name: "この端末で開く" }).getAttribute("href"),
    ).toBe(new URL(url.value).pathname);
    expect(screen.getByText(/「受付カメラ」を登録しました。/)).toBeTruthy();
    expect((nameField() as HTMLInputElement).value).toBe("");
    expect(onRegistered).toHaveBeenCalledOnce();
  });

  it("観測ページは観測点名を入力させず、デバイス名だけで登録できる", () => {
    renderForm();

    expect(screen.queryByRole("textbox", { name: /観測点名/ })).toBeNull();
    expect(submit().hasAttribute("disabled")).toBe(true);
    fill(" ");
    expect(submit().hasAttribute("disabled")).toBe(true);
    fill("受付カメラ");
    expect(submit().hasAttribute("disabled")).toBe(false);
  });

  it("登録に失敗すると理由を表示し、入力を残して一覧の更新を求めない", async () => {
    server.use(
      ...createOrpcHandlers({ registerEdgeDeviceError: "BAD_REQUEST" }),
    );
    const onRegistered = vi.fn();
    renderForm(onRegistered);

    fill("受付カメラ");
    fireEvent.click(submit());

    expect((await screen.findByRole("alert")).textContent).toBe(
      "デバイス名を確認してください。",
    );
    expect((nameField() as HTMLInputElement).value).toBe("受付カメラ");
    expect(onRegistered).not.toHaveBeenCalled();
  });

  it("カメラは紐づける観測ページが選ばれるまで登録できない", async () => {
    renderForm();
    fireEvent.change(nameField(), { target: { value: "監視カメラ" } });

    expect(submit().hasAttribute("disabled")).toBe(false);

    await chooseKind("ESP カメラ");

    expect(submit().hasAttribute("disabled")).toBe(true);

    await chooseCameraPage("入口端末");

    expect(submit().hasAttribute("disabled")).toBe(false);
  });

  it("カメラの紐づけ先には観測ページだけが選択肢に出る", async () => {
    renderForm();
    await chooseKind("ESP カメラ");

    fireEvent.click(screen.getByRole("button", { name: /紐づける観測ページ/ }));

    expect(
      await screen.findByRole("option", { name: "入口端末" }),
    ).toBeTruthy();
    expect(
      await screen.findByRole("option", {
        name: "3b9d77f41e2a5c08",
      }),
    ).toBeTruthy();
    expect(screen.queryByRole("option", { name: "既存のカメラ" })).toBeNull();
  });

  it("観測点を持たない観測ページにもカメラを登録できる", async () => {
    const onRegistered = vi.fn();
    renderForm(onRegistered);
    fireEvent.change(nameField(), { target: { value: "監視カメラ" } });
    await chooseKind("ESP カメラ");
    await chooseCameraPage("受付ページ");

    fireEvent.click(submit());

    expect(
      await screen.findByText("「監視カメラ」をカメラとして登録しました。", {
        exact: false,
      }),
    ).toBeTruthy();
    expect(onRegistered).toHaveBeenCalledOnce();
  });

  it("カメラを登録すると発行されたエッジデバイス ID と初期設定ボタンを表示する", async () => {
    const onRegistered = vi.fn();
    renderForm(onRegistered);
    fireEvent.change(nameField(), { target: { value: "監視カメラ" } });
    await chooseKind("ESP カメラ");
    await chooseCameraPage("入口端末");

    fireEvent.click(submit());

    const id = (await screen.findByRole("textbox", {
      name: "エッジデバイス ID",
    })) as HTMLInputElement;
    expect(id.value).toMatch(/^[0-9a-f]{16}$/);
    expect(
      screen.getByText(/「監視カメラ」をカメラとして登録しました。/),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "初期設定を開く" })).toBeTruthy();
    expect(onRegistered).toHaveBeenCalledOnce();
  });

  it("URL をコピーするとクリップボードに発行 URL を書き込みコピー済みと表示する", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    renderForm();

    fill("受付カメラ");
    fireEvent.click(submit());
    const url = (await screen.findByRole("textbox", {
      name: "発行 URL",
    })) as HTMLInputElement;
    fireEvent.click(screen.getByRole("button", { name: "URL をコピー" }));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "コピーしました" }),
      ).toBeTruthy(),
    );
    expect(writeText).toHaveBeenCalledWith(url.value);
  });
});
