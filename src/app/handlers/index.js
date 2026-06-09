import { state, elements, toFormObject, clearFormErrors, setFeedback, renderFormErrors, formatDateLabel, formatDateTimeLabel } from "../state.js";
import { t, tc, getLocale, translateField, translateList } from "../../i18n/index.js";
import { mergeLocalizedFields } from "../../i18n/content.js";
import { showErrorToast, showInfoToast, showSuccessToast } from "../../services/toast.js";
import { searchByQuery } from "../../features/search/service.js";
import { renderSearchResults } from "../../features/search/view.js";
import {
  acceptAppointmentProposalRequest, approveAppointmentRequest, cancelAppointmentRequest,
  declineAppointmentProposalRequest, getBookingFormOptions, getDoctorDashboard, getPatientDashboard,
  getSuperAdminDashboard, loadAppointmentsForCurrentRole, rejectAppointmentRequest,
  rescheduleAppointmentRequest, submitAppointment,
} from "../../features/appointments/service.js";
import { fetchDoctors, fetchWorkingHours, saveDoctorProfile, replaceDoctorAvailability } from "../../features/doctors/repository.js";
import { fetchAllServices, fetchServices, saveService } from "../../features/services/repository.js";
import {
  createDoctorStaffAccount, listStaffDirectory, loadClinicConfiguration, loadRoleAuditLogs,
  registerPatient, saveClinicConfiguration, signInWithCredentials, updateCurrentUserProfile, updateStaffAccess,
} from "../../features/auth/service.js";
import {
  renderSearchSummary, renderPatientNextAppointment, renderPatientTimeline, renderAppointmentList,
  renderBookingPolicy, renderBookingTimeSuggestions, renderDoctorCapacity,
  renderWeeklyTemplate, renderExceptionList, renderPortalSummary, renderAdminSummary, renderStaffDirectory,
  populateDoctorProfileSelector, syncDoctorProfileForm, renderServicesAdminList, populateClinicConfigForm,
  renderAuditLogs, gatherDoctorAvailabilityFromForm, applyDateConstraints,
  renderClinicSnapshot, renderTrustMetrics, renderServices,
  updateWeekdaySummary, resetSearchPresentationIfIdle, renderPublicHours,
} from "../render/index.js";
import { renderBookingSelects } from "../../features/appointments/view.js";

function notifyAction(message, isSuccess = true, tone = "") {
  const m = String(message || "").trim();
  if (!m) return;
  if (tone === "info") { showInfoToast(m); return; }
  if (isSuccess) showSuccessToast(m);
  else showErrorToast(m);
}

function notifyResult(result, options = {}) {
  if (!result || !result.message) return;
  notifyAction(result.message, result.isSuccess !== false, options.tone || (result.isSuccess ? "success" : "error"));
}

async function withBusyButton(formElement, pendingLabel, task) {
  const btn = formElement?.querySelector?.('button[type="submit"]');
  if (!(btn instanceof HTMLButtonElement)) return task();
  const og = btn.dataset.originalLabel || btn.textContent || "";
  btn.dataset.originalLabel = og;
  btn.disabled = true;
  btn.classList.add("is-busy");
  btn.textContent = pendingLabel;
  try { return await task(); }
  finally { btn.disabled = false; btn.classList.remove("is-busy"); btn.textContent = og; }
}

function clearAppointmentActionErrors(rootElement) {
  rootElement.querySelectorAll("[data-appointment-action-feedback]").forEach((el) => { setFeedback(el, "", true); });
  rootElement.querySelectorAll("[data-appointment-field-error]").forEach((el) => { el.textContent = ""; });
  rootElement.querySelectorAll("[data-reschedule-date], [data-reschedule-time]").forEach((el) => { el.removeAttribute("aria-invalid"); });
}

