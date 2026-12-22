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
import {
  SerialPortClosedError,
  type SerialTransport,
} from "../provisioning/transport";
import { CameraProvisioningDialog } from "./CameraProvisioningDialog";

enableMsw();

type PendingReader = {
  resolve: (line: string) => void;
  reject: (error: Error) => void;
};

class FakeTransport implements SerialTransport {
  readonly written: string[] = [];
  openedAt: number | null = null;
  selected = false;
  selectCount = 0;
  closed = false;
  reopenAttempts = 0;
  reopenSucceeds = true;
  failedReopens = 0;
  replacedBy: string | null = null;
  ignoredStatusCommands = 0;
  unavailableAuthorizations = 0;
  private readonly queued: string[] = [];
  private readers: PendingReader[] = [];
  private openState = false;
  private portClosed = false;

  isAvailable(): boolean {
    return true;
  }

  isOpen(): boolean {
    return this.openState;
  }

  async selectPort(): Promise<void> {
    this.selected = true;
    this.selectCount += 1;
  }

  async open({ baudRate }: { baudRate: number }): Promise<void> {
    this.openedAt = baudRate;
    this.openState = true;
    this.portClosed = false;
  }

  async reopen({ baudRate }: { baudRate: number }) {
    this.reopenAttempts += 1;
    if (!this.reopenSucceeds || this.reopenAttempts <= this.failedReopens) {
      throw new SerialPortClosedError();
    }
    this.openedAt = baudRate;
    this.openState = true;
    this.portClosed = false;
    return { portReplaced: this.replacedBy !== null };
  }

  async writeLine(line: string): Promise<void> {
    this.written.push(line);
    if (this.replacedBy === null) return;
    const { type } = JSON.parse(line);
    if (type === "status" && this.ignoredStatusCommands-- <= 0) {
      this.push(
        message({
          type: "status",
          configured: true,
          edge_device_id: this.replacedBy,
        }),
      );
    }
    if (type === "device_authorization") {
      if (this.unavailableAuthorizations-- > 0) {
        this.push(
          message({
            type: "error",
            error: "authorization_queue_full_or_unavailable",
          }),
        );
        return;
      }
      this.push(
        message({
          type: "device_authorization",
          user_code: "ABCD-EFGH",
          verification_uri: "https://idp.example/device",
          expires_in: 600,
        }),
      );
    }
  }

  readLine(): Promise<string> {
    const queued = this.queued.shift();
    if (queued !== undefined) return Promise.resolve(queued);
    if (this.portClosed) return Promise.reject(new SerialPortClosedError());
    return new Promise((resolve, reject) => {
      this.readers.push({ resolve, reject });
    });
  }

  async close(): Promise<void> {
    this.closed = true;
    this.openState = false;
    this.portClosed = true;
    this.rejectReaders(new SerialPortClosedError());
  }

  closePort(): void {
    this.openState = false;
    this.portClosed = true;
    this.rejectReaders(new SerialPortClosedError());
  }

  push(line: string): void {
    const reader = this.readers.shift();
    if (reader) {
      reader.resolve(line);
      return;
    }
    this.queued.push(line);
  }

  private rejectReaders(error: Error): void {
    const readers = this.readers;
    this.readers = [];
    for (const reader of readers) reader.reject(error);
  }
}

const edgeDeviceId = "0123456789abcdef";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderDialog(
  transport: FakeTransport,
  timeoutMs = 2_000,
  options: { reapproval?: boolean; reconnectTimeoutMs?: number } = {},
) {
  render(
    <CameraProvisioningDialog
      eventId="e"
      edgeDeviceId={edgeDeviceId}
      edgeName="監視カメラ"
      transport={transport}
      timeoutMs={timeoutMs}
      reconnectDelayMs={0}
      reconnectTimeoutMs={options.reconnectTimeoutMs ?? 0}
      authorizationRetryDelayMs={0}
      triggerLabel="設定を開く"
      reapproval={options.reapproval}
    />,
    { wrapper: IntlTestProvider },
  );
}

function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "設定を開く" }));
}

function fillWifi(ssid = "reception", password = "wifi-secret") {
  fireEvent.change(screen.getByRole("textbox", { name: "Wi-Fi SSID" }), {
    target: { value: ssid },
  });
  fireEvent.change(screen.getByLabelText("Wi-Fi パスワード"), {
    target: { value: password },
  });
}

function start() {
  fireEvent.click(screen.getByRole("button", { name: "書き込みを開始" }));
}

