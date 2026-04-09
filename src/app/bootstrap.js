import {
  acceptAppointmentProposalRequest,
  approveAppointmentRequest,
  cancelAppointmentRequest,
  declineAppointmentProposalRequest,
  getBookingFormOptions,
  getDoctorDashboard,
  getPatientDashboard,
  getSuperAdminDashboard,
  loadAppointmentsForCurrentRole,
  rejectAppointmentRequest,
  rescheduleAppointmentRequest,
  submitAppointment,
} from "../features/appointments/service.js";
import { listAvailableAppointmentTimes } from "../features/appointments/validators.js";
import { renderBookingSelects, renderBookingTimeSlots } from "../features/appointments/view.js";
import {
  createDoctorStaffAccount,
  getAuthState,
  listStaffDirectory,
  loadClinicConfiguration,
  loadRoleAuditLogs,
  registerPatient,
  saveClinicConfiguration,
  signInWithCredentials,
  signOutCurrentUser,
  subscribeAuthState,
  updateCurrentUserProfile,
  updateStaffAccess,
} from "../features/auth/service.js";
import { fetchDoctors, fetchWorkingHours, replaceDoctorAvailability, saveDoctorProfile } from "../features/doctors/repository.js";
import { renderDoctorCards } from "../features/doctors/view.js";
import { searchByQuery } from "../features/search/service.js";
import { renderSearchResults } from "../features/search/view.js";
import { fetchAllServices, fetchServiceCategories, fetchServices, saveService } from "../features/services/repository.js";
import {
  applyDocumentTranslations,
  formatRoleLabel,
  formatStatusLabelText,
  getLocale,
  getLocaleTag,
  subscribeLocale,
  syncDocumentMetadata,
  t,
  tc,
  toggleLocale,
  translateField,
  translateList,
} from "../i18n/index.js";
import { mergeLocalizedFields } from "../i18n/content.js";
import { showErrorToast, showInfoToast, showSuccessToast } from "../services/toast.js";
import { renderCategoryFilters, renderServiceCards } from "../features/services/view.js";

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PUBLIC_SECTION_IDS = ["home", "auth", "search", "doctors", "services", "hours"];
const DEFAULT_THEME = "dark";
const THEME_STORAGE_KEY = "medicore-theme";
const THEME_META_COLORS = {
  dark: "#07111d",
  light: "#f5f8fc",
};

function canUseBrowserWindow() {
  return typeof window !== "undefined";
}

function normalizeTheme(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return ["dark", "light"].includes(normalized) ? normalized : "";
}

function readStoredTheme() {
  if (!canUseBrowserWindow() || !window.localStorage) {
    return "";
  }

  try {
    return String(window.localStorage.getItem(THEME_STORAGE_KEY) || "").trim();
  } catch {
    return "";
  }
}

function detectInitialTheme() {
  const documentTheme = typeof document !== "undefined"
    ? normalizeTheme(document.documentElement.dataset.theme)
    : "";
  return documentTheme || normalizeTheme(readStoredTheme()) || DEFAULT_THEME;
}

const state = {
  activeAuthTab: "patient-register",
  activePortalView: "",
  activeServiceCategory: "all",
  activeTheme: detectInitialTheme(),
  doctors: [],
  services: [],
  serviceCatalog: [],
  workingHours: [],
  clinicConfig: null,
  authState: getAuthState(),
  doctorAvailabilityEntries: [],
  staffDirectory: [],
  auditLogs: [],
  lastSearchQuery: "",
  lastSearchResult: null,
};

function requireElement(selector) {
  const element = document.querySelector(selector);
  if (!element) {
    throw new Error(`Missing required element: ${selector}`);
  }

  return element;
}

function requireElements(selector) {
  const items = Array.from(document.querySelectorAll(selector));
  if (!items.length) {
    throw new Error(`Missing required elements: ${selector}`);
  }

  return items;
}

const elements = {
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

function getShortDateFormatter() {
  return new Intl.DateTimeFormat(getLocaleTag(), {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function getWeekdayLabel(dayCode) {
  return t(`weekdays.${dayCode}`) || dayCode;
}

function formatCountLabel(count, key) {
  return tc(`counts.${key}`, count);
}

function formatConfigValue(value, fallback = t("common.notConfigured")) {
  const normalized = String(value || "").trim();
  return normalized || fallback;
}

function updateLocalizedSearchShortcuts() {
  elements.searchShortcuts.forEach((button) => {
    const translationKey = button.dataset.searchShortcutKey || "";
    const localizedLabel = translationKey ? t(translationKey) : "";
    if (localizedLabel) {
      button.textContent = localizedLabel;
      button.dataset.searchShortcut = localizedLabel;
    }
  });
}

function updateLanguageToggleState() {
  const isBulgarian = getLocale() === "bg";
  elements.languageToggles.forEach((button) => {
    button.classList.toggle("is-active", isBulgarian);
    button.setAttribute("aria-pressed", isBulgarian ? "true" : "false");
  });
}

function updateThemeToggleState() {
  const nextTheme = state.activeTheme === "dark" ? "light" : "dark";
  elements.themeToggles.forEach((button) => {
    button.classList.toggle("is-active", state.activeTheme === "dark");
    button.setAttribute("aria-pressed", state.activeTheme === "dark" ? "true" : "false");
    button.setAttribute(
      "aria-label",
      nextTheme === "light" ? t("nav.themeSwitchToLightAria") : t("nav.themeSwitchToDarkAria"),
    );
  });
  elements.themeToggleLabels.forEach((label) => {
    label.textContent = state.activeTheme === "dark" ? t("nav.themeSwitchToDark") : t("nav.themeSwitchToLight");
  });
}

function setTheme(nextTheme) {
  const normalizedTheme = normalizeTheme(nextTheme) || DEFAULT_THEME;
  state.activeTheme = normalizedTheme;

  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = normalizedTheme;
    document.documentElement.style.colorScheme = normalizedTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_META_COLORS[normalizedTheme]);
  }

  if (canUseBrowserWindow() && window.localStorage) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalizedTheme);
    } catch {
      // Ignore storage failures and continue with in-memory theme.
    }
  }

  updateThemeToggleState();
  return normalizedTheme;
}

function toggleTheme() {
  return setTheme(state.activeTheme === "dark" ? "light" : "dark");
}

function applyStaticTranslations() {
  applyDocumentTranslations(document);
  syncDocumentMetadata(document);
  updateLocalizedSearchShortcuts();
  updateLanguageToggleState();
  updateThemeToggleState();
}

function getCategoryLabel(category) {
  if (category === "all") {
    return t("services.all");
  }

  const sourceService = state.serviceCatalog.find((service) => service.category === category);
  return sourceService ? translateField(sourceService, "category") : category;
}

function toFormObject(formElement) {
  return Object.fromEntries(new FormData(formElement).entries());
}

function getTodayInputValue() {
  return new Date().toISOString().slice(0, 10);
}

function formatDateLabel(dateValue) {
  if (!dateValue) {
    return t("common.notScheduled");
  }

  const parsed = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? String(dateValue)
    : getShortDateFormatter().format(parsed);
}

function formatDateTimeLabel(dateValue, timeValue) {
  if (!dateValue && !timeValue) {
    return t("common.notScheduled");
  }

  const dateLabel = formatDateLabel(dateValue);
  const timeLabel = String(timeValue || "").trim();
  return timeLabel ? `${dateLabel} ${t("common.at")} ${timeLabel}` : dateLabel;
}

function getAppointmentDisplayDate(appointment) {
  return appointment?.proposedDate || appointment?.date || "";
}

function getAppointmentDisplayTime(appointment) {
  return appointment?.proposedTime || appointment?.time || "";
}

function formatStatusLabel(status) {
  return formatStatusLabelText(status);
}

function getStatusTone(status) {
  if (["approved", "active", "confirmed"].includes(status)) {
    return "success";
  }

  if (["canceled", "rejected", "disabled", "revoked"].includes(status)) {
    return "error";
  }

  if (["requested", "pending", "pending_patient_confirmation"].includes(status)) {
    return "warning";
  }

  return "info";
}

function setFeedback(element, message, isSuccess = true) {
  element.textContent = message;
  element.classList.toggle("booking-feedback--error", !isSuccess && Boolean(message));
  element.classList.toggle("booking-feedback--success", isSuccess && Boolean(message));
}

function setQuietFeedback(element, message = "") {
  element.textContent = message;
  element.classList.remove("booking-feedback--error", "booking-feedback--success");
}

function notifyAction(message, isSuccess = true, tone = "") {
  const normalizedMessage = String(message || "").trim();
  if (!normalizedMessage) {
    return;
  }

  if (tone === "info") {
    showInfoToast(normalizedMessage);
    return;
  }

  if (isSuccess) {
    showSuccessToast(normalizedMessage);
    return;
  }

  showErrorToast(normalizedMessage);
}

function notifyResult(result, options = {}) {
  if (!result || !result.message) {
    return;
  }

  notifyAction(
    result.message,
    result.isSuccess !== false,
    options.tone || (result.isSuccess ? "success" : "error"),
  );
}

async function withBusyButton(formElement, pendingLabel, task) {
  const button = formElement?.querySelector?.('button[type="submit"]');
  if (!(button instanceof HTMLButtonElement)) {
    return task();
  }

  const originalLabel = button.dataset.originalLabel || button.textContent || "";
  button.dataset.originalLabel = originalLabel;
  button.disabled = true;
  button.classList.add("is-busy");
  button.textContent = pendingLabel;

  try {
    return await task();
  } finally {
    button.disabled = false;
    button.classList.remove("is-busy");
    button.textContent = originalLabel;
  }
}

