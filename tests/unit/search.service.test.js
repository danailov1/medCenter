import { describe, expect, it } from "vitest";
import { searchByQuery } from "../../src/features/search/service.js";

describe("searchByQuery", () => {
  it("rejects too-short query", async () => {
    const response = await searchByQuery("a");
    expect(response.error).toBeTruthy();
    expect(response.results).toHaveLength(0);
  });

  it("returns catalog matches", async () => {
    const response = await searchByQuery("cardio");
    expect(response.error).toBe("");
    expect(response.results.length).toBeGreaterThan(0);

    const serviceResult = response.results.find((result) => result.type === "service");
    expect(serviceResult?.href).toMatch(/^#service-/);
  });

  it("returns key page matches", async () => {
    const response = await searchByQuery("hours");
    expect(response.error).toBe("");

    const hasHoursPage = response.results.some(
      (result) => result.type === "page" && result.id === "page-hours" && result.href === "#hours",
    );

    expect(hasHoursPage).toBe(true);
  });
});