const message = (value: object) => JSON.stringify(value);

function recordApprovals() {
  const approvals: {
    eventId: string;
    edgeDeviceId: string;
    userCode: string;
    reapproval?: boolean;
  }[] = [];
  server.use(
    ...createOrpcHandlers({
      approveDeviceAuthorization: (input) => {
        approvals.push(input);
      },
    }),
  );
  return approvals;
}

describe("CameraProvisioningDialog", () => {
  it("writes the config, approves the user code, and completes on the authorization result", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(message({ type: "config_result", ok: true }));
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();
    // Port selection must begin during the user gesture, before any RPC.
    expect(transport.selected).toBe(true);

    await screen.findByRole("button", { name: "承認する" });
    expect(approvals).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(screen.getByText("ABCD-EFGH")).toBeTruthy();
    expect(transport.selected).toBe(true);
    expect(transport.openedAt).toBe(115_200);
    expect(JSON.parse(transport.written[0])).toMatchObject({
      type: "config",
      version: 1,
      wifi_ssid: "reception",
      wifi_password: "wifi-secret",
      idp_url: "",
      edge_device_id: edgeDeviceId,
    });
    expect(approvals).toEqual([
      { eventId: "e", edgeDeviceId, userCode: "ABCD-EFGH" },
    ]);
  });

  it("sends an explicit device authorization command for reapproval", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));

    renderDialog(transport, 2_000, { reapproval: true });
    openDialog();
    expect(
      screen.getByText(/一時停止中のカメラの認可をやり直します/),
    ).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Wi-Fi SSID" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "認可をやり直す" }));
    await screen.findByRole("button", { name: "承認する" });
    expect(approvals).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(transport.written).toHaveLength(1);
    expect(JSON.parse(transport.written[0])).toEqual({
      type: "device_authorization",
    });
    expect(approvals).toEqual([
      {
        eventId: "e",
        edgeDeviceId,
        userCode: "ABCD-EFGH",
        reapproval: true,
      },
    ]);
  });

  it("shows the device error when the config is rejected", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(
      message({ type: "config_result", ok: false, error: "invalid wifi" }),
    );

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();

    expect(
      await screen.findByText("端末が設定を拒否しました: invalid wifi"),
    ).toBeTruthy();
    expect(approvals).toEqual([]);
  });

  it("falls back to a manual user code when the serial event is not received", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(message({ type: "config_result", ok: true }));

    renderDialog(transport, 20);
    openDialog();
    fillWifi();
    start();

    expect(
      await screen.findByText(
        "ユーザーコードを受け取れませんでした",
        {},
        { timeout: 3_000 },
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox", { name: "ユーザーコード" }), {
      target: { value: "WXYZ-1234" },
    });
    transport.push(message({ type: "authorization_result", ok: true }));
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(approvals).toEqual([
      { eventId: "e", edgeDeviceId, userCode: "WXYZ-1234" },
    ]);
  });

  it("requests the code again if it was missed without a port disconnect", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(message({ type: "config_result", ok: true }));
    renderDialog(transport, 100);
    openDialog();
    fillWifi();
    start();
    await waitFor(() =>
      expect(
        transport.written.some(
          (line) => JSON.parse(line).type === "device_authorization",
        ),
      ).toBe(true),
    );
    transport.push(
      message({ type: "device_authorization", user_code: "ABCD-EFGH" }),
    );
    await screen.findByRole("button", { name: "承認する" });
    expect(approvals).toEqual([]);
  });

  it.each(["device authorization start failed", "expired_token"])(
    "requests a new code after the device reports %s",
    async (error) => {
      const transport = new FakeTransport();
      const approvals = recordApprovals();
      transport.push(message({ type: "config_result", ok: true }));
      transport.push(message({ type: "error", error }));
      transport.push(
        message({ type: "device_authorization", user_code: "ABCD-EFGH" }),
      );

      renderDialog(transport);
      openDialog();
      fillWifi();
      start();

      await screen.findByRole("button", { name: "承認する" });
      expect(
        transport.written.filter(
          (line) => JSON.parse(line).type === "device_authorization",
        ),
      ).toHaveLength(1);
      expect(approvals).toEqual([]);
    },
  );

  it("gives up after the device keeps failing to start authorization", async () => {
    const transport = new FakeTransport();
    transport.push(message({ type: "config_result", ok: true }));
    for (let i = 0; i < 4; i++) {
      transport.push(
        message({ type: "error", error: "device authorization start failed" }),
      );
    }

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();

    expect(
      await screen.findByText(
        "端末からエラーが返されました: device authorization start failed",
      ),
    ).toBeTruthy();
    expect(
      transport.written.filter(
        (line) => JSON.parse(line).type === "device_authorization",
      ),
    ).toHaveLength(3);
  });

  it("keeps waiting for the result while the device retries a failed poll", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(message({ type: "config_result", ok: true }));
    transport.push(
      message({ type: "device_authorization", user_code: "ABCD-EFGH" }),
    );
    transport.push(
      message({ type: "error", error: "device authorization poll failed" }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();
    await screen.findByRole("button", { name: "承認する" });
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(approvals).toEqual([
      { eventId: "e", edgeDeviceId, userCode: "ABCD-EFGH" },
    ]);
  });

  it("reports an expired code while waiting for the result", async () => {
    const transport = new FakeTransport();
    recordApprovals();
    transport.push(message({ type: "config_result", ok: true }));
    transport.push(
      message({ type: "device_authorization", user_code: "ABCD-EFGH" }),
    );
    transport.push(message({ type: "error", error: "expired_token" }));

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();
    await screen.findByRole("button", { name: "承認する" });
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(
        "ユーザーコードの有効期限が切れました。もう一度やり直してください。",
      ),
    ).toBeTruthy();
  });

  it("reopens the port automatically when the device reboots after the config result", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(message({ type: "config_result", ok: true }));

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();

    await screen.findByText("端末の認可コードを待っています…");
    transport.closePort();
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));

    expect(await screen.findByText("端末の再接続を待っています…")).toBeTruthy();
    await screen.findByRole("button", { name: "承認する" });
    expect(approvals).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(transport.reopenAttempts).toBe(1);
    expect(transport.written.map((line) => JSON.parse(line).type)).toContain(
      "device_authorization",
    );
    expect(approvals).toEqual([
      { eventId: "e", edgeDeviceId, userCode: "ABCD-EFGH" },
    ]);
  });

  it("keeps trying to reopen the port until the device comes back", async () => {
    const transport = new FakeTransport();
    recordApprovals();
    transport.failedReopens = 3;
    transport.push(message({ type: "config_result", ok: true }));

    renderDialog(transport, 2_000, { reconnectTimeoutMs: 2_000 });
    openDialog();
    fillWifi();
    start();

    await screen.findByText("端末の認可コードを待っています…");
    transport.closePort();
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );

    expect(
      await screen.findByRole("button", { name: "承認する" }),
    ).toBeTruthy();
    expect(transport.reopenAttempts).toBe(4);
    expect(transport.selectCount).toBe(1);
  });

  it("continues on a new port once the camera reports the expected device ID", async () => {
    const transport = new FakeTransport();
    recordApprovals();
    transport.push(message({ type: "config_result", ok: true }));

    renderDialog(transport, 2_000, { reconnectTimeoutMs: 5_000 });
    openDialog();
    fillWifi();
    start();

    await screen.findByText("端末の認可コードを待っています…");
    transport.replacedBy = edgeDeviceId;
    transport.ignoredStatusCommands = 1;
    transport.unavailableAuthorizations = 1;
    transport.closePort();

    expect(
      await screen.findByRole(
        "button",
        { name: "承認する" },
        { timeout: 3_000 },
      ),
    ).toBeTruthy();
    expect(
      transport.written.slice(1).map((line) => JSON.parse(line).type),
    ).toEqual([
      "status",
      "status",
      "device_authorization",
      "device_authorization",
    ]);
    expect(transport.selectCount).toBe(1);
  });

  it("does not start authorization on another camera that appeared on a new port", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(message({ type: "config_result", ok: true }));

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();

    await screen.findByText("端末の認可コードを待っています…");
    transport.replacedBy = "fedcba9876543210";
    transport.closePort();

    expect(
      await screen.findByText("シリアルポートが切断されました"),
    ).toBeTruthy();
    expect(
      transport.written.slice(1).map((line) => JSON.parse(line).type),
    ).toEqual(["status"]);
    expect(transport.isOpen()).toBe(false);
    expect(approvals).toEqual([]);
  });

  it("falls back to selecting the port again when the automatic reopen fails", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.reopenSucceeds = false;
    transport.push(message({ type: "config_result", ok: true }));

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();

    await screen.findByText("端末の認可コードを待っています…");
    transport.closePort();
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));

    expect(
      await screen.findByText(
        "シリアルポートが切断されました",
        {},
        { timeout: 3_000 },
      ),
    ).toBeTruthy();
    expect(transport.reopenAttempts).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "ポートを再接続" }));

    await screen.findByRole("button", { name: "承認する" });
    expect(approvals).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(transport.selectCount).toBe(2);
    expect(approvals).toEqual([
      { eventId: "e", edgeDeviceId, userCode: "ABCD-EFGH" },
    ]);
  });

  it("accepts a manual user code after reconnecting the port", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.reopenSucceeds = false;
    transport.push(message({ type: "config_result", ok: true }));

    renderDialog(transport, 20);
    openDialog();
    fillWifi();
    start();

    await screen.findByText("端末の認可コードを待っています…");
    transport.closePort();

    expect(
      await screen.findByText(
        "シリアルポートが切断されました",
        {},
        { timeout: 3_000 },
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "ポートを再接続" }));

    expect(
      await screen.findByText(
        "ユーザーコードを受け取れませんでした",
        {},
        { timeout: 3_000 },
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox", { name: "ユーザーコード" }), {
      target: { value: "WXYZ-1234" },
    });
    transport.push(message({ type: "authorization_result", ok: true }));
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    expect(approvals).toEqual([
      { eventId: "e", edgeDeviceId, userCode: "WXYZ-1234" },
    ]);
  });

  it("does not expose secrets when the port reconnects", async () => {
    const transport = new FakeTransport();
    recordApprovals();
    const password = "super-secret-password";
    transport.push(message({ type: "config_result", ok: true }));
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    renderDialog(transport);
    openDialog();
    fillWifi("reception", password);
    start();

    await screen.findByText("端末の認可コードを待っています…");
    transport.closePort();
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));

    fireEvent.click(await screen.findByRole("button", { name: "承認する" }));
    await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 });

    expect(document.body.textContent).not.toContain(password);
    expect(document.body.textContent).not.toContain("wifi_password");
    const logged = [...log.mock.calls, ...error.mock.calls]
      .flat()
      .map(String)
      .join(" ");
    expect(logged).not.toContain(password);
  });

  it("never renders the Wi-Fi password or the serial config command", async () => {
    const transport = new FakeTransport();
    recordApprovals();
    const password = "super-secret-password";
    transport.push(message({ type: "config_result", ok: true }));
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    renderDialog(transport);
    openDialog();
    fillWifi("reception", password);
    start();

    fireEvent.click(await screen.findByRole("button", { name: "承認する" }));
    await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 });

    expect(document.body.textContent).not.toContain(password);
    expect(document.body.textContent).not.toContain("wifi_password");
    expect(transport.written[0]).toContain(password);
    const logged = [...log.mock.calls, ...error.mock.calls]
      .flat()
      .map(String)
      .join(" ");
    expect(logged).not.toContain(password);
  });

  it("shows a clear message when Web Serial is unavailable", () => {
    render(
      <CameraProvisioningDialog
        eventId="e"
        edgeDeviceId={edgeDeviceId}
        edgeName="監視カメラ"
        triggerLabel="設定を開く"
      />,
      { wrapper: IntlTestProvider },
    );

    openDialog();

    expect(
      screen.getByText(/このブラウザは Web Serial に対応していません/),
    ).toBeTruthy();
  });

  it("closes a port whose open completes after the dialog is closed", async () => {
    const transport = new FakeTransport();
    let finishOpen!: () => void;
    const originalOpen = transport.open.bind(transport);
    vi.spyOn(transport, "open").mockImplementation(async (options) => {
      await new Promise<void>((resolve) => {
        finishOpen = resolve;
      });
      await originalOpen(options);
    });

    renderDialog(transport);
    openDialog();
    fillWifi();
    start();
    await waitFor(() => expect(finishOpen).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: "閉じる" }));
    finishOpen();
    await waitFor(() => expect(transport.closed).toBe(true));
    expect(transport.isOpen()).toBe(false);
  });
});