function clearFormErrors(formElement) {
  formElement.querySelectorAll("[data-field-error]").forEach((element) => {
    element.textContent = "";
  });
  formElement.querySelectorAll("input, select").forEach((element) => {
    element.removeAttribute("aria-invalid");
  });
}

function renderFormErrors(formElement, errors = {}) {
  clearFormErrors(formElement);
  Object.entries(errors).forEach(([fieldName, message]) => {
    const control = formElement.elements.namedItem(fieldName);
    if (control && typeof control.setAttribute === "function") {
      control.setAttribute("aria-invalid", "true");
    }

    const errorElement = formElement.querySelector(`[data-field-error="${fieldName}"]`);
    if (errorElement) {
      errorElement.textContent = message;
    }
  });
}

function clearAppointmentActionErrors(rootElement) {
  rootElement.querySelectorAll("[data-appointment-action-feedback]").forEach((element) => {
    setFeedback(element, "", true);
  });
  rootElement.querySelectorAll("[data-appointment-field-error]").forEach((element) => {
    element.textContent = "";
  });
  rootElement.querySelectorAll("[data-reschedule-date], [data-reschedule-time]").forEach((element) => {
    element.removeAttribute("aria-invalid");
  });
}

function renderAppointmentActionErrors(cardElement, errors = {}, fallbackMessage = "") {
  const dateInput = cardElement.querySelector("[data-reschedule-date]");
  const timeInput = cardElement.querySelector("[data-reschedule-time]");
  const dateError = cardElement.querySelector('[data-appointment-field-error="date"]');
  const timeError = cardElement.querySelector('[data-appointment-field-error="time"]');
  const feedback = cardElement.querySelector("[data-appointment-action-feedback]");

  if (dateInput instanceof HTMLInputElement) {
    if (errors.date) {
      dateInput.setAttribute("aria-invalid", "true");
    } else {
      dateInput.removeAttribute("aria-invalid");
    }
  }

  if (timeInput instanceof HTMLInputElement) {
    if (errors.time) {
      timeInput.setAttribute("aria-invalid", "true");
    } else {
      timeInput.removeAttribute("aria-invalid");
    }
  }

  if (dateError) {
    dateError.textContent = errors.date || "";
  }

  if (timeError) {
    timeError.textContent = errors.time || "";
  }

  if (feedback) {
    const message = errors.date || errors.time ? "" : fallbackMessage;
    setFeedback(feedback, message, false);
  }
}

