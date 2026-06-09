import { state, elements, canUseBrowserWindow, normalizeTheme, THEME_STORAGE_KEY, THEME_META_COLORS, DEFAULT_THEME } from "./state.js";
import { t } from "../i18n/index.js";

export function updateThemeToggleState() {
  const nextTheme = state.activeTheme === "dark" ? "light" : "dark";
  elements.themeToggles.forEach((btn) => {
    btn.classList.toggle("is-active", state.activeTheme === "dark");
    btn.setAttribute("aria-pressed", state.activeTheme === "dark" ? "true" : "false");
    btn.setAttribute("aria-label",
      nextTheme === "light" ? t("nav.themeSwitchToLightAria") : t("nav.themeSwitchToDarkAria"));
  });
  elements.themeToggleLabels.forEach((label) => {
    label.textContent = state.activeTheme === "dark" ? t("nav.themeSwitchToDark") : t("nav.themeSwitchToLight");
  });
}

export function setTheme(nextTheme) {
  const normalized = normalizeTheme(nextTheme) || DEFAULT_THEME;
  state.activeTheme = normalized;

  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = normalized;
    document.documentElement.style.colorScheme = normalized;
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", THEME_META_COLORS[normalized]);
  }

  if (canUseBrowserWindow() && window.localStorage) {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, normalized); }
    catch { /* ignore */ }
  }

  updateThemeToggleState();
  return normalized;
}

export function toggleTheme() {
  return setTheme(state.activeTheme === "dark" ? "light" : "dark");
}