function chooseOption(triggerLabel: string, optionLabel: string) {
  fireEvent.click(
    screen.getByRole("button", { name: new RegExp(triggerLabel) }),
  );
  fireEvent.click(screen.getByRole("option", { name: optionLabel }));
}

function capabilitiesMessage(patch: object = {}) {
  return message({
    type: "capabilities",
    eap_methods: ["tls", "peap", "ttls-eap", "fast"],
    links: ["wpa", "wpa2", "wpa3", "suiteb"],
    trusts: ["ca", "bundle", "none"],
    server_name: true,
    credential_pem_max: 4095,
    credential_pac_min: 512,
    credential_pac_max: 4096,
    credential_chunk_max: 512,
    ...patch,
  });
}

function selectEap() {
  chooseOption("Wi-Fi 認証", "802.1X/EAP");
}

function fillEapNetwork(ssid = "CorpWiFi") {
  fireEvent.change(screen.getByRole("textbox", { name: "Wi-Fi SSID" }), {
    target: { value: ssid },
  });
}

function fillEapAuth(overrides: { username?: string; password?: string } = {}) {
  fireEvent.change(screen.getByRole("textbox", { name: "ユーザー名" }), {
    target: { value: overrides.username ?? "user@example.com" },
  });
  fireEvent.change(screen.getByLabelText("EAP パスワード"), {
    target: { value: overrides.password ?? "eap-secret" },
  });
}