function setPublicNavState(activeSectionId) {
  elements.siteNavLinks.forEach((link) => {
    const matches = link.getAttribute("href") === `#${activeSectionId}`;
    link.classList.toggle("is-active", matches);
    if (matches) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
}

function isMobileHeaderViewport() {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches;
}

function setMobileMenuOpen(isOpen) {
  const shouldOpen = Boolean(isOpen) && !elements.siteMenuToggle.hidden && isMobileHeaderViewport();
  elements.siteHeader.classList.toggle("site-header--menu-open", shouldOpen);
  elements.siteMenuToggle.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
  elements.siteMenuToggle.setAttribute("aria-label", shouldOpen ? t("nav.menuCloseAria") : t("nav.menuOpenAria"));
  const label = elements.siteMenuToggle.querySelector(".site-menu-toggle__label");
  if (label) {
    label.textContent = shouldOpen ? t("common.close") : t("common.menu");
  }
}

function closeMobileMenu() {
  setMobileMenuOpen(false);
}

function initializePublicNav() {
  setPublicNavState("home");

  if (typeof IntersectionObserver !== "function") {
    return;
  }

  const sections = PUBLIC_SECTION_IDS
    .map((id) => document.getElementById(id))
    .filter((section) => section instanceof HTMLElement);

  const observer = new IntersectionObserver(
    (entries) => {
      const visibleEntry = entries
        .filter((entry) => entry.isIntersecting)
        .sort((first, second) => second.intersectionRatio - first.intersectionRatio)[0];

      if (visibleEntry?.target?.id) {
        setPublicNavState(visibleEntry.target.id);
      }
    },
    {
      rootMargin: "-30% 0px -50% 0px",
      threshold: [0.2, 0.35, 0.6],
    },
  );

  sections.forEach((section) => observer.observe(section));
  window.addEventListener("hashchange", () => {
    const hashId = window.location.hash.replace("#", "");
    if (PUBLIC_SECTION_IDS.includes(hashId)) {
      setPublicNavState(hashId);
    }
  });
}

function renderClinicSnapshot() {
  const config = state.clinicConfig || {};
  const clinicName = formatConfigValue(translateField(config, "clinicName"), t("clinic.defaultName"));
  elements.brandLabel.textContent = clinicName;
  document.title = clinicName;
  elements.clinicSnapshot.innerHTML = `
    <h2>${clinicName}</h2>
    <dl class="detail-list">
      <div>
        <dt>${t("clinic.snapshot.urgentLine")}</dt>
        <dd>${formatConfigValue(config.urgentLine)}</dd>
      </div>
      <div>
        <dt>${t("clinic.snapshot.receptionHours")}</dt>
        <dd>${formatConfigValue(translateField(config, "receptionHoursLabel"))}</dd>
      </div>
      <div>
        <dt>${t("clinic.snapshot.response")}</dt>
        <dd>${formatConfigValue(translateField(config, "averageResponseTime"))}</dd>
      </div>
      <div>
        <dt>${t("clinic.snapshot.activeDoctors")}</dt>
        <dd>${state.doctors.length}</dd>
      </div>
    </dl>
  `;
}

function renderTrustMetrics() {
  const config = state.clinicConfig || {};
  const specialistCategories = new Set(
    state.services.map((service) => String(translateField(service, "category") || "").trim()).filter(Boolean),
  );

  elements.trustMetrics.innerHTML = `
    <article class="metric-card">
      <p class="metric-card__value">${specialistCategories.size || 0}</p>
      <p class="metric-card__label">${t("clinic.metrics.specialistTracks")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${Number(config.bookingLeadHours || 0)} ${t("common.hours")}</p>
      <p class="metric-card__label">${t("clinic.metrics.bookingLead")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${formatConfigValue(translateField(config, "averageResponseTime"), t("common.configured"))}</p>
      <p class="metric-card__label">${t("clinic.metrics.responseTarget")}</p>
    </article>
  `;
}

function renderSearchSummary(query = "", resultsCount = 0, hasError = false) {
  if (!query) {
    elements.searchSummary.textContent = t("search.summaryDefault");
    return;
  }

  if (hasError) {
    elements.searchSummary.textContent = t("search.summaryInvalid", { query });
    return;
  }

  elements.searchSummary.textContent = resultsCount
    ? t("search.summaryResults", { query, countLabel: formatCountLabel(resultsCount, "result") })
    : t("search.summaryEmpty", { query });
}

function resetSearchPresentationIfIdle() {
  if (String(elements.searchInput.value || "").trim()) {
    return;
  }

  elements.searchError.textContent = "";
  elements.searchResults.innerHTML = "";
  renderSearchSummary();
}

function renderBookingTimeSuggestions() {
  const serviceId = String(elements.bookingForm.elements.namedItem("serviceId")?.value || "").trim();
  const doctorId = String(elements.bookingForm.elements.namedItem("doctorId")?.value || "").trim();
  const date = String(elements.bookingForm.elements.namedItem("date")?.value || "").trim();
  const timeInput = elements.bookingForm.elements.namedItem("time");
  const activeTime = timeInput instanceof HTMLInputElement ? String(timeInput.value || "").trim().slice(0, 5) : "";

  if (!serviceId || !doctorId || !date) {
    renderBookingTimeSlots(elements.bookingTimeSlots, [], activeTime, () => {});
    setQuietFeedback(
      elements.bookingTimeGuidance,
      t("portal.suggestedTimesHint"),
    );
    return;
  }

  const { slots, reason } = listAvailableAppointmentTimes(
    {
      serviceId,
      doctorId,
      date,
    },
    {
      doctors: state.doctors,
      services: state.services,
      workingHours: state.workingHours,
    },
    {
      minimumLeadHours: Number(state.clinicConfig?.bookingLeadHours || 0),
    },
  );

  if (timeInput instanceof HTMLInputElement && activeTime && slots.length > 0 && !slots.includes(activeTime)) {
    timeInput.value = "";
  }

  const nextActiveTime = timeInput instanceof HTMLInputElement ? String(timeInput.value || "").trim().slice(0, 5) : "";
  renderBookingTimeSlots(elements.bookingTimeSlots, slots, nextActiveTime, (selectedSlot) => {
    if (!(timeInput instanceof HTMLInputElement)) {
      return;
    }

    timeInput.value = selectedSlot;
    renderBookingTimeSuggestions();
  });

  if (!slots.length) {
    setQuietFeedback(elements.bookingTimeGuidance, reason || t("portal.suggestedTimesEmpty"));
    return;
  }

  if (nextActiveTime && !slots.includes(nextActiveTime)) {
    setQuietFeedback(
      elements.bookingTimeGuidance,
      t("portal.suggestedTimesInvalid"),
    );
    return;
  }

  setQuietFeedback(
    elements.bookingTimeGuidance,
    t("portal.suggestedTimesAvailable", {
      countLabel: formatCountLabel(slots.length, "suggestedTime"),
    }),
  );
}

function renderPortalSummary(cards = [], guidance = "") {
  elements.portalGuidance.textContent = guidance;
  elements.portalSummary.innerHTML = cards
    .map((card) => `
      <article class="summary-card">
        <p class="summary-card__value">${card.value}</p>
        <p class="summary-card__label">${card.label}</p>
      </article>
    `)
    .join("");
}

function renderPublicHours(doctors, entries) {
  if (!doctors.length) {
    elements.hoursList.innerHTML = `<p class="history-empty">${t("doctors.hoursEmpty")}</p>`;
    return;
  }

  const groupedEntries = doctors.map((doctor) => {
    const doctorEntries = entries
      .filter((entry) => entry.doctorId === doctor.doctorId && entry.entryType === "weekly" && entry.enabled !== false)
      .sort((first, second) => WEEKDAY_LABELS.indexOf(first.dayOfWeek) - WEEKDAY_LABELS.indexOf(second.dayOfWeek));

    const summary = doctorEntries.length
      ? doctorEntries.map((entry) => `${getWeekdayLabel(entry.dayOfWeek)}: ${entry.startTime} - ${entry.endTime}`).join("<br />")
      : t("doctors.hoursFallback");

    return `
      <article class="hours-card">
        <h3>${translateField(doctor, "fullName")}</h3>
        <p class="card__tag">${translateList(doctor, "specialties").join(", ") || t("common.generalPractice")}</p>
        <p class="card__meta">${t("doctors.hoursMeta")}</p>
        <p>${summary}</p>
      </article>
    `;
  });

  elements.hoursList.innerHTML = groupedEntries.join("");
}

async function renderServices(category = state.activeServiceCategory) {
  const services = await fetchServices(category);
  state.services = services;
  if (category === "all" || state.serviceCatalog.length === 0) {
    state.serviceCatalog = services;
  }
  const categories = await fetchServiceCategories();
  renderCategoryFilters(elements.serviceFilters, categories.map((categoryOption) => ({
    id: categoryOption,
    label: getCategoryLabel(categoryOption),
  })), category, async (nextCategory) => {
    state.activeServiceCategory = nextCategory;
    await renderServices(nextCategory);
  });
  renderServiceCards(elements.servicesList, services);
}

function setAuthTab(tabName) {
  state.activeAuthTab = tabName;
  elements.authTabs.forEach((button) => {
    const isActive = button.dataset.authTab === tabName;
    button.classList.toggle("auth-tab--active", isActive);
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
  elements.patientRegisterForm.hidden = tabName !== "patient-register";
  elements.patientLoginForm.hidden = tabName !== "patient-login";
  elements.staffLoginForm.hidden = tabName !== "staff-login";
}

function getPortalViewsForRole(role) {
  if (role === "patient") {
    return [
      { id: "patient-dashboard", label: t("portal.views.patientDashboard.label"), heading: t("portal.views.patientDashboard.heading") },
      { id: "patient-booking", label: t("portal.views.patientBooking.label"), heading: t("portal.views.patientBooking.heading") },
      { id: "patient-appointments", label: t("portal.views.patientAppointments.label"), heading: t("portal.views.patientAppointments.heading") },
      { id: "patient-profile", label: t("portal.views.patientProfile.label"), heading: t("portal.views.patientProfile.heading") },
    ];
  }

  if (role === "doctor") {
    return [
      { id: "doctor-dashboard", label: t("portal.views.doctorDashboard.label"), heading: t("portal.views.doctorDashboard.heading") },
      { id: "doctor-hours", label: t("portal.views.doctorHours.label"), heading: t("portal.views.doctorHours.heading") },
      { id: "doctor-queue", label: t("portal.views.doctorQueue.label"), heading: t("portal.views.doctorQueue.heading") },
    ];
  }

  if (role === "super_admin") {
    return [
      { id: "admin-dashboard", label: t("portal.views.adminDashboard.label"), heading: t("portal.views.adminDashboard.heading") },
      { id: "admin-staff", label: t("portal.views.adminStaff.label"), heading: t("portal.views.adminStaff.heading") },
      { id: "admin-profiles", label: t("portal.views.adminProfiles.label"), heading: t("portal.views.adminProfiles.heading") },
      { id: "admin-clinic", label: t("portal.views.adminClinic.label"), heading: t("portal.views.adminClinic.heading") },
      { id: "admin-audit", label: t("portal.views.adminAudit.label"), heading: t("portal.views.adminAudit.heading") },
    ];
  }

  return [];
}

function renderHeaderActions(authState) {
  if (authState.status === "loading") {
    elements.headerSessionActions.classList.remove("site-header__actions--session");
    elements.headerSessionActions.innerHTML = "";
    return;
  }

  elements.headerSessionActions.classList.toggle("site-header__actions--session", authState.isAuthenticated);
  if (authState.isAuthenticated) {
    elements.headerSessionActions.innerHTML = `
      <span class="session-badge">${formatRoleLabel(authState.role).toUpperCase()}</span>
    `;
    return;
  }

  elements.headerSessionActions.innerHTML = `
    <button class="button button--ghost" type="button" data-open-auth="patient-login">${t("header.patientSignIn")}</button>
    <button class="button button--primary" type="button" data-open-auth="patient-register">${t("header.register")}</button>
  `;
  attachOpenAuthTriggers();
}

function renderAuthBadge(authState) {
  const roleLabel = authState.isAuthenticated
    ? formatRoleLabel(authState.role).toUpperCase()
    : t("common.public").toUpperCase();
  const identityLabel = authState.isAuthenticated
    ? authState.displayName
    : t("common.visitor");
  elements.authBadge.textContent = `${roleLabel}: ${identityLabel}`;

  if (!authState.isAuthenticated) {
    elements.authGuidance.textContent = t("auth.publicGuidance");
    return;
  }

  if (authState.role === "patient") {
    elements.authGuidance.textContent = t("auth.patientGuidance");
    return;
  }

  if (authState.role === "doctor") {
    elements.authGuidance.textContent = t("auth.doctorGuidance");
    return;
  }

  elements.authGuidance.textContent = t("auth.adminGuidance");
}

function setPortalView(viewId) {
  const views = getPortalViewsForRole(state.authState.role);
  const validView = views.find((view) => view.id === viewId) || views[0];
  state.activePortalView = validView?.id || "";
  elements.portalViews.forEach((viewElement) => {
    viewElement.hidden = viewElement.dataset.portalView !== state.activePortalView;
  });

  elements.portalHeading.textContent = validView?.heading || t("portal.defaultHeading");
  Array.from(elements.portalNav.querySelectorAll("button")).forEach((button) => {
    const isActive = button.dataset.portalView === state.activePortalView;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

function renderPortalChrome(authState) {
  const views = getPortalViewsForRole(authState.role);
  elements.portalIdentity.textContent = authState.displayName;
  elements.portalSubtitle.textContent = authState.role === "patient"
    ? t("portal.patientSubtitle")
    : authState.role === "doctor"
      ? t("portal.doctorSubtitle")
      : t("portal.adminSubtitle");
  elements.portalNav.innerHTML = views
    .map((view) => `
      <button type="button" data-portal-view="${view.id}">${view.label}</button>
    `)
    .join("");
  renderPortalSummary(
    [],
    authState.role === "patient"
      ? t("portal.guidance.patient")
      : authState.role === "doctor"
        ? t("portal.guidance.doctor")
        : t("portal.guidance.admin"),
  );
  setPortalView(state.activePortalView || views[0]?.id || "");
}

function renderAppShell(authState) {
  state.authState = authState;
  renderHeaderActions(authState);
  renderAuthBadge(authState);
  const isAuthLoading = authState.status === "loading";
  elements.siteHeader.classList.toggle("site-header--portal", authState.isAuthenticated);
  elements.siteNav.classList.toggle("site-nav--portal", authState.isAuthenticated);
  elements.siteMenuToggle.hidden = authState.isAuthenticated || isAuthLoading;
  elements.siteNav.hidden = isAuthLoading;
  elements.publicZone.hidden = isAuthLoading || authState.isAuthenticated;
  elements.portalZone.hidden = isAuthLoading || !authState.isAuthenticated;
  closeMobileMenu();
  if (isAuthLoading) {
    renderPortalSummary([], "");
    setFeedback(elements.portalFeedback, "", true);
    return;
  }

  if (authState.isAuthenticated) {
    renderPortalChrome(authState);
    return;
  }

  renderPortalSummary([], "");
  setFeedback(elements.portalFeedback, "", true);
}

function createAppointmentCardMarkup(appointment, role) {
  const canReschedule = !["canceled", "rejected"].includes(appointment.status);
  const hasPendingProposal = appointment.status === "pending_patient_confirmation"
    && Boolean(appointment.proposedDate)
    && Boolean(appointment.proposedTime);
  const canApprove = appointment.status === "requested";
  const canReject = ["requested", "pending_patient_confirmation"].includes(appointment.status);
  const showReviewControls = canReject && (role === "doctor" || role === "super_admin");
  const showDoctorRescheduleControls = canReschedule
    && ["doctor", "super_admin"].includes(role)
    && ["requested", "pending_patient_confirmation"].includes(appointment.status);
  const showPatientRescheduleControls = canReschedule && role === "patient" && !hasPendingProposal;
  const showRescheduleControls = showDoctorRescheduleControls || showPatientRescheduleControls;
  const patientNeedsToRespond = role === "patient" && hasPendingProposal;
  const actionButtons = [];
  const statusTone = getStatusTone(appointment.status);
  const statusLabel = formatStatusLabel(appointment.status);
  const rescheduleMin = getTodayInputValue();
  const rescheduleDateValue = showDoctorRescheduleControls && hasPendingProposal
    ? appointment.proposedDate
    : appointment.date;
  const rescheduleTimeValue = showDoctorRescheduleControls && hasPendingProposal
    ? appointment.proposedTime
    : appointment.time;

  if (patientNeedsToRespond) {
    actionButtons.push(`
      <button type="button" class="button button--ghost" data-appointment-action="cancel">${t("portal.appointment.cancel")}</button>
      <button type="button" class="button button--ghost" data-appointment-action="decline-proposal">${t("portal.appointment.declineProposedTime")}</button>
      <button type="button" class="button button--primary" data-appointment-action="accept-proposal">${t("portal.appointment.acceptProposedTime")}</button>
    `);
  } else if (role === "patient" && showPatientRescheduleControls) {
    actionButtons.push(`
      <button type="button" class="button button--ghost" data-appointment-action="cancel">${t("portal.appointment.cancel")}</button>
      <button type="button" class="button button--primary" data-appointment-action="reschedule">${t("portal.appointment.reschedule")}</button>
    `);
  }

  if ((role === "doctor" || role === "super_admin") && showDoctorRescheduleControls) {
    actionButtons.push(`
      ${canApprove
        ? `<button type="button" class="button button--soft" data-appointment-action="approve">${t("portal.appointment.approve")}</button>`
        : ""}
      ${canReject
        ? `<button type="button" class="button button--ghost" data-appointment-action="reject">${t("portal.appointment.reject")}</button>`
        : ""}
      <button type="button" class="button button--primary" data-appointment-action="reschedule">${t("portal.appointment.proposeReschedule")}</button>
    `);
  }

  return `
    <article class="history-card" data-appointment-id="${appointment.id}">
      <div class="history-card__header">
        <div class="history-card__meta">
          <h3>${role === "patient" ? appointment.serviceName || appointment.serviceId : appointment.patientName}</h3>
          <p class="history-card__when">${formatDateTimeLabel(appointment.date, appointment.time)}</p>
        </div>
        <p class="status-pill status-pill--${statusTone}">${statusLabel}</p>
      </div>
      <dl class="detail-list">
        <div>
          <dt>${t("portal.appointment.doctor")}</dt>
          <dd>${appointment.doctorName || appointment.doctorId}</dd>
        </div>
        <div>
          <dt>${t("portal.appointment.service")}</dt>
          <dd>${appointment.serviceName || appointment.serviceId}</dd>
        </div>
        ${appointment.patientContact ? `
          <div>
            <dt>${t("portal.appointment.contact")}</dt>
            <dd>${appointment.patientContact}</dd>
          </div>
        ` : ""}
        ${appointment.status === "rejected" && appointment.rejectionReason ? `
          <div>
            <dt>${t("portal.appointment.reason")}</dt>
            <dd>${appointment.rejectionReason}</dd>
          </div>
        ` : ""}
        ${hasPendingProposal ? `
          <div>
            <dt>${t("portal.appointment.currentRequest")}</dt>
            <dd>${formatDateTimeLabel(appointment.date, appointment.time)}</dd>
          </div>
          <div>
            <dt>${t("portal.appointment.suggestedTime")}</dt>
            <dd>${formatDateTimeLabel(appointment.proposedDate, appointment.proposedTime)}</dd>
          </div>
          <div>
            <dt>${t("portal.appointment.responseStatus")}</dt>
            <dd>${role === "patient" ? t("portal.appointment.responseNeeded") : t("portal.appointment.waitingForPatient")}</dd>
          </div>
        ` : ""}
      </dl>
      <div class="history-card__actions">
        ${showRescheduleControls ? `
          <label>
            ${t("portal.appointment.newDate")}
            <input type="date" min="${rescheduleMin}" value="${rescheduleDateValue}" data-reschedule-date />
            <span class="field-error" data-appointment-field-error="date" aria-live="polite"></span>
          </label>
          <label>
            ${t("portal.appointment.newTime")}
            <input type="time" value="${rescheduleTimeValue}" data-reschedule-time />
            <span class="field-error" data-appointment-field-error="time" aria-live="polite"></span>
          </label>
        ` : ""}
        ${showReviewControls ? `
          <label class="history-card__reason">
            ${t("portal.appointment.rejectionReason")}
            <input
              type="text"
              maxlength="140"
              value="${appointment.rejectionReason || ""}"
              placeholder="${t("portal.appointment.rejectionPlaceholder")}"
              data-rejection-reason
            />
          </label>
        ` : ""}
        ${actionButtons.length ? `
          <div class="history-card__button-row">
            ${actionButtons.join("")}
          </div>
        ` : ""}
      </div>
      <p class="inline-feedback inline-feedback--quiet" data-appointment-action-feedback aria-live="polite"></p>
    </article>
  `;
}

function enrichAppointments(appointments) {
  const doctorsById = new Map(state.doctors.map((doctor) => [doctor.doctorId, translateField(doctor, "fullName")]));
  const servicesById = new Map(state.serviceCatalog.map((service) => [service.id, translateField(service, "name")]));

  return appointments.map((appointment) => ({
    ...appointment,
    doctorName: doctorsById.get(appointment.doctorId) || appointment.doctorId,
    serviceName: servicesById.get(appointment.serviceId) || appointment.serviceId,
  }));
}

function renderAppointmentList(rootElement, appointments, role) {
  if (!appointments.length) {
    rootElement.innerHTML = `<p class="history-empty">${t("portal.historyEmpty")}</p>`;
    return;
  }

  rootElement.innerHTML = enrichAppointments(appointments)
    .map((appointment) => createAppointmentCardMarkup(appointment, role))
    .join("");
}

function renderPatientTimeline(appointments) {
  if (!appointments.length) {
    elements.patientStatusTimeline.innerHTML = `<p class="history-empty">${t("portal.patientTimelineEmpty")}</p>`;
    return;
  }

  elements.patientStatusTimeline.innerHTML = `
    <div class="stacked-panel">
      ${appointments.map((appointment) => `
        <div class="summary-card">
          <p class="status-pill status-pill--${getStatusTone(appointment.status)}">${formatStatusLabel(appointment.status)}</p>
          <p class="summary-card__value">${formatDateLabel(getAppointmentDisplayDate(appointment))}</p>
          <p class="summary-card__label">${getAppointmentDisplayTime(appointment)}</p>
        </div>
      `).join("")}
    </div>
  `;
}

function renderPatientNextAppointment(appointment) {
  if (!appointment) {
    elements.patientNextAppointment.innerHTML = `<p class="history-empty">${t("portal.patientNextEmpty")}</p>`;
    return;
  }

  const enriched = enrichAppointments([appointment])[0];
  const nextDate = getAppointmentDisplayDate(enriched);
  const nextTime = getAppointmentDisplayTime(enriched);
  elements.patientNextAppointment.innerHTML = `
    <h3>${enriched.serviceName}</h3>
    <p class="history-card__when">${formatDateTimeLabel(nextDate, nextTime)}</p>
    <dl class="detail-list">
      <div>
        <dt>${t("portal.appointment.doctor")}</dt>
        <dd>${enriched.doctorName}</dd>
      </div>
      <div>
        <dt>${t("portal.status")}</dt>
        <dd>${formatStatusLabel(enriched.status)}</dd>
      </div>
    </dl>
  `;
}

function renderBookingPolicy() {
  const config = state.clinicConfig || {};
  elements.bookingPolicy.innerHTML = `
    <dl class="detail-list">
      <div>
        <dt>${t("portal.bookingPolicy.leadTime")}</dt>
        <dd>${Number(config.bookingLeadHours || 0)} ${t("common.hours")}</dd>
      </div>
      <div>
        <dt>${t("portal.bookingPolicy.changeWindow")}</dt>
        <dd>${Number(config.cancellationWindowHours || 0)} ${t("common.hours")}</dd>
      </div>
      <div>
        <dt>${t("portal.bookingPolicy.guestBooking")}</dt>
        <dd>${config.guestBookingEnabled ? t("common.enabled") : t("common.disabled")}</dd>
      </div>
      <div>
        <dt>${t("portal.bookingPolicy.responseTarget")}</dt>
        <dd>${formatConfigValue(translateField(config, "averageResponseTime"))}</dd>
      </div>
    </dl>
  `;
}

function renderDoctorCapacity(capacity) {
  if (!capacity) {
    elements.doctorCapacity.innerHTML = "";
    return;
  }

  elements.doctorCapacity.innerHTML = `
    <article class="metric-card">
      <p class="metric-card__value">${capacity.used}/${capacity.total}</p>
      <p class="metric-card__label">${t("portal.doctorTodayLoad")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${capacity.pending}</p>
      <p class="metric-card__label">${t("portal.doctorPendingApprovals")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${Math.max(capacity.total - capacity.used, 0)}</p>
      <p class="metric-card__label">${t("portal.doctorOpenSlots")}</p>
    </article>
  `;
}

function shouldUseCompactWeekdayEditor() {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 960px)").matches;
}

function formatWeekdayHoursLabel(enabled, startTime, endTime) {
  if (!enabled) {
    return t("portal.weekdayClosed");
  }

  return `${startTime || "09:00"} - ${endTime || "17:00"}`;
}

function formatWeekdayBreakLabel(breakStart, breakEnd) {
  return breakStart && breakEnd
    ? t("portal.weekdayBreak", { start: breakStart, end: breakEnd })
    : t("portal.weekdayNoBreak");
}

function updateWeekdaySummary(rowElement) {
  if (!(rowElement instanceof HTMLElement)) {
    return;
  }

  const day = rowElement.dataset.day || "";
  const enabledInput = rowElement.querySelector(`[name="enabled-${day}"]`);
  const startInput = rowElement.querySelector(`[name="start-${day}"]`);
  const endInput = rowElement.querySelector(`[name="end-${day}"]`);
  const breakStartInput = rowElement.querySelector(`[name="break-start-${day}"]`);
  const breakEndInput = rowElement.querySelector(`[name="break-end-${day}"]`);
  const statusElement = rowElement.querySelector("[data-weekday-status]");
  const hoursElement = rowElement.querySelector("[data-weekday-hours]");
  const breakElement = rowElement.querySelector("[data-weekday-break]");
  const enabled = enabledInput instanceof HTMLInputElement ? enabledInput.checked : true;
  const startTime = startInput instanceof HTMLInputElement ? String(startInput.value || "").trim() : "";
  const endTime = endInput instanceof HTMLInputElement ? String(endInput.value || "").trim() : "";
  const breakStart = breakStartInput instanceof HTMLInputElement ? String(breakStartInput.value || "").trim() : "";
  const breakEnd = breakEndInput instanceof HTMLInputElement ? String(breakEndInput.value || "").trim() : "";

  rowElement.classList.toggle("weekday-row--disabled", !enabled);

  if (statusElement instanceof HTMLElement) {
    statusElement.textContent = enabled ? t("common.open") : t("common.closed");
    statusElement.className = `status-pill status-pill--${enabled ? "success" : "info"}`;
  }

  if (hoursElement instanceof HTMLElement) {
    hoursElement.textContent = formatWeekdayHoursLabel(enabled, startTime, endTime);
  }

  if (breakElement instanceof HTMLElement) {
    breakElement.textContent = formatWeekdayBreakLabel(breakStart, breakEnd);
  }
}

function renderWeeklyTemplate(entries) {
  const weeklyEntries = WEEKDAY_LABELS.map((dayOfWeek) =>
    entries.find((entry) => entry.entryType === "weekly" && entry.dayOfWeek === dayOfWeek) || null);
  const useCompactEditor = shouldUseCompactWeekdayEditor();
  let openedCompactRow = false;

  elements.doctorWeeklyTemplate.innerHTML = weeklyEntries.map((entry, index) => {
    const day = WEEKDAY_LABELS[index];
    const enabled = entry?.enabled !== false;
    const startTime = entry?.startTime || "09:00";
    const endTime = entry?.endTime || "17:00";
    const [breakStart = "", breakEnd = ""] = String(entry?.breaks?.[0] || "").split("-");
    const shouldOpen = !useCompactEditor || (!openedCompactRow && (enabled || index === 0));

    if (shouldOpen) {
      openedCompactRow = true;
    }

    return `
      <details class="weekday-row ${enabled ? "" : "weekday-row--disabled"}" data-day="${day}" ${shouldOpen ? "open" : ""}>
        <summary class="weekday-row__summary">
          <div class="weekday-row__summary-main">
            <span class="weekday-row__day">${getWeekdayLabel(day)}</span>
            <span class="status-pill status-pill--${enabled ? "success" : "info"}" data-weekday-status>
              ${enabled ? t("common.open") : t("common.closed")}
            </span>
          </div>
          <div class="weekday-row__summary-meta">
            <span data-weekday-hours>${formatWeekdayHoursLabel(enabled, startTime, endTime)}</span>
            <span data-weekday-break>${formatWeekdayBreakLabel(breakStart, breakEnd)}</span>
          </div>
        </summary>
        <div class="weekday-row__panel">
          <label class="consent-field weekday-row__toggle">
            <input type="checkbox" name="enabled-${day}" ${enabled ? "checked" : ""} />
            <span>${t("portal.weekdayAccept", { day: getWeekdayLabel(day) })}</span>
          </label>
          <div class="weekday-row__time">
            <label>
              ${t("portal.weekdayStart")}
              <input type="time" name="start-${day}" value="${startTime}" />
            </label>
            <label>
              ${t("portal.weekdayEnd")}
              <input type="time" name="end-${day}" value="${endTime}" />
            </label>
          </div>
          <div class="weekday-row__time">
            <label>
              ${t("portal.weekdayBreakStart")}
              <input type="time" name="break-start-${day}" value="${breakStart}" />
            </label>
            <label>
              ${t("portal.weekdayBreakEnd")}
              <input type="time" name="break-end-${day}" value="${breakEnd}" />
            </label>
          </div>
        </div>
      </details>
    `;
  }).join("");
}

function handleDoctorHoursEditorChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) {
    return;
  }

  const fieldName = target.getAttribute("name") || "";
  if (!/^(enabled|start|end|break-start|break-end)-/.test(fieldName)) {
    return;
  }

  updateWeekdaySummary(target.closest(".weekday-row"));
}

function renderExceptionList(entries) {
  const exceptions = entries
    .filter((entry) => entry.entryType === "exception")
    .sort((first, second) => String(first.date).localeCompare(String(second.date)));

  if (!exceptions.length) {
    elements.doctorExceptionList.innerHTML = `<p class="history-empty">${t("portal.exceptionDaysEmpty")}</p>`;
    return;
  }

  elements.doctorExceptionList.innerHTML = exceptions.map((entry) => `
    <article class="card">
      <p class="status-pill status-pill--${entry.availability === "closed" ? "error" : "info"}">${entry.availability === "closed" ? t("portal.availabilityClosed") : t("portal.availabilityCustom")}</p>
      <h3>${formatDateLabel(entry.date)}</h3>
      <p>${entry.startTime && entry.endTime ? `${entry.startTime} - ${entry.endTime}` : t("common.closed")}</p>
      <button class="button button--ghost" type="button" data-remove-exception="${entry.id}">${t("portal.removeException")}</button>
    </article>
  `).join("");
}

function renderAdminSummary(summary) {
  if (!summary) {
    elements.adminSummaryCards.innerHTML = "";
    return;
  }

  elements.adminSummaryCards.innerHTML = `
    <article class="metric-card">
      <p class="metric-card__value">${summary.totalAppointments}</p>
      <p class="metric-card__label">${t("portal.adminSummary.appointments")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${summary.activeDoctors}</p>
      <p class="metric-card__label">${t("portal.adminSummary.activeDoctors")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${summary.pendingAppointments}</p>
      <p class="metric-card__label">${t("portal.adminSummary.pendingRequests")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${summary.services}</p>
      <p class="metric-card__label">${t("portal.adminSummary.publishedServices")}</p>
    </article>
  `;
}

function renderStaffDirectory(staffRecords) {
  state.staffDirectory = staffRecords;
  if (!staffRecords.length) {
    elements.adminStaffList.innerHTML = `<p class="history-empty">${t("portal.staffEmpty")}</p>`;
    return;
  }

  elements.adminStaffList.innerHTML = staffRecords.map((user) => `
    <article class="card staff-card">
      <div class="staff-card__header">
        <div class="staff-card__identity">
          <p class="card__tag">${formatStatusLabel(user.role)}</p>
          <h3>${user.fullName}</h3>
          <p class="card__meta">${user.email}</p>
        </div>
        <p class="status-pill status-pill--${getStatusTone(user.status)}">${formatStatusLabel(user.status)}</p>
      </div>
      <div class="history-card__actions">
        <button class="button button--soft" type="button" data-target-uid="${user.uid}" data-staff-status="active">${t("portal.staffActivate")}</button>
        <button class="button button--ghost" type="button" data-target-uid="${user.uid}" data-staff-status="disabled">${t("portal.staffDisable")}</button>
        <button class="button button--ghost" type="button" data-target-uid="${user.uid}" data-staff-status="revoked">${t("portal.staffRevoke")}</button>
      </div>
    </article>
  `).join("");
}

function populateDoctorProfileSelector(doctors) {
  const select = elements.adminDoctorProfileForm.querySelector('select[name="doctorId"]');
  select.innerHTML = doctors.map((doctor) => `
    <option value="${doctor.doctorId}">${translateField(doctor, "fullName")}</option>
  `).join("");
}

function syncDoctorProfileForm(selectedDoctorId) {
  const selectedDoctor = state.doctors.find((doctor) => doctor.doctorId === selectedDoctorId) || state.doctors[0];
  if (!selectedDoctor) {
    return;
  }

  const form = elements.adminDoctorProfileForm;
  form.elements.namedItem("doctorId").value = selectedDoctor.doctorId;
  form.elements.namedItem("fullName").value = translateField(selectedDoctor, "fullName");
  form.elements.namedItem("specialties").value = translateList(selectedDoctor, "specialties").join(", ");
  form.elements.namedItem("bio").value = translateField(selectedDoctor, "bio");
  form.elements.namedItem("dailyCapacity").value = String(selectedDoctor.dailyCapacity || 12);
  form.elements.namedItem("active").checked = selectedDoctor.active !== false;
}

function populateClinicConfigForm() {
  const form = elements.adminClinicConfigForm;
  const config = state.clinicConfig || {};
  form.elements.namedItem("clinicName").value = translateField(config, "clinicName");
  form.elements.namedItem("urgentLine").value = config.urgentLine || "";
  form.elements.namedItem("receptionHoursLabel").value = translateField(config, "receptionHoursLabel");
  form.elements.namedItem("bookingLeadHours").value = String(config.bookingLeadHours ?? 24);
  form.elements.namedItem("cancellationWindowHours").value = String(config.cancellationWindowHours ?? 12);
  form.elements.namedItem("averageResponseTime").value = translateField(config, "averageResponseTime");
  form.elements.namedItem("guestBookingEnabled").checked = config.guestBookingEnabled === true;
}

function renderServicesAdminList(services) {
  if (!services.length) {
    elements.adminServicesList.innerHTML = `<p class="history-empty">${t("portal.currentServicesEmpty")}</p>`;
    return;
  }

  elements.adminServicesList.innerHTML = services.map((service) => `
    <article class="card">
      <p class="card__tag">${translateField(service, "category")}</p>
      <h3>${translateField(service, "name")}</h3>
      <p>${translateField(service, "description")}</p>
      <p class="card__meta">${service.durationMinutes} ${t("common.min")}</p>
    </article>
  `).join("");
}

function renderAuditLogs(logs) {
  if (!logs.length) {
    elements.adminAuditList.innerHTML = `<p class="history-empty">${t("portal.auditEmpty")}</p>`;
    return;
  }

  elements.adminAuditList.innerHTML = logs.map((entry) => `
    <article class="card">
      <p class="card__tag">${formatStatusLabel(entry.action)}</p>
      <h3>${formatStatusLabel(entry.actorRole)} -> ${entry.targetUid || t("common.notApplicable")}</h3>
      <p>${entry.details || t("common.noDetails")}</p>
      <p class="card__meta">${formatDateTimeLabel(String(entry.timestamp || "").slice(0, 10), String(entry.timestamp || "").slice(11, 16))}</p>
    </article>
  `).join("");
}

function gatherDoctorAvailabilityFromForm(form, existingEntries, doctorId) {
  const weeklyEntries = WEEKDAY_LABELS.map((day) => {
    const enabled = form.elements.namedItem(`enabled-${day}`).checked;
    const startTime = String(form.elements.namedItem(`start-${day}`).value || "").trim();
    const endTime = String(form.elements.namedItem(`end-${day}`).value || "").trim();
    const breakStart = String(form.elements.namedItem(`break-start-${day}`).value || "").trim();
    const breakEnd = String(form.elements.namedItem(`break-end-${day}`).value || "").trim();
    const breakWindow = breakStart && breakEnd ? [`${breakStart}-${breakEnd}`] : [];

    return {
      id: `${doctorId}--weekly--${day}`,
      doctorId,
      entryType: "weekly",
      dayOfWeek: day,
      startTime,
      endTime,
      breaks: breakWindow,
      enabled,
      availability: "open",
    };
  });

  const exceptionEntries = existingEntries.filter((entry) => entry.entryType === "exception");
  return [...weeklyEntries, ...exceptionEntries];
}

function applyDateConstraints() {
  const bookingDateInput = elements.bookingForm.elements.namedItem("date");
  const exceptionDateInput = elements.doctorExceptionForm.elements.namedItem("date");

  if (bookingDateInput instanceof HTMLInputElement) {
    const leadHours = Number(state.clinicConfig?.bookingLeadHours || 0);
    const minimumBookingDate = new Date(Date.now() + leadHours * 60 * 60 * 1000).toISOString().slice(0, 10);
    bookingDateInput.min = minimumBookingDate;
  }

  if (exceptionDateInput instanceof HTMLInputElement) {
    exceptionDateInput.min = getTodayInputValue();
  }
}

async function loadPublicData() {
  const [doctors, services, workingHours, clinicConfig] = await Promise.all([
    fetchDoctors(),
    fetchServices("all"),
    fetchWorkingHours(),
    loadClinicConfiguration(),
  ]);
  state.doctors = doctors;
  state.services = services;
  state.serviceCatalog = services;
  state.workingHours = workingHours;
  state.clinicConfig = clinicConfig;

  renderClinicSnapshot();
  renderTrustMetrics();
  renderDoctorCards(elements.doctorsList, doctors);
  renderPublicHours(doctors, workingHours);
  applyDateConstraints();
  resetSearchPresentationIfIdle();
  await renderServices(state.activeServiceCategory);
}

async function refreshPortalData() {
  if (!state.authState.isAuthenticated) {
    return;
  }

  state.clinicConfig = await loadClinicConfiguration();

  if (state.authState.role === "patient") {
    const [dashboard, bookingOptions] = await Promise.all([
      getPatientDashboard(),
      getBookingFormOptions(),
    ]);
    state.doctors = await fetchDoctors();
    state.services = bookingOptions.services;
    state.serviceCatalog = bookingOptions.services;
    state.workingHours = bookingOptions.workingHours;
    renderPatientNextAppointment(dashboard.nextAppointment);
    renderPatientTimeline(dashboard.timeline);
    renderAppointmentList(elements.patientAppointmentsList, dashboard.appointments, "patient");
    renderBookingSelects(elements.bookingForm, bookingOptions.doctors, bookingOptions.services);
    renderBookingPolicy();
    elements.bookingForm.elements.namedItem("patientName").value = state.authState.fullName || "";
    elements.bookingForm.elements.namedItem("patientContact").value = state.authState.patientContact || state.authState.email || "";
    elements.patientProfileForm.elements.namedItem("fullName").value = state.authState.fullName || "";
    elements.patientProfileForm.elements.namedItem("phone").value = state.authState.phone || "";
    elements.patientProfileForm.elements.namedItem("consentToReminders").checked = false;
    renderBookingTimeSuggestions();
    renderPortalSummary(
      [
        {
          value: dashboard.nextAppointment ? formatDateLabel(getAppointmentDisplayDate(dashboard.nextAppointment)) : t("common.none"),
          label: t("portal.patientNextVisit"),
        },
        {
          value: String(dashboard.upcoming.length),
          label: t("portal.patientUpcoming"),
        },
      {
          value: String(
            dashboard.appointments.filter((appointment) =>
              ["requested", "pending_patient_confirmation"].includes(appointment.status)).length,
          ),
          label: t("portal.patientAwaiting"),
        },
      ],
      dashboard.nextAppointment
        ? t("portal.patientNextSummary", {
          dateTime: formatDateTimeLabel(
            getAppointmentDisplayDate(dashboard.nextAppointment),
            getAppointmentDisplayTime(dashboard.nextAppointment),
          ),
        })
        : t("portal.patientNoUpcomingSummary"),
    );
    applyDateConstraints();
    return;
  }

  if (state.authState.role === "doctor") {
    const [dashboard, appointments, availability, services] = await Promise.all([
      getDoctorDashboard(),
      loadAppointmentsForCurrentRole(),
      fetchWorkingHours({ doctorId: state.authState.doctorId }),
      fetchServices("all"),
    ]);
    state.doctorAvailabilityEntries = availability;
    state.serviceCatalog = services;
    renderDoctorCapacity(dashboard.capacity);
    renderAppointmentList(elements.doctorTodaySchedule, dashboard.todaySchedule, "doctor");
    renderAppointmentList(elements.doctorQueueList, appointments.appointments || [], "doctor");
    renderWeeklyTemplate(availability);
    renderExceptionList(availability);
    renderBookingPolicy();
    renderPortalSummary(
      [
        {
          value: `${dashboard.capacity.used}/${dashboard.capacity.total}`,
          label: t("portal.doctorTodayLoad"),
        },
        {
          value: String(dashboard.capacity.pending),
          label: t("portal.doctorPendingApprovals"),
        },
        {
          value: String(Math.max(dashboard.capacity.total - dashboard.capacity.used, 0)),
          label: t("portal.doctorOpenSlots"),
        },
      ],
      dashboard.todaySchedule.length
        ? t("portal.doctorSummary", {
          countLabel: formatCountLabel(dashboard.todaySchedule.length, "scheduledVisit"),
        })
        : t("portal.doctorNoVisitsSummary"),
    );
    applyDateConstraints();
    return;
  }

  if (state.authState.role === "super_admin") {
    const [dashboard, staffRecords, doctors, services, auditLogs] = await Promise.all([
      getSuperAdminDashboard(),
      listStaffDirectory(),
      fetchDoctors({ includeInactive: true }),
      fetchAllServices(),
      loadRoleAuditLogs(),
    ]);
    state.doctors = doctors;
    state.services = services;
    state.serviceCatalog = services;
    state.auditLogs = auditLogs;
    renderAdminSummary(dashboard.summary);
    renderStaffDirectory(staffRecords);
    populateDoctorProfileSelector(doctors);
    syncDoctorProfileForm(doctors[0]?.doctorId || "");
    renderServicesAdminList(services);
    populateClinicConfigForm();
    renderAuditLogs(auditLogs);
    renderPortalSummary(
      [
        {
          value: String(staffRecords.length),
          label: t("portal.adminSummaryCards.managedStaff"),
        },
        {
          value: String(dashboard.summary.activeDoctors),
          label: t("portal.adminSummary.activeDoctors"),
        },
        {
          value: String(dashboard.summary.pendingAppointments),
          label: t("portal.adminSummary.pendingRequests"),
        },
      ],
      dashboard.summary.pendingAppointments
        ? t("portal.adminPendingSummary", {
          countLabel: formatCountLabel(dashboard.summary.pendingAppointments, "appointmentRequest"),
        })
        : t("portal.adminHealthySummary"),
    );
    applyDateConstraints();
  }
}

async function executeSearch(query) {
  const normalizedQuery = String(query || "").trim();
  const result = await searchByQuery(normalizedQuery);
  state.lastSearchQuery = normalizedQuery;
  state.lastSearchResult = result;
  elements.searchError.textContent = result.error;
  renderSearchSummary(normalizedQuery, result.results.length, Boolean(result.error));
  renderSearchResults(elements.searchResults, result.results);
  return result;
}

async function handleSearchSubmit(event) {
  event.preventDefault();
  const formData = new FormData(elements.searchForm);
  const query = String(formData.get("query") || "").trim();
  await withBusyButton(elements.searchForm, t("common.loadingSearch"), async () => {
    const result = await executeSearch(query);
    if (result.error) {
      notifyAction(result.error, false);
      return;
    }

    notifyAction(
      result.results.length
        ? t("search.loadedToast", { countLabel: formatCountLabel(result.results.length, "result") })
        : t("search.noMatchesToast"),
      true,
      "info",
    );
  });
}

async function handleAuthSubmit(event, type) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, type === "register" ? t("common.creating") : t("common.signingIn"), async () => {
    try {
      const input = toFormObject(form);
      const result = type === "register"
        ? await registerPatient(input)
        : await signInWithCredentials(input);

      setFeedback(elements.authFeedback, result.message, result.isSuccess);
      notifyResult(result);
      if (result.isSuccess) {
        form.reset();
      }
    } catch (error) {
      console.error("Authentication action failed", error);
      const message = t("feedback.authActionFailed");
      setFeedback(elements.authFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

async function handleBookingSubmit(event) {
  event.preventDefault();
  clearFormErrors(elements.bookingForm);
  await withBusyButton(elements.bookingForm, t("common.submitting"), async () => {
    try {
      const result = await submitAppointment(toFormObject(elements.bookingForm));
      renderFormErrors(elements.bookingForm, result.errors);
      setFeedback(elements.bookingFeedback, result.message, result.isSuccess);
      notifyResult(result);
      if (result.isSuccess) {
        await refreshPortalData();
      }
    } catch (error) {
      console.error("Booking submit failed", error);
      const message = t("feedback.bookingSubmitFailed");
      setFeedback(elements.bookingFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

async function handlePatientProfileSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const result = await updateCurrentUserProfile({
        fullName: form.elements.namedItem("fullName").value,
        phone: form.elements.namedItem("phone").value,
        consentToReminders: form.elements.namedItem("consentToReminders").checked,
      });

      setFeedback(elements.patientProfileFeedback, result.message, result.isSuccess);
      notifyResult(result);
    } catch (error) {
      console.error("Profile save failed", error);
      const message = t("feedback.profileSaveFailed");
      setFeedback(elements.patientProfileFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

async function handleAppointmentAction(event) {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement) || !target.dataset.appointmentAction) {
    return;
  }

  const card = target.closest("[data-appointment-id]");
  if (!(card instanceof HTMLElement)) {
    return;
  }

  const appointmentId = card.dataset.appointmentId || "";
  const action = target.dataset.appointmentAction;
  let result = null;
  clearAppointmentActionErrors(event.currentTarget);
  const originalLabel = target.textContent || "";
  target.disabled = true;
  target.classList.add("is-busy");
  target.textContent = t("common.working");

  try {
    if (action === "cancel") {
      result = await cancelAppointmentRequest(appointmentId);
    }

    if (action === "approve") {
      result = await approveAppointmentRequest(appointmentId);
    }

    if (action === "reject") {
      const rejectionReasonInput = card.querySelector("[data-rejection-reason]");
      result = await rejectAppointmentRequest(
        appointmentId,
        rejectionReasonInput instanceof HTMLInputElement ? rejectionReasonInput.value : "",
      );
    }

    if (action === "accept-proposal") {
      result = await acceptAppointmentProposalRequest(appointmentId);
    }

    if (action === "decline-proposal") {
      result = await declineAppointmentProposalRequest(appointmentId);
    }

    if (action === "reschedule") {
      const dateInput = card.querySelector("[data-reschedule-date]");
      const timeInput = card.querySelector("[data-reschedule-time]");
      result = await rescheduleAppointmentRequest(
        appointmentId,
        dateInput instanceof HTMLInputElement ? dateInput.value : "",
        timeInput instanceof HTMLInputElement ? timeInput.value : "",
      );
    }

    if (!result) {
      return;
    }

    if (!result.isSuccess) {
      renderAppointmentActionErrors(card, result.errors || {}, result.message);
    }

    setFeedback(elements.portalFeedback, result.message, result.isSuccess);
    notifyResult(result);
    if (result.isSuccess) {
      try {
        await refreshPortalData();
      } catch (error) {
        console.error("Portal refresh after appointment action failed", error);
        const message = t("feedback.appointmentRefreshFailed", { message: result.message });
        setFeedback(elements.portalFeedback, message, true);
        notifyAction(message, true);
      }
    }
  } catch (error) {
    console.error("Appointment action failed", error);
    const message = t("feedback.appointmentActionFailed");
    setFeedback(elements.portalFeedback, message, false);
    notifyAction(message, false);
  } finally {
    target.disabled = false;
    target.classList.remove("is-busy");
    target.textContent = originalLabel;
  }
}

async function handleDoctorHoursSubmit(event) {
  event.preventDefault();
  await withBusyButton(elements.doctorHoursForm, t("common.saving"), async () => {
    try {
      const nextEntries = gatherDoctorAvailabilityFromForm(
        elements.doctorHoursForm,
        state.doctorAvailabilityEntries,
        state.authState.doctorId,
      );
      await replaceDoctorAvailability(state.authState.doctorId, nextEntries);
      state.doctorAvailabilityEntries = nextEntries;
      renderExceptionList(nextEntries);
      setFeedback(elements.doctorHoursFeedback, t("feedback.doctorHoursSaved"), true);
      notifyAction(t("feedback.doctorHoursSaved"));
    } catch (error) {
      console.error("Doctor hours save failed", error);
      const message = t("feedback.doctorHoursSaveFailed");
      setFeedback(elements.doctorHoursFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

async function handleDoctorExceptionSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const input = toFormObject(form);
      const breakWindow = input.breakStart && input.breakEnd ? [`${input.breakStart}-${input.breakEnd}`] : [];
      const nextEntries = [
        ...state.doctorAvailabilityEntries.filter((entry) => entry.id !== `${state.authState.doctorId}--exception--${input.date}`),
        {
          id: `${state.authState.doctorId}--exception--${input.date}`,
          doctorId: state.authState.doctorId,
          entryType: "exception",
          date: String(input.date || "").trim(),
          startTime: String(input.startTime || "00:00").trim(),
          endTime: String(input.endTime || "00:00").trim(),
          breaks: breakWindow,
          enabled: true,
          availability: String(input.availability || "closed").trim(),
        },
      ];

      await replaceDoctorAvailability(state.authState.doctorId, nextEntries);
      state.doctorAvailabilityEntries = nextEntries;
      renderExceptionList(nextEntries);
      form.reset();
      applyDateConstraints();
      setFeedback(elements.doctorExceptionFeedback, t("feedback.doctorExceptionSaved"), true);
      notifyAction(t("feedback.doctorExceptionSaved"));
    } catch (error) {
      console.error("Doctor exception save failed", error);
      const message = t("feedback.doctorExceptionSaveFailed");
      setFeedback(elements.doctorExceptionFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

async function handleDoctorExceptionRemove(event) {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement) || !target.dataset.removeException) {
    return;
  }

  const originalLabel = target.textContent || "";
  target.disabled = true;
  target.classList.add("is-busy");
  target.textContent = t("common.removing");

  const nextEntries = state.doctorAvailabilityEntries.filter((entry) => entry.id !== target.dataset.removeException);
  try {
    await replaceDoctorAvailability(state.authState.doctorId, nextEntries);
    state.doctorAvailabilityEntries = nextEntries;
    renderExceptionList(nextEntries);
    setFeedback(elements.doctorExceptionFeedback, t("feedback.doctorExceptionRemoved"), true);
    notifyAction(t("feedback.doctorExceptionRemoved"));
  } catch (error) {
    console.error("Doctor exception removal failed", error);
    const message = t("feedback.doctorExceptionRemoveFailed");
    setFeedback(elements.doctorExceptionFeedback, message, false);
    notifyAction(message, false);
  } finally {
    target.disabled = false;
    target.classList.remove("is-busy");
    target.textContent = originalLabel;
  }
}

async function handleCreateDoctorSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.creating"), async () => {
    try {
      const result = await createDoctorStaffAccount(toFormObject(form));
      setFeedback(elements.adminCreateDoctorFeedback, result.message, result.isSuccess);
      notifyResult(result);
      if (result.isSuccess) {
        form.reset();
        await loadPublicData();
        await refreshPortalData();
      }
    } catch (error) {
      console.error("Create doctor action failed", error);
      const message = t("feedback.createDoctorFailed");
      setFeedback(elements.adminCreateDoctorFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

async function handleStaffStatusClick(event) {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement) || !target.dataset.staffStatus || !target.dataset.targetUid) {
    return;
  }

  const user = state.staffDirectory.find((entry) => entry.uid === target.dataset.targetUid);
  const doctor = state.doctors.find((entry) => entry.uid === target.dataset.targetUid);
  const originalLabel = target.textContent || "";
  target.disabled = true;
  target.classList.add("is-busy");
  target.textContent = t("common.updating");

  try {
    const result = await updateStaffAccess(target.dataset.targetUid, {
      status: target.dataset.staffStatus,
      fullName: translateField(doctor || user || {}, "fullName"),
      specialties: translateList(doctor || {}, "specialties"),
      bio: translateField(doctor || {}, "bio"),
      dailyCapacity: doctor?.dailyCapacity,
    });
    setFeedback(elements.portalFeedback, result.message, result.isSuccess);
    notifyResult(result);
    if (result.isSuccess) {
      await loadPublicData();
      await refreshPortalData();
    }
  } catch (error) {
    console.error("Staff access update failed", error);
    const message = t("feedback.staffAccessFailed");
    setFeedback(elements.portalFeedback, message, false);
    notifyAction(message, false);
  } finally {
    target.disabled = false;
    target.classList.remove("is-busy");
    target.textContent = originalLabel;
  }
}

async function handleDoctorProfileSelection() {
  syncDoctorProfileForm(elements.adminDoctorProfileForm.elements.namedItem("doctorId").value);
}

async function handleDoctorProfileSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const selectedDoctor = state.doctors.find((doctor) => doctor.doctorId === form.elements.namedItem("doctorId").value);
      const locale = getLocale();
      const baseProfile = selectedDoctor || {};
      const nextProfile = mergeLocalizedFields({
        ...baseProfile,
        doctorId: form.elements.namedItem("doctorId").value,
        uid: selectedDoctor?.uid || "",
      }, locale, {
        fullName: form.elements.namedItem("fullName").value,
        specialties: String(form.elements.namedItem("specialties").value || "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
        bio: form.elements.namedItem("bio").value,
      }, {
        fullName: "string",
        specialties: "list",
        bio: "string",
      });
      await saveDoctorProfile({
        ...nextProfile,
        active: form.elements.namedItem("active").checked,
        dailyCapacity: Number(form.elements.namedItem("dailyCapacity").value || 12),
      });
      setFeedback(elements.adminDoctorProfileFeedback, t("feedback.providerProfileSaved"), true);
      notifyAction(t("feedback.providerProfileSaved"));
      await loadPublicData();
      await refreshPortalData();
    } catch (error) {
      console.error("Doctor profile save failed", error);
      const message = t("feedback.providerProfileSaveFailed");
      setFeedback(elements.adminDoctorProfileFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

async function handleServiceSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const input = toFormObject(form);
      const existingService = state.serviceCatalog.find((service) => service.id === input.id) || {};
      const nextService = mergeLocalizedFields({
        ...existingService,
        id: input.id,
        name: existingService.name || input.name,
        category: existingService.category || input.category,
        description: existingService.description || input.description,
      }, getLocale(), {
        name: input.name,
        category: input.category,
        description: input.description,
      }, {
        name: "string",
        category: "string",
        description: "string",
      });
      await saveService({
        ...nextService,
        durationMinutes: Number(input.durationMinutes || 0),
        active: input.active === "on",
      });
      setFeedback(elements.adminServiceFeedback, t("feedback.serviceSaved"), true);
      notifyAction(t("feedback.serviceSaved"));
      await loadPublicData();
      await refreshPortalData();
    } catch (error) {
      console.error("Service save failed", error);
      const message = t("feedback.serviceSaveFailed");
      setFeedback(elements.adminServiceFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

async function handleClinicConfigSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const input = toFormObject(form);
      const nextConfig = mergeLocalizedFields({
        ...(state.clinicConfig || {}),
        id: "default",
      }, getLocale(), {
        clinicName: input.clinicName,
        receptionHoursLabel: input.receptionHoursLabel,
        averageResponseTime: input.averageResponseTime,
      }, {
        clinicName: "string",
        receptionHoursLabel: "string",
        averageResponseTime: "string",
      });
      await saveClinicConfiguration({
        ...nextConfig,
        urgentLine: input.urgentLine,
        bookingLeadHours: Number(input.bookingLeadHours || 0),
        cancellationWindowHours: Number(input.cancellationWindowHours || 0),
        guestBookingEnabled: input.guestBookingEnabled === "on",
      });
      setFeedback(elements.adminClinicConfigFeedback, t("feedback.clinicConfigSaved"), true);
      notifyAction(t("feedback.clinicConfigSaved"));
      await loadPublicData();
      await refreshPortalData();
    } catch (error) {
      console.error("Clinic config save failed", error);
      const message = t("feedback.clinicConfigSaveFailed");
      setFeedback(elements.adminClinicConfigFeedback, message, false);
      notifyAction(message, false);
    }
  });
}

function attachOpenAuthTriggers() {
  document.querySelectorAll("[data-open-auth]").forEach((button) => {
    if (button.dataset.bound === "true") {
      return;
    }

    button.dataset.bound = "true";
    button.addEventListener("click", () => {
      setAuthTab(button.dataset.openAuth || "patient-register");
      document.querySelector("#auth")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function bindEvents() {
  elements.authTabs.forEach((button) => {
    button.addEventListener("click", () => setAuthTab(button.dataset.authTab || "patient-register"));
  });
  attachOpenAuthTriggers();
  elements.themeToggles.forEach((button) => {
    button.addEventListener("click", () => {
      toggleTheme();
    });
  });
  elements.languageToggles.forEach((button) => {
    button.addEventListener("click", () => {
      toggleLocale();
    });
  });
  elements.searchForm.addEventListener("submit", handleSearchSubmit);
  elements.searchInput.addEventListener("input", () => {
    if (String(elements.searchInput.value || "").trim()) {
      return;
    }

    resetSearchPresentationIfIdle();
  });
  elements.searchShortcuts.forEach((button) => {
    button.addEventListener("click", async () => {
      const query = button.dataset.searchShortcut || "";
      elements.searchInput.value = query;
      const result = await executeSearch(query);
      notifyAction(
        result.error
          ? result.error
          : (result.results.length
            ? t("search.loadedToast", { countLabel: formatCountLabel(result.results.length, "result") })
            : t("search.noMatchesToast")),
        !result.error,
        result.error ? "" : "info",
      );
    });
  });
  elements.patientRegisterForm.addEventListener("submit", (event) => handleAuthSubmit(event, "register"));
  elements.patientLoginForm.addEventListener("submit", (event) => handleAuthSubmit(event, "login"));
  elements.staffLoginForm.addEventListener("submit", (event) => handleAuthSubmit(event, "login"));
  elements.bookingForm.addEventListener("submit", handleBookingSubmit);
  elements.bookingForm.addEventListener("input", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (["serviceId", "doctorId", "date", "time"].includes(target.getAttribute("name") || "")) {
      renderBookingTimeSuggestions();
    }
  });
  elements.bookingForm.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    if (["serviceId", "doctorId", "date", "time"].includes(target.getAttribute("name") || "")) {
      renderBookingTimeSuggestions();
    }
  });
  elements.patientProfileForm.addEventListener("submit", handlePatientProfileSubmit);
  elements.siteMenuToggle.addEventListener("click", () => {
    const nextState = elements.siteMenuToggle.getAttribute("aria-expanded") !== "true";
    setMobileMenuOpen(nextState);
  });
  elements.siteNav.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof HTMLAnchorElement) {
      closeMobileMenu();
    }
  });
  elements.headerSessionActions.addEventListener("click", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("[data-open-auth]")) {
      closeMobileMenu();
    }
  });
  window.addEventListener("resize", () => {
    if (!isMobileHeaderViewport()) {
      closeMobileMenu();
    }
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMobileMenu();
    }
  });
  elements.signOutButton.addEventListener("click", async () => {
    const result = await signOutCurrentUser();
    setFeedback(elements.portalFeedback, result.message, result.isSuccess);
    notifyResult(result);
  });
  elements.portalNav.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.dataset.portalView) {
      return;
    }

    setPortalView(target.dataset.portalView);
  });
  elements.patientAppointmentsList.addEventListener("click", handleAppointmentAction);
  elements.doctorQueueList.addEventListener("click", handleAppointmentAction);
  elements.doctorTodaySchedule.addEventListener("click", handleAppointmentAction);
  elements.doctorHoursForm.addEventListener("submit", handleDoctorHoursSubmit);
  elements.doctorHoursForm.addEventListener("input", handleDoctorHoursEditorChange);
  elements.doctorHoursForm.addEventListener("change", handleDoctorHoursEditorChange);
  elements.doctorExceptionForm.addEventListener("submit", handleDoctorExceptionSubmit);
  elements.doctorExceptionList.addEventListener("click", handleDoctorExceptionRemove);
  elements.adminCreateDoctorForm.addEventListener("submit", handleCreateDoctorSubmit);
  elements.adminStaffList.addEventListener("click", handleStaffStatusClick);
  elements.adminDoctorProfileForm.elements.namedItem("doctorId").addEventListener("change", handleDoctorProfileSelection);
  elements.adminDoctorProfileForm.addEventListener("submit", handleDoctorProfileSubmit);
  elements.adminServiceForm.addEventListener("submit", handleServiceSubmit);
  elements.adminClinicConfigForm.addEventListener("submit", handleClinicConfigSubmit);
}

async function bootstrap() {
  let localeSubscriptionInitialized = false;
  let initialAuthResolved = false;
  let resolveInitialAuthState;
  let previousAuthState = state.authState;
  const initialAuthStateReady = new Promise((resolve) => {
    resolveInitialAuthState = resolve;
  });
  setTheme(state.activeTheme);
  applyStaticTranslations();
  updateLocalizedSearchShortcuts();
  bindEvents();
  initializePublicNav();
  setAuthTab(state.activeAuthTab);
  subscribeAuthState(async (authState) => {
    const wasAuthenticated = previousAuthState.isAuthenticated;
    previousAuthState = authState;
    renderAppShell(authState);
    if (authState.status === "loading") {
      return;
    }

    if (!initialAuthResolved) {
      initialAuthResolved = true;
      resolveInitialAuthState(authState);
    }

    if (authState.isAuthenticated) {
      try {
        await refreshPortalData();
      } catch (error) {
        console.error("Failed to refresh portal data", error);
        const message = t("feedback.portalLoadFailed");
        setFeedback(elements.portalFeedback, message, false);
        notifyAction(message, false);
      }
      return;
    }

    if (!wasAuthenticated) {
      return;
    }

    try {
      await loadPublicData();
    } catch (error) {
      console.error("Failed to reload public data", error);
      notifyAction(t("feedback.bootstrapFailed"), false);
    }
  });
  const initialAuthState = await initialAuthStateReady;
  if (!initialAuthState.isAuthenticated) {
    await loadPublicData();
  }
  subscribeLocale(async () => {
    applyStaticTranslations();
    if (!localeSubscriptionInitialized) {
      localeSubscriptionInitialized = true;
      return;
    }

    renderAppShell(getAuthState());
    if (getAuthState().isAuthenticated) {
      await refreshPortalData();
      return;
    }

    await loadPublicData();
    if (String(elements.searchInput.value || "").trim()) {
      await executeSearch(elements.searchInput.value);
    }
  });
}

bootstrap().catch((error) => {
  console.error("Application bootstrap failed", error);
  showErrorToast(t("feedback.bootstrapFailed"));
});
