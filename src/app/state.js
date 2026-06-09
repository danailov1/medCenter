export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const PUBLIC_SECTION_IDS = ["home", "auth", "search", "doctors", "services", "hours"];
export const DEFAULT_THEME = "dark";
export const THEME_STORAGE_KEY = "medicore-theme";
export const THEME_META_COLORS = { dark: "#07111d", light: "#f5f8fc" };

export const state = {
  activeAuthTab: "patient-register",
  activePortalView: "",
  activeServiceCategory: "all",
  activeTheme: DEFAULT_THEME,
  doctors: [],
  services: [],
  serviceCatalog: [],
  workingHours: [],
  clinicConfig: null,
  authState: null,
  doctorAvailabilityEntries: [],
  staffDirectory: [],
  auditLogs: [],
  lastSearchQuery: "",
  lastSearchResult: null,
};

function requireElement(selector) {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

function requireElements(selector) {
  const items = Array.from(document.querySelectorAll(selector));
  if (!items.length) throw new Error(`Missing elements: ${selector}`);
  return items;
}

export const elements = {
  siteHeader: requireElement(".site-header"),
  siteMenuToggle: requireElement("#site-menu-toggle"),
  themeToggles: requireElements("[data-theme-toggle]"),
  themeToggleLabels: requireElements("[data-theme-toggle-label]"),
  languageToggles: requireElements("[data-language-toggle]"),
  publicZone: requireElement("#public-zone"),
  portalZone: requireElement("#portal-zone"),
  siteNav: requireElement(".site-nav"),
  headerSessionActions: requireElement("#header-session-actions"),
  brandLabel: requireElement(".brand"),
  authBadge: requireElement("#auth-badge"),
  authGuidance: requireElement("#auth-guidance"),
  authFeedback: requireElement("#auth-feedback"),
  authTabs: Array.from(document.querySelectorAll("[data-auth-tab]")),
  patientRegisterForm: requireElement("#patient-register-form"),
  patientLoginForm: requireElement("#patient-login-form"),
  staffLoginForm: requireElement("#staff-login-form"),
  searchForm: requireElement("#search-form"),
  searchInput: requireElement("#search-input"),
  searchError: requireElement("#search-error"),
  searchSummary: requireElement("#search-summary"),
  searchResults: requireElement("#search-results"),
  searchShortcuts: Array.from(document.querySelectorAll("[data-search-shortcut-key]")),
  doctorsList: requireElement("#doctors-list"),
  serviceFilters: requireElement("#service-filters"),
  servicesList: requireElement("#services-list"),
  hoursList: requireElement("#hours-list"),
  clinicSnapshot: requireElement("#clinic-snapshot"),
  trustMetrics: requireElement("#trust-metrics"),
  portalIdentity: requireElement("#portal-identity"),
  portalSubtitle: requireElement("#portal-subtitle"),
  portalNav: requireElement("#portal-nav"),
  portalHeading: requireElement("#portal-heading"),
  portalFeedback: requireElement("#portal-feedback"),
  portalGuidance: requireElement("#portal-guidance"),
  portalSummary: requireElement("#portal-summary"),
  signOutButton: requireElement("#sign-out-button"),
  patientNextAppointment: requireElement("#patient-next-appointment"),
  patientStatusTimeline: requireElement("#patient-status-timeline"),
  bookingForm: requireElement("#booking-form"),
  bookingFeedback: requireElement("#booking-feedback"),
  bookingPolicy: requireElement("#booking-policy"),
  bookingTimeGuidance: requireElement("#booking-time-guidance"),
  bookingTimeSlots: requireElement("#booking-time-slots"),
  patientAppointmentsList: requireElement("#patient-appointments-list"),
  patientProfileForm: requireElement("#patient-profile-form"),
  patientProfileFeedback: requireElement("#patient-profile-feedback"),
  doctorCapacity: requireElement("#doctor-capacity"),
  doctorTodaySchedule: requireElement("#doctor-today-schedule"),
  doctorQueueList: requireElement("#doctor-queue-list"),
  doctorHoursForm: requireElement("#doctor-hours-form"),
  doctorWeeklyTemplate: requireElement("#doctor-weekly-template"),
  doctorHoursFeedback: requireElement("#doctor-hours-feedback"),
  doctorExceptionForm: requireElement("#doctor-exception-form"),
  doctorExceptionFeedback: requireElement("#doctor-exception-feedback"),
  doctorExceptionList: requireElement("#doctor-exception-list"),
  adminSummaryCards: requireElement("#admin-summary-cards"),
  adminCreateDoctorForm: requireElement("#admin-create-doctor-form"),
  adminCreateDoctorFeedback: requireElement("#admin-create-doctor-feedback"),
  adminStaffList: requireElement("#admin-staff-list"),
  adminDoctorProfileForm: requireElement("#admin-doctor-profile-form"),
  adminDoctorProfileFeedback: requireElement("#admin-doctor-profile-feedback"),
  adminServiceForm: requireElement("#admin-service-form"),
  adminServiceFeedback: requireElement("#admin-service-feedback"),
  adminClinicConfigForm: requireElement("#admin-clinic-config-form"),
  adminClinicConfigFeedback: requireElement("#admin-clinic-config-feedback"),
  adminServicesList: requireElement("#admin-services-list"),
  adminAuditList: requireElement("#admin-audit-list"),
  portalViews: Array.from(document.querySelectorAll("[data-portal-view]")),
  siteNavLinks: Array.from(document.querySelectorAll(".site-nav a[href^='#']")),
};

export function canUseBrowserWindow() {
  return typeof window !== "undefined";
}

export function normalizeTheme(value) {
  const v = String(value || "").trim().toLowerCase();
  return ["dark", "light"].includes(v) ? v : "";
}

export function readStoredTheme() {
  if (!canUseBrowserWindow() || !window.localStorage) return "";
  try {
    return String(window.localStorage.getItem(THEME_STORAGE_KEY) || "").trim();
  } catch { return ""; }
}

export function detectInitialTheme() {
  const dt = typeof document !== "undefined"
    ? normalizeTheme(document.documentElement.dataset.theme) : "";
  return dt || normalizeTheme(readStoredTheme()) || DEFAULT_THEME;
}

export function getShortDateFormatter() {
  return new Intl.DateTimeFormat(document.documentElement.lang || "en", {
    weekday: "short", day: "numeric", month: "short",
  });
}

export function getTodayInputValue() {
  return new Date().toISOString().slice(0, 10);
}

export function formatDateLabel(dateValue) {
  if (!dateValue) return "";
  const parsed = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? String(dateValue)
    : getShortDateFormatter().format(parsed);
}

export function formatDateTimeLabel(dateValue, timeValue) {
  if (!dateValue && !timeValue) return "";
  const dateLabel = formatDateLabel(dateValue);
  const timeLabel = String(timeValue || "").trim();
  return timeLabel ? `${dateLabel}, ${timeLabel}` : dateLabel;
}

export function toFormObject(formElement) {
  return Object.fromEntries(new FormData(formElement).entries());
}

export function setFeedback(element, message, isSuccess = true) {
  element.textContent = message;
  element.classList.toggle("booking-feedback--error", !isSuccess && Boolean(message));
  element.classList.toggle("booking-feedback--success", isSuccess && Boolean(message));
}

export function setQuietFeedback(element, message = "") {
  element.textContent = message;
  element.classList.remove("booking-feedback--error", "booking-feedback--success");
}

export function clearFormErrors(formElement) {
  formElement.querySelectorAll("[data-field-error]").forEach((el) => { el.textContent = ""; });
  formElement.querySelectorAll("input, select").forEach((el) => { el.removeAttribute("aria-invalid"); });
}

export function renderFormErrors(formElement, errors = {}) {
  clearFormErrors(formElement);
  Object.entries(errors).forEach(([fieldName, message]) => {
    const control = formElement.elements.namedItem(fieldName);
    if (control && typeof control.setAttribute === "function") {
      control.setAttribute("aria-invalid", "true");
    }
    const errorElement = formElement.querySelector(`[data-field-error="${fieldName}"]`);
    if (errorElement) errorElement.textContent = message;
  });
}

export function isMobileViewport(breakpoint = "720px") {
  return typeof window !== "undefined" && window.matchMedia(`(max-width: ${breakpoint})`).matches;
}