function nextWizardStep() {
  fireEvent.click(screen.getByRole("button", { name: "次へ" }));
}

describe("CameraProvisioningDialog EAP", () => {
  it("provisions PEAP with capabilities, config v2 and an explicit reboot", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(capabilitiesMessage());
    transport.push(message({ type: "config_result", ok: true }));
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));

    renderDialog(transport);
    openDialog();
    selectEap();
    fillEapNetwork();
    nextWizardStep();
    fillEapAuth();
    nextWizardStep();
    nextWizardStep();
    start();

    await screen.findByRole("button", { name: "承認する" });
    expect(approvals).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    const written = transport.written.map((line) => JSON.parse(line));
    expect(written.map((value) => value.type)).toEqual([
      "capabilities",
      "config",
      "reboot",
    ]);
    expect(written[1]).toMatchObject({
      type: "config",
      version: 2,
      wifi_ssid: "CorpWiFi",
      wifi_password: "",
      eap_method: "peap",
      username: "user@example.com",
      eap_password: "eap-secret",
      identity: "",
      enterprise_link: "wpa2",
      server_trust: "bundle",
      check_cert_time: false,
      edge_device_id: edgeDeviceId,
    });
    expect(approvals).toEqual([
      { eventId: "e", edgeDeviceId, userCode: "ABCD-EFGH" },
    ]);
  });

  it("reports unsupported firmware when capabilities is unknown", async () => {
    const transport = new FakeTransport();
    transport.push(message({ type: "error", error: "unknown_command" }));

    renderDialog(transport);
    openDialog();
    selectEap();
    fillEapNetwork();
    nextWizardStep();
    fillEapAuth();
    nextWizardStep();
    nextWizardStep();
    start();

    expect(
      await screen.findByText(
        "この端末のファームウェアは 802.1X 設定に対応していません。ファームウェアを更新してください。",
      ),
    ).toBeTruthy();
    expect(transport.written.map((line) => JSON.parse(line).type)).toEqual([
      "capabilities",
    ]);
  });

  it("rejects an EAP method the device does not support before writing config", async () => {
    const transport = new FakeTransport();
    transport.push(capabilitiesMessage({ eap_methods: ["tls"] }));

    renderDialog(transport);
    openDialog();
    selectEap();
    fillEapNetwork();
    nextWizardStep();
    fillEapAuth();
    nextWizardStep();
    nextWizardStep();
    start();

    expect(
      await screen.findByText("選択した EAP 方式はこの端末では使えません。"),
    ).toBeTruthy();
    expect(transport.written.map((line) => JSON.parse(line).type)).toEqual([
      "capabilities",
    ]);
  });

  it("shows the mapped missing-credential error from config v2", async () => {
    const transport = new FakeTransport();
    transport.push(capabilitiesMessage());
    transport.push(
      message({
        type: "config_result",
        ok: false,
        error: "missing_credential",
      }),
    );

    renderDialog(transport);
    openDialog();
    selectEap();
    fillEapNetwork();
    nextWizardStep();
    fillEapAuth();
    nextWizardStep();
    nextWizardStep();
    start();

    expect(
      await screen.findByText(
        "必要な証明書・鍵が端末に保存されていません。ファイルを選択してください。",
      ),
    ).toBeTruthy();
    expect(transport.written.map((line) => JSON.parse(line).type)).toEqual([
      "capabilities",
      "config",
    ]);
  });
});

