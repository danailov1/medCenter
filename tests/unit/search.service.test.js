import { describe, expect, it, vi } from "vitest";

vi.mock("../../src/features/doctors/repository.js", () => ({
  fetchDoctors: vi.fn(async () => ([
    {
      id: "doc-petrov",
      doctorId: "doc-petrov",
      fullName: "Dr. Ivan Petrov",
      specialties: ["Cardiology"],
      bio: "12 years in preventive cardiology and chronic care follow-up.",
      active: true,
    },
  ])),
}));

vi.mock("../../src/features/services/repository.js", () => ({
  fetchServices: vi.fn(async () => ([
    {
      id: "srv-cardiology-consult",
      name: "Cardiology Consultation",
      category: "Cardiology",
      description: "Clinical assessment, ECG interpretation, and cardiovascular risk planning.",
      active: true,
    },
  ])),
}));

vi.mock("../../src/services/telemetry.js", () => ({
  trackSearchEvent: vi.fn(),
}));

import { searchByQuery } from "../../src/features/search/service.js";
import { setLocale } from "../../src/i18n/index.js";

describe("searchByQuery", () => {
  it("rejects too-short query", async () => {
    setLocale("en");
    const response = await searchByQuery("a");
    expect(response.error).toBeTruthy();
    expect(response.results).toHaveLength(0);
  });

  it("returns catalog matches", async () => {
    setLocale("en");
    const response = await searchByQuery("cardio");
    expect(response.error).toBe("");
    expect(response.results.length).toBeGreaterThan(0);

    const serviceResult = response.results.find((result) => result.type === "service");
    expect(serviceResult?.href).toMatch(/^#service-/);
  });

  it("returns key page matches", async () => {
    setLocale("en");
    const response = await searchByQuery("hours");
    expect(response.error).toBe("");

    const hasHoursPage = response.results.some(
      (result) => result.type === "page" && result.id === "page-hours" && result.href === "#hours",
    );

    expect(hasHoursPage).toBe(true);
  });

  it("matches Bulgarian queries against legacy English-only catalog records", async () => {
    setLocale("bg");
    const serviceResponse = await searchByQuery("кардиология");
    expect(serviceResponse.error).toBe("");
    expect(serviceResponse.results).toEqual([
      expect.objectContaining({
        type: "service",
        title: "Кардиологична консултация",
        subtitle: "Кардиология",
      }),
      expect.objectContaining({
        type: "doctor",
        title: "Д-р Иван Петров",
        subtitle: "Кардиология",
      }),
    ]);

    const hasPageResult = serviceResponse.results.some((result) => result.type === "page");
    expect(hasPageResult).toBe(false);

    const pageResponse = await searchByQuery("услуга");
    expect(pageResponse.error).toBe("");
    expect(pageResponse.results.some((result) => result.type === "page" && result.id === "page-services")).toBe(true);
  });
});
