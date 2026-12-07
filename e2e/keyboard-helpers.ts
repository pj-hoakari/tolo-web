import { expect, type Locator, type Page } from "@playwright/test";

export async function tabTo(page: Page, target: Locator) {
  await expect(target.first()).toBeVisible();
  const focusedTarget = target.and(page.locator(":focus"));
  for (let step = 0; step < 100; step++) {
    if (await focusedTarget.count()) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

export async function selectRadio(
  page: Page,
  group: Locator,
  name: string,
  arrow: "ArrowRight" | "ArrowLeft" = "ArrowRight",
) {
  const radios = group.getByRole("radio");
  const target = group.getByRole("radio", { name, exact: true });
  const focusedTarget = target.and(page.locator(":focus"));
  await tabTo(page, radios);
  const count = await radios.count();
  for (let step = 0; step < count && !(await focusedTarget.count()); step++) {
    await page.keyboard.press(arrow);
  }
  await expect(target).toBeFocused();
  await page.keyboard.press("Space");
  await expect(target).toBeChecked();
}
