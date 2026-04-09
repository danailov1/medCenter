import { expect, test } from "@playwright/test";

function uniqueEmail(prefix = "patient") {
  return `${prefix}-${Date.now()}@example.com`;
}

const STAFF_CREDENTIALS = {
  doctor: {
    email: "ivan.petrov@medicore.center",
    password: "Doctor123!",
  },
  admin: {
    email: "admin@medicore.center",
    password: "Admin123!",
  },
};

async function signInAsStaff(page, { email, password }) {
  await page.goto("/");
  await page.locator('[data-auth-tab="staff-login"]').click();
  const staffLoginForm = page.locator("#staff-login-form");
  await staffLoginForm.locator('input[name="email"]').fill(email);
  await staffLoginForm.locator('input[name="password"]').fill(password);
  await staffLoginForm.getByRole("button").click();
  await expect(page.locator("#portal-zone")).toBeVisible();
}

test("home page loads with public landing and auth entry", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "See doctors, services, and next steps before you sign in." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Choose the right entry point" })).toBeVisible();
  await expect(page.getByLabel("Find services, doctors, or entry points")).toBeVisible();
});

test("language toggle switches public app copy to Bulgarian", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Switch site language to Bulgarian" }).click();

  await expect(page.getByRole("heading", { name: "Вижте лекарите, услугите и следващите стъпки още преди вход." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Регистрация като пациент" })).toBeVisible();
  await expect(page.getByLabel("Намерете услуги, лекари или входни точки")).toBeVisible();
});

test("search can find key pages", async ({ page }) => {
  await page.goto("/");

  await page.getByLabel("Find services, doctors, or entry points").fill("hours");
  await page.getByRole("button", { name: "Search" }).click();

  await expect(page.getByRole("article", { name: "Working Hours" })).toBeVisible();

  await page
    .getByRole("article", { name: "Working Hours" })
    .getByRole("link", { name: "Open result" })
    .click();

  await expect(page).toHaveURL(/#hours$/);
  await expect(page.locator("#hours-title")).toBeVisible();
});

test("popular search shortcuts trigger a guided search", async ({ page }) => {
  await page.goto("/");

  await page
    .getByLabel("Popular searches")
    .getByRole("button", { name: "Cardiology" })
    .click();

  await expect(page.locator("#search-summary")).toContainText('for "Cardiology"');
  await expect(page.locator("#search-summary")).toContainText("2 results");
  await expect(
    page.locator("#search-results").getByRole("article", { name: "Cardiology Consultation" }),
  ).toBeVisible();
  await expect(page.locator("#search-results")).not.toContainText("Patient Registration");
});

test("search returns Bulgarian matches after switching locale", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Switch site language to Bulgarian" }).click();
  await page.getByLabel("Намерете услуги, лекари или входни точки").fill("кардиология");
  await page.getByRole("button", { name: "Търси" }).click();

  await expect(page.locator("#search-summary")).toContainText("кардиология");
  await expect(page.locator("#search-summary")).toContainText("2 резултата");
  await expect(
    page.locator("#search-results").getByRole("article", { name: "Кардиологична консултация" }),
  ).toBeVisible();
  await expect(page.locator("#search-results")).not.toContainText("Регистрация на пациент");
});

test("patient registration opens the patient portal", async ({ page }) => {
  await page.goto("/");

  const registerForm = page.locator("#patient-register-form");
  await registerForm.getByLabel("Full Name").fill("Alice A");
  await registerForm.getByLabel("Phone").fill("+359888111222");
  await registerForm.getByLabel("Email").fill(uniqueEmail());
  await registerForm.getByLabel("Password").fill("Patient123!");
  await page.getByRole("button", { name: "Create Patient Account" }).click();

  await expect(page.locator("#portal-zone")).toBeVisible();
  await expect(page.locator(".site-header").getByRole("button", { name: "Switch site language to Bulgarian" })).toBeVisible();
  await expect(page.locator(".site-nav__links")).toBeHidden();
  await expect(page.locator("#portal-identity")).toContainText("Alice A");
  await expect(page.locator("#portal-summary")).toContainText("Upcoming appointments");
  await page.getByRole("button", { name: "Book" }).click();
  await expect(page.getByRole("heading", { name: "Book appointment" })).toBeVisible();
});

test("patient portal keeps theme and language controls inside the workspace", async ({ page }) => {
  await page.goto("/");

  const registerForm = page.locator("#patient-register-form");
  await registerForm.getByLabel("Full Name").fill("Alice A");
  await registerForm.getByLabel("Phone").fill("+359888111333");
  await registerForm.getByLabel("Email").fill(uniqueEmail("portal-patient"));
  await registerForm.getByLabel("Password").fill("Patient123!");
  await page.getByRole("button", { name: "Create Patient Account" }).click();

  const portalZone = page.locator("#portal-zone");
  const header = page.locator(".site-header");

  await expect(header.getByRole("button", { name: "Switch site language to Bulgarian" })).toBeVisible();
  await header.getByRole("button", { name: "Switch site language to Bulgarian" }).click();

  await expect(page.getByRole("heading", { name: "Пациентско табло" })).toBeVisible();
  await expect(portalZone.getByRole("button", { name: "Запиши час" })).toBeVisible();

  await header.getByRole("button", { name: "Превключи към светла тема" }).click();

  await expect
    .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
    .toBe("light");
});

test("doctor portal keeps workspace controls available", async ({ page }) => {
  await signInAsStaff(page, STAFF_CREDENTIALS.doctor);

  const header = page.locator(".site-header");
  await expect(header.getByRole("button", { name: "Switch site language to Bulgarian" })).toBeVisible();

  await header.getByRole("button", { name: "Switch site language to Bulgarian" }).click();

  await expect(page.getByRole("heading", { name: "Табло на лекаря" })).toBeVisible();
  await expect(page.locator("#portal-zone").getByRole("button", { name: "Работно време" })).toBeVisible();
});

test("super admin portal keeps workspace controls available", async ({ page }) => {
  await signInAsStaff(page, STAFF_CREDENTIALS.admin);

  const header = page.locator(".site-header");
  await expect(header.getByRole("button", { name: "Switch site language to Bulgarian" })).toBeVisible();

  await header.getByRole("button", { name: "Switch site language to Bulgarian" }).click();

  await expect(page.getByRole("heading", { name: "Оперативен преглед" })).toBeVisible();
  await expect(page.locator("#portal-zone").getByRole("button", { name: "Екип" })).toBeVisible();
});