function renderAppointmentActionErrors(cardElement, errors = {}, fallback = "") {
  const dateInput = cardElement.querySelector("[data-reschedule-date]");
  const timeInput = cardElement.querySelector("[data-reschedule-time]");
  const dateErr = cardElement.querySelector('[data-appointment-field-error="date"]');
  const timeErr = cardElement.querySelector('[data-appointment-field-error="time"]');
  const feedback = cardElement.querySelector("[data-appointment-action-feedback]");
  if (dateInput instanceof HTMLInputElement) errors.date ? dateInput.setAttribute("aria-invalid", "true") : dateInput.removeAttribute("aria-invalid");
  if (timeInput instanceof HTMLInputElement) errors.time ? timeInput.setAttribute("aria-invalid", "true") : timeInput.removeAttribute("aria-invalid");
  if (dateErr) dateErr.textContent = errors.date || "";
  if (timeErr) timeErr.textContent = errors.time || "";
  if (feedback) setFeedback(feedback, errors.date || errors.time ? "" : fallback, false);
}

export async function loadPublicData() {
  const [doctors, services, workingHours, clinicConfig] = await Promise.all([
    fetchDoctors(), fetchServices("all"), fetchWorkingHours(), loadClinicConfiguration(),
  ]);
  state.doctors = doctors;
  state.services = services;
  state.serviceCatalog = services;
  state.workingHours = workingHours;
  state.clinicConfig = clinicConfig;
  renderClinicSnapshot();
  renderTrustMetrics();
  const { renderDoctorCards } = await import("../../features/doctors/view.js");
  renderDoctorCards(elements.doctorsList, doctors);
  renderPublicHours(doctors, workingHours);
  applyDateConstraints();
  resetSearchPresentationIfIdle();
  renderSearchSummary();
  await renderServices(state.activeServiceCategory);
}