function privateKeyPem(body: string): string {
  return `-----BEGIN ${"PRIVATE"} KEY-----\n${body}\n-----END ${"PRIVATE"} KEY-----\n`;
}

function selectCredentialFile(index: number, name: string, content: string) {
  const input =
    document.querySelectorAll<HTMLInputElement>('input[type="file"]')[index];
  expect(input).toBeTruthy();
  fireEvent.change(input, {
    target: {
      files: [new File([content], name, { type: "application/x-pem-file" })],
    },
  });
}

describe("CameraProvisioningDialog EAP-TLS", () => {
  it("uploads the client certificate and key before config v2", async () => {
    const transport = new FakeTransport();
    const approvals = recordApprovals();
    transport.push(capabilitiesMessage());
    for (let index = 0; index < 6; index++) {
      transport.push(message({ type: "credential_result", ok: true }));
    }
    transport.push(message({ type: "config_result", ok: true }));
    transport.push(
      message({
        type: "device_authorization",
        user_code: "ABCD-EFGH",
        verification_uri: "https://idp.example/device",
        expires_in: 600,
      }),
    );
    transport.push(message({ type: "authorization_result", ok: true }));

    renderDialog(transport);
    openDialog();
    selectEap();
    chooseOption("EAP 方式", "EAP-TLS（クライアント証明書）");
    fillEapNetwork();
    nextWizardStep();
    fireEvent.change(screen.getByRole("textbox", { name: "外側 Identity" }), {
      target: { value: "client@example.com" },
    });
    fireEvent.change(screen.getByLabelText("秘密鍵のパスワード"), {
      target: { value: "key-secret" },
    });
    nextWizardStep();
    nextWizardStep();
    selectCredentialFile(
      0,
      "client.pem",
      "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n",
    );
    selectCredentialFile(1, "client.key", privateKeyPem("BBBB"));
    await screen.findByText(/client\.pem/);
    await screen.findByText(/client\.key/);

    nextWizardStep();
    start();
    await screen.findByRole("button", { name: "承認する" });
    fireEvent.click(screen.getByRole("button", { name: "承認する" }));

    expect(
      await screen.findByText(/初期設定が完了しました/, {}, { timeout: 3_000 }),
    ).toBeTruthy();
    const written = transport.written.map((line) => JSON.parse(line));
    expect(written.map((value) => value.type)).toEqual([
      "capabilities",
      "credential_begin",
      "credential_chunk",
      "credential_end",
      "credential_begin",
      "credential_chunk",
      "credential_end",
      "config",
      "reboot",
    ]);
    expect(written[1]).toMatchObject({ kind: "client", size: 59 });
    expect(written[4]).toMatchObject({
      kind: "key",
      size: 59,
      key_password: "key-secret",
    });
    expect(Buffer.from(written[2].data, "base64").toString("utf8")).toBe(
      "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n",
    );
    expect(Buffer.from(written[5].data, "base64").toString("utf8")).toBe(
      privateKeyPem("BBBB"),
    );
    expect(written[7]).toMatchObject({
      type: "config",
      version: 2,
      eap_method: "tls",
      identity: "client@example.com",
      username: "",
      eap_password: "",
      key_password: "key-secret",
      server_trust: "bundle",
    });
    expect(approvals).toEqual([
      { eventId: "e", edgeDeviceId, userCode: "ABCD-EFGH" },
    ]);
  });
});

describe("CameraProvisioningDialog credential errors", () => {
  it("stops before config when a credential upload is rejected", async () => {
    const transport = new FakeTransport();
    transport.push(capabilitiesMessage());
    transport.push(message({ type: "credential_result", ok: true }));
    transport.push(
      message({
        type: "credential_result",
        ok: false,
        error: "invalid_credential",
      }),
    );

    renderDialog(transport);
    openDialog();
    selectEap();
    fillEapNetwork();
    nextWizardStep();
    fillEapAuth();
    nextWizardStep();
    chooseOption("サーバー証明書の検証", "CA 証明書で検証");
    nextWizardStep();
    selectCredentialFile(
      0,
      "ca.pem",
      "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n",
    );
    await screen.findByText(/ca\.pem/);

    nextWizardStep();
    start();

    expect(
      await screen.findByText(
        "証明書・鍵を保存できませんでした。ファイルとパスワードを確認してください。",
      ),
    ).toBeTruthy();
    expect(transport.written.map((line) => JSON.parse(line).type)).toEqual([
      "capabilities",
      "credential_begin",
      "credential_chunk",
    ]);
  });
});
