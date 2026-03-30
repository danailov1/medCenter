import { expect, test } from "@playwright/test";

test("home page loads with booking form", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Book Appointment" })).toBeVisible();
  await expect(page.getByLabel("Find service or doctor")).toBeVisible();
});

test("search can find key pages", async ({ page }) => {
  await page.goto("/");

  await page.getByLabel("Find service or doctor").fill("hours");
  await page.getByRole("button", { name: "Search" }).click();

  await expect(page.getByRole("article", { name: "Working Hours" })).toBeVisible();

  await page
    .getByRole("article", { name: "Working Hours" })
    .getByRole("link", { name: "Open result" })
    .click();

  await expect(page).toHaveURL(/#hours$/);
  await expect(page.locator("#hours-title")).toBeVisible();
});

test("booking shows field errors on invalid submit", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Send Request" }).click();

  await expect(page.locator('[data-field-error="patientName"]')).toContainText("valid full name");
  await expect(page.locator('[data-field-error="patientContact"]')).toContainText("valid contact");
  await expect(page.locator('[data-field-error="serviceId"]')).toContainText("choose a service");
  await expect(page.locator('[data-field-error="doctorId"]')).toContainText("choose a doctor");
  await expect(page.locator('[data-field-error="date"]')).toContainText("future date");
  await expect(page.locator('[data-field-error="time"]')).toContainText("valid time");
  await expect(page.locator('[data-field-error="humanCheck"]')).toContainText("Human check");
  await expect(page.locator('[data-field-error="consentAccepted"]')).toContainText("privacy notice");
});