export async function refreshPortalData() {
  if (!state.authState.isAuthenticated) return;
  state.clinicConfig = await loadClinicConfiguration();
  if (state.authState.role === "patient") {
    const [dashboard, bookingOptions] = await Promise.all([getPatientDashboard(), getBookingFormOptions()]);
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
      [{ value: dashboard.nextAppointment ? formatDateLabel(dashboard.nextAppointment.proposedDate || dashboard.nextAppointment.date) : t("common.none"), label: t("portal.patientNextVisit") },
        { value: String(dashboard.upcoming.length), label: t("portal.patientUpcoming") },
        { value: String(dashboard.appointments.filter((a) => ["requested", "pending_patient_confirmation"].includes(a.status)).length), label: t("portal.patientAwaiting") },
      ],
      dashboard.nextAppointment
        ? t("portal.patientNextSummary", { dateTime: formatDateTimeLabel(dashboard.nextAppointment.proposedDate || dashboard.nextAppointment.date, dashboard.nextAppointment.proposedTime || dashboard.nextAppointment.time) })
        : t("portal.patientNoUpcomingSummary"),
    );
    applyDateConstraints();
    return;
  }
  if (state.authState.role === "doctor") {
    const [dashboard, appointments, availability, services] = await Promise.all([
      getDoctorDashboard(), loadAppointmentsForCurrentRole(), fetchWorkingHours({ doctorId: state.authState.doctorId }), fetchServices("all"),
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
      [{ value: `${dashboard.capacity.used}/${dashboard.capacity.total}`, label: t("portal.doctorTodayLoad") },
        { value: String(dashboard.capacity.pending), label: t("portal.doctorPendingApprovals") },
        { value: String(Math.max(dashboard.capacity.total - dashboard.capacity.used, 0)), label: t("portal.doctorOpenSlots") },
      ],
      dashboard.todaySchedule.length ? t("portal.doctorSummary", { countLabel: tc("counts.scheduledVisit", dashboard.todaySchedule.length) }) : t("portal.doctorNoVisitsSummary"),
    );
    applyDateConstraints();
    return;
  }
  if (state.authState.role === "super_admin") {
    const [dashboard, staffRecords, doctors, services, auditLogs] = await Promise.all([
      getSuperAdminDashboard(), listStaffDirectory(), fetchDoctors({ includeInactive: true }), fetchAllServices(), loadRoleAuditLogs(),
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
      [{ value: String(staffRecords.length), label: t("portal.adminSummaryCards.managedStaff") },
        { value: String(dashboard.summary.activeDoctors), label: t("portal.adminSummary.activeDoctors") },
        { value: String(dashboard.summary.pendingAppointments), label: t("portal.adminSummary.pendingRequests") },
      ],
      dashboard.summary.pendingAppointments ? t("portal.adminPendingSummary", { countLabel: tc("counts.appointmentRequest", dashboard.summary.pendingAppointments) }) : t("portal.adminHealthySummary"),
    );
    applyDateConstraints();
  }
}

export async function executeSearch(query) {
  const q = String(query || "").trim();
  const result = await searchByQuery(q);
  state.lastSearchQuery = q;
  state.lastSearchResult = result;
  elements.searchError.textContent = result.error;
  renderSearchSummary(q, result.results.length, Boolean(result.error));
  renderSearchResults(elements.searchResults, result.results);
  return result;
}

export async function handleSearchSubmit(event) {
  event.preventDefault();
  const data = new FormData(elements.searchForm);
  const query = String(data.get("query") || "").trim();
  await withBusyButton(elements.searchForm, t("common.loadingSearch"), async () => {
    const result = await executeSearch(query);
    if (result.error) { notifyAction(result.error, false); return; }
    notifyAction(result.results.length ? t("search.loadedToast", { countLabel: tc("counts.result", result.results.length) }) : t("search.noMatchesToast"), true, "info");
  });
}

export async function handleAuthSubmit(event, type) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, type === "register" ? t("common.creating") : t("common.signingIn"), async () => {
    try {
      const input = toFormObject(form);
      const result = type === "register" ? await registerPatient(input) : await signInWithCredentials(input);
      setFeedback(elements.authFeedback, result.message, result.isSuccess);
      notifyResult(result);
      if (result.isSuccess) form.reset();
    } catch (error) {
      console.error("Auth action failed", error);
      setFeedback(elements.authFeedback, t("feedback.authActionFailed"), false);
      notifyAction(t("feedback.authActionFailed"), false);
    }
  });
}

export async function handleBookingSubmit(event) {
  event.preventDefault();
  clearFormErrors(elements.bookingForm);
  await withBusyButton(elements.bookingForm, t("common.submitting"), async () => {
    try {
      const result = await submitAppointment(toFormObject(elements.bookingForm));
      renderFormErrors(elements.bookingForm, result.errors);
      setFeedback(elements.bookingFeedback, result.message, result.isSuccess);
      notifyResult(result);
      if (result.isSuccess) await refreshPortalData();
    } catch (error) {
      console.error("Booking submit failed", error);
      setFeedback(elements.bookingFeedback, t("feedback.bookingSubmitFailed"), false);
      notifyAction(t("feedback.bookingSubmitFailed"), false);
    }
  });
}

export async function handlePatientProfileSubmit(event) {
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
      setFeedback(elements.patientProfileFeedback, t("feedback.profileSaveFailed"), false);
      notifyAction(t("feedback.profileSaveFailed"), false);
    }
  });
}

