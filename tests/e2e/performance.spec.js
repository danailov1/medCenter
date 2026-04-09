import { expect, test } from "@playwright/test";

const PERF_BUDGETS = {
  domContentLoadedMs: 2500,
  loadEventMs: 4500,
  transferSizeKb: 900,
  resourcesCount: 80,
};

test("home page stays within performance budgets", async ({ page }) => {
  const response = await page.goto("/");
  await expect(response?.ok()).toBeTruthy();

  const perf = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0];
    const resources = performance.getEntriesByType("resource");

    return {
      domContentLoadedMs: navigation ? navigation.domContentLoadedEventEnd : 0,
      loadEventMs: navigation ? navigation.loadEventEnd : 0,
      transferSizeKb: navigation ? navigation.transferSize / 1024 : 0,
      resourcesCount: resources.length,
    };
  });

  expect(perf.domContentLoadedMs).toBeLessThanOrEqual(PERF_BUDGETS.domContentLoadedMs);
  expect(perf.loadEventMs).toBeLessThanOrEqual(PERF_BUDGETS.loadEventMs);
  expect(perf.transferSizeKb).toBeLessThanOrEqual(PERF_BUDGETS.transferSizeKb);
  expect(perf.resourcesCount).toBeLessThanOrEqual(PERF_BUDGETS.resourcesCount);
});
