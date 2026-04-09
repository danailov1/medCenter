import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: ["booking.firebase.spec.js", "a11y.spec.js", "performance.spec.js"],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || process.env.SERVER_URL || "http://localhost:5173",
    headless: true,
  },
});