export async function handleAppointmentAction(event) {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement) || !target.dataset.appointmentAction) return;
  const card = target.closest("[data-appointment-id]");
  if (!(card instanceof HTMLElement)) return;
  const appointmentId = card.dataset.appointmentId || "";
  const action = target.dataset.appointmentAction;
  let result = null;
  clearAppointmentActionErrors(event.currentTarget);
  const og = target.textContent || "";
  target.disabled = true;
  target.classList.add("is-busy");
  target.textContent = t("common.working");
  try {
    const actions = {
      cancel: cancelAppointmentRequest,
      approve: approveAppointmentRequest,
      "accept-proposal": acceptAppointmentProposalRequest,
      "decline-proposal": declineAppointmentProposalRequest,
    };
    if (actions[action]) result = await actions[action](appointmentId);
    if (action === "reject") {
      const reason = card.querySelector("[data-rejection-reason]");
      result = await rejectAppointmentRequest(appointmentId, reason instanceof HTMLInputElement ? reason.value : "");
    }
    if (action === "reschedule") {
      const d = card.querySelector("[data-reschedule-date]");
      const t = card.querySelector("[data-reschedule-time]");
      result = await rescheduleAppointmentRequest(appointmentId, d instanceof HTMLInputElement ? d.value : "", t instanceof HTMLInputElement ? t.value : "");
    }
    if (!result) return;
    if (!result.isSuccess) renderAppointmentActionErrors(card, result.errors || {}, result.message);
    setFeedback(elements.portalFeedback, result.message, result.isSuccess);
    notifyResult(result);
    if (result.isSuccess) await refreshPortalData();
  } catch (error) {
    console.error("Appointment action failed", error);
    setFeedback(elements.portalFeedback, t("feedback.appointmentActionFailed"), false);
    notifyAction(t("feedback.appointmentActionFailed"), false);
  } finally {
    target.disabled = false;
    target.classList.remove("is-busy");
    target.textContent = og;
  }
}

export async function handleDoctorHoursSubmit(event) {
  event.preventDefault();
  await withBusyButton(elements.doctorHoursForm, t("common.saving"), async () => {
    try {
      const entries = gatherDoctorAvailabilityFromForm(elements.doctorHoursForm, state.doctorAvailabilityEntries, state.authState.doctorId);
      await replaceDoctorAvailability(state.authState.doctorId, entries);
      state.doctorAvailabilityEntries = entries;
      renderExceptionList(entries);
      setFeedback(elements.doctorHoursFeedback, t("feedback.doctorHoursSaved"), true);
      notifyAction(t("feedback.doctorHoursSaved"));
    } catch (error) {
      console.error("Doctor hours save failed", error);
      setFeedback(elements.doctorHoursFeedback, t("feedback.doctorHoursSaveFailed"), false);
      notifyAction(t("feedback.doctorHoursSaveFailed"), false);
    }
  });
}

export function handleDoctorHoursEditorChange(event) {
  const t = event.target;
  if (!(t instanceof HTMLElement)) return;
  if (!/^(enabled|start|end|break-start|break-end)-/.test(t.getAttribute("name") || "")) return;
  updateWeekdaySummary(t.closest(".weekday-row"));
}

export async function handleDoctorExceptionSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const input = toFormObject(form);
      const breaks = input.breakStart && input.breakEnd ? [`${input.breakStart}-${input.breakEnd}`] : [];
      const entries = [
        ...state.doctorAvailabilityEntries.filter((e) => e.id !== `${state.authState.doctorId}--exception--${input.date}`),
        { id: `${state.authState.doctorId}--exception--${input.date}`, doctorId: state.authState.doctorId, entryType: "exception",
          date: String(input.date || "").trim(), startTime: String(input.startTime || "00:00").trim(),
          endTime: String(input.endTime || "00:00").trim(), breaks, enabled: true, availability: String(input.availability || "closed").trim() },
      ];
      await replaceDoctorAvailability(state.authState.doctorId, entries);
      state.doctorAvailabilityEntries = entries;
      renderExceptionList(entries);
      form.reset();
      applyDateConstraints();
      setFeedback(elements.doctorExceptionFeedback, t("feedback.doctorExceptionSaved"), true);
      notifyAction(t("feedback.doctorExceptionSaved"));
    } catch (error) {
      console.error("Doctor exception save failed", error);
      setFeedback(elements.doctorExceptionFeedback, t("feedback.doctorExceptionSaveFailed"), false);
      notifyAction(t("feedback.doctorExceptionSaveFailed"), false);
    }
  });
}

