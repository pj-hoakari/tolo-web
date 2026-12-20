import type { Page } from "@playwright/test";
import type { MockRouterOverrides } from "@/mocks/router";
import { expect, test } from "./demo-actor";
import {
  mockOnlySkipReason,
  remoteBaseURL,
  writableEventId,
  writableSkipReason,
} from "./target";

const kcgEventId = "0000000000c90001";

const overrides: Pick<MockRouterOverrides, "events" | "members"> = {
  events: [
    {
      eventId: "0000000000000001",
      name: "春のオープンキャンパス",
      status: "draft",
      venueName: "KCG本館",
      startsAt: "2027-03-20T01:00:00.000Z",
      endsAt: "2027-03-20T07:00:00.000Z",
    },
    {
      eventId: "0000000000000002",
      name: "冬の作品展示会",
      status: "open",
      venueName: "KCG本館",
      startsAt: "2027-01-15T01:00:00.000Z",
      endsAt: "2027-01-16T08:00:00.000Z",
    },
    {
      eventId: "0000000000000003",
      name: "学園祭 2026",
      status: "closed",
      venueName: "KCG本館",
      startsAt: "2026-11-01T01:00:00.000Z",
      endsAt: "2026-11-02T08:00:00.000Z",
    },
    {
      eventId: kcgEventId,
      name: "KCG本館",
      status: "open",
      venueName: "KCG本館",
    },
  ],
  members: [
    {
      userId: "user-owner",
      displayName: "山田 太郎",
      role: "owner",
      joinedAt: "2026-10-01T00:00:00.000Z",
      eventRoles: [
        { eventId: "0000000000000001", role: "owner" },
        { eventId: "0000000000000002", role: "owner" },
        { eventId: kcgEventId, role: "owner" },
      ],
    },
    {
      userId: "user-staff",
      displayName: "佐藤 花子",
      role: "staff",
      joinedAt: "2026-10-29T01:30:00.000Z",
      eventRoles: [{ eventId: "0000000000000002", role: "staff" }],
    },
    {
      userId: "user-staff-2",
      displayName: "伊藤 美咲",
      role: "staff",
      joinedAt: "2026-11-12T02:00:00.000Z",
      eventRoles: [],
    },
  ],
};

const useOverrides = async (page: Page) => {
  if (remoteBaseURL) return;
  await page.addInitScript((value) => {
    sessionStorage.setItem("msw:overrides", value);
  }, JSON.stringify(overrides));
};

const eventRow = (page: Page, name: string) =>
  page
    .getByRole("region", { name: "イベント", exact: true })
    .getByRole("list")
    .getByRole("listitem")
    .filter({ hasText: name });

const openTenantManagement = async (page: Page) => {
  await useOverrides(page);
  await page.goto("/management");
  await expect(
    page.getByRole("heading", { level: 1, name: "テナント管理" }),
  ).toBeVisible();
};

test("1. イベントを作成する", async ({ page, demo }) => {
  test.skip(!!remoteBaseURL, mockOnlySkipReason);
  await openTenantManagement(page);
  await expect(eventRow(page, "冬の作品展示会")).toBeVisible();
  await demo.wait(1500);

  await demo.press(page.getByRole("button", { name: "イベントを作成" }));
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await demo.wait(600);
  await demo.type(
    dialog.getByRole("textbox", { name: "イベント名" }),
    "夏のオープンキャンパス",
  );
  await demo.type(dialog.getByRole("textbox", { name: "会場名" }), "KCG本館");
  const startsAt = dialog.getByRole("group", { name: "開始日時" });
  await demo.press(startsAt.getByRole("spinbutton").first());
  await page.keyboard.type("202707241000", { delay: 90 });
  const endsAt = dialog.getByRole("group", { name: "終了日時" });
  await demo.press(endsAt.getByRole("spinbutton").first());
  await page.keyboard.type("202707241600", { delay: 90 });
  await demo.wait(800);

  await demo.press(dialog.getByRole("button", { name: "次へ", exact: true }));
  await demo.press(dialog.getByRole("button", { name: /イベント種別/ }));
  await demo.press(page.getByRole("option", { name: /短期/ }));
  await demo.wait(800);
  await demo.press(dialog.getByRole("button", { name: "作成", exact: true }));
  await expect(dialog).toHaveCount(0);
  const created = eventRow(page, "夏のオープンキャンパス");
  await expect(created).toContainText("下書き");
  await expect(created).toContainText("2027/07/24 10時00分～16時00分");
  await demo.hover(created, 700);
  await demo.wait(2500);
});

