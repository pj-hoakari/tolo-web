import { expect, type Page, test } from "@playwright/test";
import type { MockRouterOverrides } from "@/mocks/router";

type MockOverrides = Pick<MockRouterOverrides, "grantEventRoleError">;

const memberRow = (page: Page, name: string) =>
  page
    .getByRole("list", { name: "メンバー", exact: true })
    .getByRole("listitem")
    .filter({ hasText: name });

const openEventRoles = async (
  page: Page,
  name: string,
  overrides?: MockOverrides,
) => {
  if (overrides) {
    await page.addInitScript((value) => {
      sessionStorage.setItem("msw:overrides", value);
    }, JSON.stringify(overrides));
  }
  await page.goto("/management/members");
  await memberRow(page, name)
    .getByRole("button", { name: "イベントロール" })
    .click();
  return page.getByRole("dialog", { name: `${name} のイベントロール` });
};

test("メンバーの一覧に、イベントロールを割り当てたイベントが表示される", async ({
  page,
}) => {
  await page.goto("/management/members");

  await expect(memberRow(page, "山田 太郎")).toContainText(
    "イベント: Event A、Event B",
  );
  await expect(memberRow(page, "佐藤 花子")).toContainText("イベント: なし");
});

test("イベントを選んで割り当てると、割り当てたイベントの一覧に表示される", async ({
  page,
}) => {
  const dialog = await openEventRoles(page, "佐藤 花子");
  await expect(dialog).toContainText(
    "このメンバーがイベントのページを使えるのは、割り当てたイベントだけです。",
  );
  await expect(dialog).toContainText("割り当てたイベントはありません。");

  await dialog.getByRole("button", { name: /イベントを選ぶ/ }).click();
  await page.getByRole("option", { name: "Event C" }).click();
  await dialog.getByRole("button", { name: "割り当てる" }).click();

  await expect(
    dialog.getByRole("list", { name: "割り当てたイベント" }),
  ).toHaveText("Event C外す");
  await dialog.getByRole("button", { name: "閉じる" }).click();
  await expect(memberRow(page, "佐藤 花子")).toContainText("イベント: Event C");
});

test("割り当て済みのイベントとアーカイブ済みのイベントは、割り当てる候補に出ない", async ({
  page,
}) => {
  const dialog = await openEventRoles(page, "山田 太郎");
  await dialog.getByRole("button", { name: /イベントを選ぶ/ }).focus();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("option")).toHaveText(["Event C", "Event D"]);
});

test("割り当てたイベントを外すと、そのイベントは一覧から消える", async ({
  page,
}) => {
  const dialog = await openEventRoles(page, "山田 太郎");
  const assigned = dialog.getByRole("list", { name: "割り当てたイベント" });
  await assigned
    .getByRole("listitem")
    .filter({ hasText: "Event A" })
    .getByRole("button", { name: "外す" })
    .click();

  await expect(assigned.getByRole("listitem")).toHaveText(["Event B外す"]);
  await dialog.getByRole("button", { name: "閉じる" }).click();
  await expect(memberRow(page, "山田 太郎")).toContainText("イベント: Event B");
});

test("イベントロールを割り当てられないときは、イベントのアーカイブなどの可能性が表示される", async ({
  page,
}) => {
  const dialog = await openEventRoles(page, "佐藤 花子", {
    grantEventRoleError: "PRECONDITION_FAILED",
  });
  await dialog.getByRole("button", { name: /イベントを選ぶ/ }).click();
  await page.getByRole("option", { name: "Event D" }).click();
  await dialog.getByRole("button", { name: "割り当てる" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "このイベントには割り当てられません。イベントがアーカイブされたか、メンバーがテナントから外れた可能性があります。",
  );
  await expect(dialog).toContainText("割り当てたイベントはありません。");
});

const staffList = (page: Page) =>
  page.getByRole("list", { name: "割り当てたスタッフ", exact: true });

test("イベントスタッフ管理には、このイベントに割り当てたメンバーだけが表示され、メンバーを追加して外せる", async ({
  page,
}) => {
  await page.goto("/event/0000000000000001/management/members");
  await expect(staffList(page).getByRole("listitem")).toHaveText([
    "山田 太郎外す",
  ]);

  await page.getByRole("button", { name: /メンバーを選ぶ/ }).click();
  await expect(page.getByRole("option")).toHaveText(["佐藤 花子"]);
  await page.getByRole("option", { name: "佐藤 花子" }).click();
  await page.getByRole("button", { name: "追加", exact: true }).click();
  await expect(staffList(page).getByRole("listitem")).toHaveText([
    "山田 太郎外す",
    "佐藤 花子外す",
  ]);

  await staffList(page)
    .getByRole("listitem")
    .filter({ hasText: "佐藤 花子" })
    .getByRole("button", { name: "外す" })
    .click();
  await expect(staffList(page).getByRole("listitem")).toHaveText([
    "山田 太郎外す",
  ]);
});

test("イベントスタッフ管理で自分を外すと、確認したうえで外し、イベント一覧へ移る", async ({
  page,
}) => {
  await page.goto("/event/0000000000000001/management/members");
  await staffList(page)
    .getByRole("listitem")
    .filter({ hasText: "山田 太郎" })
    .getByRole("button", { name: "外す" })
    .click();
  const dialog = page.getByRole("alertdialog", {
    name: "自分をこのイベントから外す",
  });
  await dialog.getByRole("button", { name: "外す", exact: true }).click();
  await expect(page).toHaveURL("/management");
});

test("イベントスタッフ管理で割り当てたスタッフがいなければ、その旨が表示される", async ({
  page,
}) => {
  await page.goto("/event/0000000000000003/management/members");
  await expect(
    page.getByText("このイベントに割り当てたスタッフはいません。", {
      exact: true,
    }),
  ).toBeVisible();
});