export async function handleDoctorExceptionRemove(event) {
  const t = event.target;
  if (!(t instanceof HTMLButtonElement) || !t.dataset.removeException) return;
  const og = t.textContent || "";
  t.disabled = true;
  t.classList.add("is-busy");
  t.textContent = t("common.removing");
  const entries = state.doctorAvailabilityEntries.filter((e) => e.id !== t.dataset.removeException);
  try {
    await replaceDoctorAvailability(state.authState.doctorId, entries);
    state.doctorAvailabilityEntries = entries;
    renderExceptionList(entries);
    setFeedback(elements.doctorExceptionFeedback, t("feedback.doctorExceptionRemoved"), true);
    notifyAction(t("feedback.doctorExceptionRemoved"));
  } catch (error) {
    console.error("Doctor exception removal failed", error);
    setFeedback(elements.doctorExceptionFeedback, t("feedback.doctorExceptionRemoveFailed"), false);
    notifyAction(t("feedback.doctorExceptionRemoveFailed"), false);
  } finally { t.disabled = false; t.classList.remove("is-busy"); t.textContent = og; }
}

export async function handleCreateDoctorSubmit(event) {
  event.preventDefault();
  await withBusyButton(event.currentTarget, t("common.creating"), async () => {
    try {
      const result = await createDoctorStaffAccount(toFormObject(event.currentTarget));
      setFeedback(elements.adminCreateDoctorFeedback, result.message, result.isSuccess);
      notifyResult(result);
      if (result.isSuccess) { event.currentTarget.reset(); await loadPublicData(); await refreshPortalData(); }
    } catch (error) {
      console.error("Create doctor failed", error);
      setFeedback(elements.adminCreateDoctorFeedback, t("feedback.createDoctorFailed"), false);
      notifyAction(t("feedback.createDoctorFailed"), false);
    }
  });
}

export async function handleStaffStatusClick(event) {
  const t = event.target;
  if (!(t instanceof HTMLButtonElement) || !t.dataset.staffStatus || !t.dataset.targetUid) return;
  const user = state.staffDirectory.find((e) => e.uid === t.dataset.targetUid);
  const doc = state.doctors.find((e) => e.uid === t.dataset.targetUid);
  const og = t.textContent || "";
  t.disabled = true;
  t.classList.add("is-busy");
  t.textContent = t("common.updating");
  try {
    const result = await updateStaffAccess(t.dataset.targetUid, {
      status: t.dataset.staffStatus, fullName: translateField(doc || user || {}, "fullName"),
      specialties: translateList(doc || {}, "specialties"), bio: translateField(doc || {}, "bio"),
      dailyCapacity: doc?.dailyCapacity,
    });
    setFeedback(elements.portalFeedback, result.message, result.isSuccess);
    notifyResult(result);
    if (result.isSuccess) { await loadPublicData(); await refreshPortalData(); }
  } catch (error) {
    console.error("Staff access update failed", error);
    setFeedback(elements.portalFeedback, t("feedback.staffAccessFailed"), false);
    notifyAction(t("feedback.staffAccessFailed"), false);
  } finally { t.disabled = false; t.classList.remove("is-busy"); t.textContent = og; }
}

export async function handleDoctorProfileSelection() {
  syncDoctorProfileForm(elements.adminDoctorProfileForm.elements.namedItem("doctorId").value);
}

