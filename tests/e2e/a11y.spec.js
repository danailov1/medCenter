import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function tabUntilFocused(page, locator, maxSteps = 20) {
  for (let step = 0; step < maxSteps; step += 1) {
    if (await locator.evaluate((element) => element === document.activeElement)) {
      return true;
    }

    await page.keyboard.press("Tab");
  }

  return locator.evaluate((element) => element === document.activeElement);
}

test("keyboard flow reaches key controls in order", async ({ page }) => {
  await page.goto("/");

  const servicesLink = page.getByRole("link", { name: "Services" });
  const registerButton = page.getByRole("button", { name: "Register" }).first();

  const reachedServices = await tabUntilFocused(page, servicesLink, 12);
  expect(reachedServices).toBe(true);

  const reachedRegister = await tabUntilFocused(page, registerButton, 8);
  expect(reachedRegister).toBe(true);
});

test("focused input has visible focus indicator", async ({ page }) => {
  await page.goto("/");

  const searchInput = page.getByLabel("Find services, doctors, or entry points");
  await searchInput.focus();

  const focusStyles = await searchInput.evaluate((element) => {
    const styles = window.getComputedStyle(element);
    return {
      outlineStyle: styles.outlineStyle,
      outlineWidth: styles.outlineWidth,
      boxShadow: styles.boxShadow,
    };
  });

  const hasOutline = focusStyles.outlineStyle !== "none" && focusStyles.outlineWidth !== "0px";
  const hasBoxShadow = focusStyles.boxShadow && focusStyles.boxShadow !== "none";

  expect(hasOutline || hasBoxShadow).toBe(true);
});

test("axe contrast and keyboard smoke checks pass", async ({ page }) => {
  await page.goto("/");

  const axe = new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .include("body");

  const results = await axe.analyze();
  expect(results.violations).toEqual([]);
});