test("2. イベントを公開する", async ({ page, demo }) => {
  test.skip(!!remoteBaseURL, mockOnlySkipReason);
  await openTenantManagement(page);
  const row = eventRow(page, "春のオープンキャンパス");
  await expect(row).toContainText("下書き");
  await demo.wait(1500);

  await demo.press(row.getByRole("button", { name: /の状態を変更/ }));
  const publish = page.getByRole("menuitem", { name: "公開する", exact: true });
  await expect(publish).toBeVisible();
  await demo.wait(800);
  await demo.press(publish);
  const dialog = page.getByRole("dialog", { name: "イベントの状態を変更" });
  await expect(dialog).toContainText("公開中");
  await demo.wait(1500);
  await demo.press(
    dialog.getByRole("button", { name: "公開する", exact: true }),
  );
  await expect(dialog).toHaveCount(0);
  await expect(row).toContainText("公開中");
  await demo.hover(row, 700);
  await demo.wait(2500);
});

test("3. イベントスタッフを割り当てる", async ({ page, demo }) => {
  test.skip(!writableEventId, writableSkipReason);
  await useOverrides(page);
  await page.goto(`/event/${writableEventId}/management/members`);
  const staff = page.getByRole("list", {
    name: "割り当てたスタッフ",
    exact: true,
  });
  await expect(
    staff
      .getByRole("listitem")
      .first()
      .or(page.getByText("このイベントに割り当てたスタッフはいません。")),
  ).toBeVisible();
  const before = await staff.getByRole("listitem").count();
  await demo.wait(1500);

  await demo.press(page.getByRole("button", { name: /メンバーを選ぶ/ }));
  const option = page.getByRole("option").first();
  await expect(option).toBeVisible();
  const name = (await option.textContent())?.trim() ?? "";
  await demo.wait(800);
  await demo.press(option);
  await demo.wait(600);
  await demo.press(page.getByRole("button", { name: "追加", exact: true }));
  const added = staff.getByRole("listitem").filter({ hasText: name });
  await expect(added).toBeVisible();
  await expect(staff.getByRole("listitem")).toHaveCount(before + 1);
  await demo.hover(added, 700);
  await demo.wait(2500);

  if (remoteBaseURL) {
    await demo.press(added.getByRole("button", { name: "外す" }));
    await expect(staff.getByRole("listitem")).toHaveCount(before);
  }
});

test("4. メンバーを招待する", async ({ page, demo }) => {
  test.skip(!!remoteBaseURL, mockOnlySkipReason);
  await useOverrides(page);
  await page.goto("/management/members");
  const members = page.getByRole("list", { name: "メンバー", exact: true });
  await expect(members.getByRole("listitem")).toHaveCount(3);
  await demo.wait(1500);
  await demo.hover(members, 900);
  await demo.wait(800);

  await demo.type(
    page.getByRole("textbox", { name: "招待する人の表示名" }),
    "高橋 次郎",
  );
  await demo.press(page.getByRole("button", { name: "招待 URL を作成" }));
  const url = page.getByRole("textbox", { name: "招待 URL" });
  await expect(url).toHaveValue(/\/invitation\?token=/);
  await demo.hover(url, 700);
  await demo.wait(1500);
  const invitation = page
    .getByRole("list", { name: "未使用の招待" })
    .getByRole("listitem")
    .filter({ hasText: "高橋 次郎" });
  await expect(invitation).toBeVisible();
  await demo.hover(invitation, 700);
  await demo.wait(2500);
});