export async function handleDoctorProfileSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const doc = state.doctors.find((d) => d.doctorId === form.elements.namedItem("doctorId").value);
      const locale = getLocale();
      const profile = mergeLocalizedFields({ ...doc || {}, doctorId: form.elements.namedItem("doctorId").value, uid: doc?.uid || "" }, locale,
        { fullName: form.elements.namedItem("fullName").value, specialties: String(form.elements.namedItem("specialties").value || "").split(",").map((s) => s.trim()).filter(Boolean), bio: form.elements.namedItem("bio").value },
        { fullName: "string", specialties: "list", bio: "string" });
      await saveDoctorProfile({ ...profile, active: form.elements.namedItem("active").checked, dailyCapacity: Number(form.elements.namedItem("dailyCapacity").value || 12) });
      setFeedback(elements.adminDoctorProfileFeedback, t("feedback.providerProfileSaved"), true);
      notifyAction(t("feedback.providerProfileSaved"));
      await loadPublicData();
      await refreshPortalData();
    } catch (error) {
      console.error("Doctor profile save failed", error);
      setFeedback(elements.adminDoctorProfileFeedback, t("feedback.providerProfileSaveFailed"), false);
      notifyAction(t("feedback.providerProfileSaveFailed"), false);
    }
  });
}

export async function handleServiceSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const input = toFormObject(form);
      const existing = state.serviceCatalog.find((s) => s.id === input.id) || {};
      const next = mergeLocalizedFields({ ...existing, id: input.id, name: existing.name || input.name, category: existing.category || input.category, description: existing.description || input.description },
        getLocale(), { name: input.name, category: input.category, description: input.description }, { name: "string", category: "string", description: "string" });
      await saveService({ ...next, durationMinutes: Number(input.durationMinutes || 0), active: input.active === "on" });
      setFeedback(elements.adminServiceFeedback, t("feedback.serviceSaved"), true);
      notifyAction(t("feedback.serviceSaved"));
      await loadPublicData();
      await refreshPortalData();
    } catch (error) {
      console.error("Service save failed", error);
      setFeedback(elements.adminServiceFeedback, t("feedback.serviceSaveFailed"), false);
      notifyAction(t("feedback.serviceSaveFailed"), false);
    }
  });
}

export async function handleClinicConfigSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await withBusyButton(form, t("common.saving"), async () => {
    try {
      const input = toFormObject(form);
      const next = mergeLocalizedFields({ ...(state.clinicConfig || {}), id: "default" }, getLocale(),
        { clinicName: input.clinicName, receptionHoursLabel: input.receptionHoursLabel, averageResponseTime: input.averageResponseTime },
        { clinicName: "string", receptionHoursLabel: "string", averageResponseTime: "string" });
      await saveClinicConfiguration({ ...next, urgentLine: input.urgentLine, bookingLeadHours: Number(input.bookingLeadHours || 0), cancellationWindowHours: Number(input.cancellationWindowHours || 0), guestBookingEnabled: input.guestBookingEnabled === "on" });
      setFeedback(elements.adminClinicConfigFeedback, t("feedback.clinicConfigSaved"), true);
      notifyAction(t("feedback.clinicConfigSaved"));
      await loadPublicData();
      await refreshPortalData();
    } catch (error) {
      console.error("Clinic config save failed", error);
      setFeedback(elements.adminClinicConfigFeedback, t("feedback.clinicConfigSaveFailed"), false);
      notifyAction(t("feedback.clinicConfigSaveFailed"), false);
    }
  });
}

export function attachOpenAuthTriggers() {
  document.querySelectorAll("[data-open-auth]").forEach((btn) => {
    if (btn.dataset.bound === "true") return;
    btn.dataset.bound = "true";
    btn.addEventListener("click", () => {
      setAuthTab(btn.dataset.openAuth || "patient-register");
      document.querySelector("#auth")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

export function setAuthTab(tabName) {
  state.activeAuthTab = tabName;
  elements.authTabs.forEach((btn) => {
    const active = btn.dataset.authTab === tabName;
    btn.classList.toggle("auth-tab--active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
  elements.patientRegisterForm.hidden = tabName !== "patient-register";
  elements.patientLoginForm.hidden = tabName !== "patient-login";
  elements.staffLoginForm.hidden = tabName !== "staff-login";
}
