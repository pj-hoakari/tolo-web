import { expect, type Page, test } from "@playwright/test";
import { sampleEdgeDevicesWire } from "@/mocks/fixtures/edges";
import type { MockRouterOverrides } from "@/mocks/router";

const event = "/event/0000000000000002";

async function openDashboard(page: Page, overrides: MockRouterOverrides) {
  await page.addInitScript(
    (value) => sessionStorage.setItem("msw:overrides", value),
    JSON.stringify(overrides),
  );
  await page.goto(`${event}/management`);
}

test("イベント担当者と端末の接続率を表示し、同じイベントの端末を確認できる", async ({
  page,
}) => {
  await openDashboard(page, { devices: sampleEdgeDevicesWire.slice(0, 3) });
  await expect(page.getByText("1 名", { exact: true })).toBeVisible();
  await expect(page.getByText("67%", { exact: true })).toBeVisible();
  await expect(page.getByText("未接続のデバイスが1台あります。")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "デバイスを確認" }),
  ).toHaveAttribute("href", `${event}/observation`);
});

test("接続状態が不明な端末は未接続に含めない", async ({ page }) => {
  await openDashboard(page, {
    devices: [{ ...sampleEdgeDevicesWire[0], online: null }],
  });
  await expect(
    page.getByText("接続状態が不明なデバイスが1台あります。"),
  ).toBeVisible();
  await expect(page.getByText(/未接続のデバイス/)).toHaveCount(0);
  await expect(page.getByText("0%", { exact: true })).toHaveCount(0);
});

test("端末一覧の取得に失敗してもイベント管理を続けられる", async ({ page }) => {
  await openDashboard(page, { devicesError: true });
  await expect(page.getByText("取得失敗")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "デバイスを確認" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("link", { name: "イベント設定" }),
  ).toHaveAttribute("href", `${event}/management/settings`);
});
