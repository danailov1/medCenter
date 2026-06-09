import { state, elements, detectInitialTheme, isMobileViewport, setFeedback } from "./state.js";
import { setTheme, toggleTheme } from "./theme.js";
import { t, tc, applyDocumentTranslations, syncDocumentMetadata, subscribeLocale, toggleLocale } from "../i18n/index.js";
import { getAuthState, subscribeAuthState } from "../features/auth/service.js";
import {
  updateLocalizedSearchShortcuts, updateLanguageToggleState, renderAppShell,
  initializePublicNav, resetSearchPresentationIfIdle,
  renderBookingTimeSuggestions, setPortalView, closeMobileMenu, setMobileMenuOpen,
} from "./render/index.js";
import {
  handleSearchSubmit, handleAuthSubmit, handleBookingSubmit, handlePatientProfileSubmit,
  handleAppointmentAction, handleDoctorHoursSubmit, handleDoctorHoursEditorChange,
  handleDoctorExceptionSubmit, handleDoctorExceptionRemove, handleCreateDoctorSubmit,
  handleStaffStatusClick, handleDoctorProfileSelection, handleDoctorProfileSubmit,
  handleServiceSubmit, handleClinicConfigSubmit, attachOpenAuthTriggers, setAuthTab,
  executeSearch, refreshPortalData, loadPublicData,
} from "./handlers/index.js";
import { showInfoToast } from "../services/toast.js";
import { signOutCurrentUser } from "../features/auth/service.js";

function bindEvents() {
  elements.authTabs.forEach((btn) => {
    btn.addEventListener("click", () => setAuthTab(btn.dataset.authTab || "patient-register"));
  });
  attachOpenAuthTriggers();
  elements.themeToggles.forEach((btn) => btn.addEventListener("click", toggleTheme));
  elements.languageToggles.forEach((btn) => btn.addEventListener("click", toggleLocale));
  elements.searchForm.addEventListener("submit", handleSearchSubmit);
  elements.searchInput.addEventListener("input", () => {
    if (String(elements.searchInput.value || "").trim()) return;
    resetSearchPresentationIfIdle();
  });
  elements.searchShortcuts.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const query = btn.dataset.searchShortcut || "";
      elements.searchInput.value = query;
      const result = await executeSearch(query);
      if (!result || result.error) return;
      showInfoToast(result.results.length
        ? t("search.loadedToast", { countLabel: tc("counts.result", result.results.length) })
        : t("search.noMatchesToast"));
    });
  });
  elements.patientRegisterForm.addEventListener("submit", (e) => handleAuthSubmit(e, "register"));
  elements.patientLoginForm.addEventListener("submit", (e) => handleAuthSubmit(e, "login"));
  elements.staffLoginForm.addEventListener("submit", (e) => handleAuthSubmit(e, "login"));
  elements.bookingForm.addEventListener("submit", handleBookingSubmit);
  elements.bookingForm.addEventListener("input", handleBookingChange);
  elements.bookingForm.addEventListener("change", handleBookingChange);
  elements.patientProfileForm.addEventListener("submit", handlePatientProfileSubmit);
  elements.siteMenuToggle.addEventListener("click", () => {
    const next = elements.siteMenuToggle.getAttribute("aria-expanded") !== "true";
    setMobileMenuOpen(next);
  });
  elements.siteNav.addEventListener("click", (e) => {
    if (e.target instanceof HTMLAnchorElement) closeMobileMenu();
  });
  elements.headerSessionActions.addEventListener("click", (e) => {
    if (e.target instanceof HTMLElement && e.target.closest("[data-open-auth]")) closeMobileMenu();
  });
  window.addEventListener("resize", () => { if (!isMobileViewport()) closeMobileMenu(); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMobileMenu(); });
  elements.signOutButton.addEventListener("click", async () => {
    const result = await signOutCurrentUser();
    setFeedback(elements.portalFeedback, result.message, result.isSuccess);
  });
  elements.portalNav.addEventListener("click", (e) => {
    const t = e.target;
    if (t instanceof HTMLElement && t.dataset.portalView) setPortalView(t.dataset.portalView);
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

function handleBookingChange(e) {
  const t = e.target;
  if (t instanceof HTMLElement && ["serviceId", "doctorId", "date", "time"].includes(t.getAttribute("name") || "")) renderBookingTimeSuggestions();
}

async function bootstrap() {
  let localeInit = false;
  let authResolved = false;
  let resolveAuth;
  let prevAuth = state.authState;
  const authReady = new Promise((r) => { resolveAuth = r; });

  state.activeTheme = detectInitialTheme();
  setTheme(state.activeTheme);

  applyDocumentTranslations(document);
  syncDocumentMetadata(document);
  updateLocalizedSearchShortcuts();
  updateLanguageToggleState();

  bindEvents();
  initializePublicNav();
  setAuthTab(state.activeAuthTab);

  subscribeAuthState(async (authState) => {
    const wasAuth = prevAuth?.isAuthenticated;
    prevAuth = authState;
    renderAppShell(authState);
    attachOpenAuthTriggers();
    if (authState.status === "loading") return;
    if (!authResolved) { authResolved = true; resolveAuth(authState); }
    if (authState.isAuthenticated) {
      try { await refreshPortalData(); }
      catch (e) { console.error("Portal refresh failed", e); }
      return;
    }
    if (!wasAuth) return;
    try { await loadPublicData(); }
    catch (e) { console.error("Public data reload failed", e); }
  });

  const initialAuth = await authReady;
  if (!initialAuth.isAuthenticated) {
    await loadPublicData();
  }

  subscribeLocale(async () => {
    applyDocumentTranslations(document);
    syncDocumentMetadata(document);
    updateLocalizedSearchShortcuts();
    updateLanguageToggleState();
    if (!localeInit) { localeInit = true; return; }
    renderAppShell(getAuthState());
    attachOpenAuthTriggers();
    if (getAuthState().isAuthenticated) { await refreshPortalData(); return; }
    await loadPublicData();
    if (String(elements.searchInput.value || "").trim()) await executeSearch(elements.searchInput.value);
  });
}

bootstrap();
