import { translations } from "./dictionary.js";
import {
  getLocalizedFieldValue,
  getLocalizedFieldValues,
  getLocalizedListValue,
  getLocalizedListValues,
} from "./content.js";

const DEFAULT_LOCALE = "en";
const SUPPORTED_LOCALES = ["en", "bg"];
const STORAGE_KEY = "medicore-locale";
const listeners = new Set();

function canUseWindow() {
  return typeof window !== "undefined";
}

function readStoredLocale() {
  if (!canUseWindow() || !window.localStorage) {
    return "";
  }

  try {
    return String(window.localStorage.getItem(STORAGE_KEY) || "").trim();
  } catch {
    return "";
  }
}

function detectInitialLocale() {
  const stored = normalizeLocale(readStoredLocale());
  if (stored) {
    return stored;
  }

  if (!canUseWindow() || typeof navigator === "undefined") {
    return DEFAULT_LOCALE;
  }

  const browserLocale = normalizeLocale(navigator.language);
  return browserLocale || DEFAULT_LOCALE;
}

function getTranslationEntry(locale, path) {
  return path
    .split(".")
    .reduce((accumulator, segment) => (accumulator && segment in accumulator ? accumulator[segment] : undefined), translations[locale]);
}

function interpolate(template, params = {}) {
  return String(template || "").replace(/\{(\w+)\}/g, (_, token) => String(params[token] ?? `{${token}}`));
}

export function normalizeLocale(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .slice(0, 2);

  return SUPPORTED_LOCALES.includes(normalized) ? normalized : "";
}

let currentLocale = detectInitialLocale();

export function getLocale() {
  return currentLocale;
}

export function getLocaleTag(locale = currentLocale) {
  return locale === "bg" ? "bg-BG" : "en-GB";
}

export function t(path, params = {}, locale = currentLocale) {
  const entry = getTranslationEntry(locale, path) ?? getTranslationEntry(DEFAULT_LOCALE, path);
  if (entry === undefined || entry === null) {
    return path;
  }

  if (Array.isArray(entry)) {
    return entry.map((item) => interpolate(item, params));
  }

  if (typeof entry === "string") {
    return interpolate(entry, params);
  }

  return entry;
}

export function tc(path, count, params = {}, locale = currentLocale) {
  const entry = getTranslationEntry(locale, path) ?? getTranslationEntry(DEFAULT_LOCALE, path);
  if (!entry || typeof entry !== "object") {
    return interpolate(String(entry || path), {
      ...params,
      count,
    });
  }

  const pluralRule = new Intl.PluralRules(locale).select(Number(count));
  const template = entry[pluralRule] || entry.other || entry.one;
  return interpolate(template, {
    ...params,
    count,
  });
}

export function setLocale(nextLocale) {
  const normalized = normalizeLocale(nextLocale) || DEFAULT_LOCALE;
  if (normalized === currentLocale) {
    return currentLocale;
  }

  currentLocale = normalized;

  if (canUseWindow() && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, currentLocale);
    } catch {
      // Ignore storage failures and continue with in-memory locale.
    }
  }

  listeners.forEach((listener) => listener(currentLocale));
  return currentLocale;
}

export function toggleLocale() {
  return setLocale(currentLocale === "bg" ? "en" : "bg");
}

export function subscribeLocale(listener) {
  listeners.add(listener);
  listener(currentLocale);

  return () => {
    listeners.delete(listener);
  };
}

export function applyDocumentTranslations(root = document) {
  if (!root || typeof root.querySelectorAll !== "function") {
    return;
  }

  root.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.getAttribute("data-i18n"));
  });

  root.querySelectorAll("[data-i18n-html]").forEach((element) => {
    element.innerHTML = t(element.getAttribute("data-i18n-html"));
  });

  root.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    element.setAttribute("placeholder", t(element.getAttribute("data-i18n-placeholder")));
  });

  root.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    element.setAttribute("aria-label", t(element.getAttribute("data-i18n-aria-label")));
  });

  root.querySelectorAll("[data-i18n-aria-labelledby]").forEach((element) => {
    element.setAttribute("aria-labelledby", t(element.getAttribute("data-i18n-aria-labelledby")));
  });
}

export function syncDocumentMetadata(documentRef = document) {
  if (!documentRef) {
    return;
  }

  documentRef.documentElement.lang = currentLocale;
  documentRef.title = t("meta.title");
  const descriptionMeta = documentRef.querySelector('meta[name="description"]');
  if (descriptionMeta) {
    descriptionMeta.setAttribute("content", t("meta.description"));
  }
}

export function translateField(record, fieldName, locale = currentLocale) {
  return getLocalizedFieldValue(record, fieldName, locale);
}

export function translateList(record, fieldName, locale = currentLocale) {
  return getLocalizedListValue(record, fieldName, locale);
}

export function collectFieldValues(record, fieldName) {
  return getLocalizedFieldValues(record, fieldName);
}

export function collectListValues(record, fieldName) {
  return getLocalizedListValues(record, fieldName);
}

export function formatRoleLabel(role) {
  return t(`roles.${String(role || "public").trim()}`) || t("roles.public");
}

export function formatStatusLabelText(status) {
  const normalized = String(status || "requested").replace(/\s+/g, "_").trim().toLowerCase();
  const translated = t(`statuses.${normalized}`);
  if (translated !== `statuses.${normalized}`) {
    return translated;
  }

  return normalized
    .replace(/_/g, " ")
    .replace(/^\w/, (character) => character.toUpperCase());
}

export { DEFAULT_LOCALE, SUPPORTED_LOCALES };
