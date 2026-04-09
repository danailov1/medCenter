import { describe, expect, it } from "vitest";

import { collectFieldValues } from "../../src/i18n/index.js";
import { getLocalizedFieldValue, getLocalizedListValue } from "../../src/i18n/content.js";

describe("legacy content localization", () => {
  it("translates known English-only field values to Bulgarian", () => {
    const clinicConfig = {
      averageResponseTime: "Same-day confirmation before 15:00",
    };

    expect(getLocalizedFieldValue(clinicConfig, "averageResponseTime", "bg")).toBe(
      "Потвърждение в същия ден до 15:00",
    );
  });

  it("translates known English-only list values and bios to Bulgarian", () => {
    const doctor = {
      specialties: ["Cardiology"],
      bio: "Family-centered pediatric care with vaccination and growth monitoring.",
    };

    expect(getLocalizedListValue(doctor, "specialties", "bg")).toEqual(["Кардиология"]);
    expect(getLocalizedFieldValue(doctor, "bio", "bg")).toBe(
      "Семейно ориентирана педиатрична грижа с имунизации и проследяване на растежа.",
    );
  });

  it("exposes localized fallback variants for search indexing", () => {
    const service = {
      category: "Cardiology",
    };

    expect(collectFieldValues(service, "category")).toEqual(
      expect.arrayContaining(["Cardiology", "Кардиология"]),
    );
  });
});
