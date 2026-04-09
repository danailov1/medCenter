import { t } from "../../i18n/index.js";

export function validateSearchQuery(query) {
  const text = String(query || "").trim();

  if (text.length < 2) {
    return {
      isValid: false,
      error: t("validation.searchMinCharacters"),
    };
  }

  return { isValid: true, error: "" };
}
