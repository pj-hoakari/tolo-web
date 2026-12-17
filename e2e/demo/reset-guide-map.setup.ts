import { expect, test } from "@playwright/test";
import { guideMapEventId, guideMapSkipReason } from "./target";

test("案内マップを見本に戻す", async ({ page }) => {
  test.skip(!guideMapEventId, guideMapSkipReason);
  await page.goto(`/event/${guideMapEventId}/management/guide-map/edit`);
  const mapTabs = page
    .getByRole("tablist", { name: "マップのタブ" })
    .getByRole("tab");
  const sampleFloor = page
    .getByRole("tablist", { name: "階のタブ" })
    .getByRole("tab", { name: /^6Fホール/ });
  await expect(mapTabs.first()).toBeVisible();
  const opened = await mapTabs.count();
  const blank = !(await sampleFloor.isVisible());
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("menuitem", { name: /^見本を開く/ }).click();
  if (!blank) {
    await expect(mapTabs).toHaveCount(opened + 1);
    await expect(mapTabs.last()).toHaveAttribute("aria-selected", "true");
  }
  await expect(sampleFloor).toBeVisible();
  const save = page
    .locator("[data-guide-map-toolbar]")
    .getByRole("button", { name: /^保存(?!ポイント)/ });
  await save.click();
  await expect(save).toHaveAccessibleName("保存しました");
});
