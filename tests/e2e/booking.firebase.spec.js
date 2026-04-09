import { expect, test } from "@playwright/test";

function bookingDate(daysAhead = 2) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + daysAhead);
  while ([0, 6].includes(date.getDay())) {
    date.setDate(date.getDate() + 1);
  }
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function uniqueEmail(prefix = "patient") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
}

async function registerPatient(page, email, fullName = "Alice A") {
  await page.goto("/");
  const registerForm = page.locator("#patient-register-form");
  await registerForm.getByLabel("Full Name").fill(fullName);
  await registerForm.getByLabel("Phone").fill("+359888123456");
  await registerForm.getByLabel("Email").fill(email);
  await registerForm.getByLabel("Password").fill("Patient123!");
  await page.getByRole("button", { name: "Create Patient Account" }).click();
  await expect(page.locator("#portal-zone")).toBeVisible();
}

async function openBooking(page) {
  await page.getByRole("button", { name: "Book" }).click();
  await expect(page.getByRole("heading", { name: "Book appointment" })).toBeVisible();
}

async function fillValidBookingForm(page, overrides = {}) {
  const bookingForm = page.locator("#booking-form");
  await page.getByRole("button", { name: "Book" }).click();
  await bookingForm.locator('input[name="patientName"]').fill(overrides.patientName || "Alice A");
  await bookingForm.locator('input[name="patientContact"]').fill(overrides.patientContact || "alice@example.com");
  await bookingForm.locator('select[name="serviceId"]').selectOption(overrides.serviceId || "srv-cardiology-consult");
  await bookingForm.locator('select[name="doctorId"]').selectOption(overrides.doctorId || "doc-petrov");
  await bookingForm.locator('input[name="date"]').fill(overrides.date || bookingDate(3));
  await bookingForm.locator('input[name="time"]').fill(overrides.time || "11:00");
}

test.describe("booking flow against firebase emulator", () => {
  test("submits booking successfully", async ({ page }) => {
    await registerPatient(page, uniqueEmail());
    await openBooking(page);
    await fillValidBookingForm(page);
    await page.getByRole("button", { name: "Submit Appointment Request" }).click();

    await expect(page.locator("#booking-feedback")).toContainText("submitted successfully");
  });

  test("shows conflict message when slot is already occupied", async ({ page }) => {
    const date = bookingDate(4);

    await registerPatient(page, uniqueEmail("first"), "First Patient");
    await fillValidBookingForm(page, {
      patientName: "First Patient",
      patientContact: "first@example.com",
      date,
      time: "10:30",
    });
    await page.getByRole("button", { name: "Submit Appointment Request" }).click();
    await expect(page.locator("#booking-feedback")).toContainText("submitted successfully");

    await page.getByRole("button", { name: "Sign Out" }).click();
    await registerPatient(page, uniqueEmail("second"), "Second Patient");
    await fillValidBookingForm(page, {
      patientName: "Second Patient",
      patientContact: "second@example.com",
      date,
      time: "10:30",
    });
    await page.getByRole("button", { name: "Submit Appointment Request" }).click();

    await expect(page.locator("#booking-feedback")).toContainText("conflict");
  });
});
