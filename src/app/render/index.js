import { state, elements, WEEKDAY_LABELS, formatDateLabel, formatDateTimeLabel, getTodayInputValue, setQuietFeedback } from "../state.js";
import { t, tc, getLocale, translateField, translateList, formatRoleLabel, formatStatusLabelText } from "../../i18n/index.js";
import { listAvailableAppointmentTimes } from "../../features/appointments/validators.js";
import { renderBookingTimeSlots } from "../../features/appointments/view.js";
import { renderCategoryFilters, renderServiceCards } from "../../features/services/view.js";
import { fetchServices, fetchServiceCategories } from "../../features/services/repository.js";

function getWeekdayLabel(dayCode) {
  return t(`weekdays.${dayCode}`) || dayCode;
}

function formatCountLabel(count, key) {
  return tc(`counts.${key}`, count);
}

function formatConfigValue(value, fallback) {
  const v = String(value || "").trim();
  return v || fallback;
}

function getStatusTone(status) {
  if (["approved", "active", "confirmed"].includes(status)) return "success";
  if (["canceled", "rejected", "disabled", "revoked"].includes(status)) return "error";
  if (["requested", "pending", "pending_patient_confirmation"].includes(status)) return "warning";
  return "info";
}

function getCategoryLabel(category) {
  if (category === "all") return t("services.all");
  const svc = state.serviceCatalog.find((s) => s.category === category);
  return svc ? translateField(svc, "category") : category;
}

export function updateLocalizedSearchShortcuts() {
  elements.searchShortcuts.forEach((btn) => {
    const key = btn.dataset.searchShortcutKey || "";
    const label = key ? t(key) : "";
    if (label) { btn.textContent = label; btn.dataset.searchShortcut = label; }
  });
}

export function updateLanguageToggleState() {
  const isBg = getLocale() === "bg";
  elements.languageToggles.forEach((btn) => {
    btn.classList.toggle("is-active", isBg);
    btn.setAttribute("aria-pressed", isBg ? "true" : "false");
  });
}

export function renderClinicSnapshot() {
  const config = state.clinicConfig || {};
  const name = formatConfigValue(translateField(config, "clinicName"), t("clinic.defaultName"));
  elements.brandLabel.textContent = name;
  document.title = name;
  elements.clinicSnapshot.innerHTML = `
    <h2>${name}</h2>
    <dl class="detail-list">
      <div><dt>${t("clinic.snapshot.urgentLine")}</dt><dd>${formatConfigValue(config.urgentLine)}</dd></div>
      <div><dt>${t("clinic.snapshot.receptionHours")}</dt><dd>${formatConfigValue(translateField(config, "receptionHoursLabel"))}</dd></div>
      <div><dt>${t("clinic.snapshot.response")}</dt><dd>${formatConfigValue(translateField(config, "averageResponseTime"))}</dd></div>
      <div><dt>${t("clinic.snapshot.activeDoctors")}</dt><dd>${state.doctors.length}</dd></div>
    </dl>`;
}

export function renderTrustMetrics() {
  const config = state.clinicConfig || {};
  const categories = new Set(
    state.services.map((s) => String(translateField(s, "category") || "").trim()).filter(Boolean));
  elements.trustMetrics.innerHTML = `
    <article class="metric-card">
      <p class="metric-card__value">${categories.size || 0}</p>
      <p class="metric-card__label">${t("clinic.metrics.specialistTracks")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${Number(config.bookingLeadHours || 0)} ${t("common.hours")}</p>
      <p class="metric-card__label">${t("clinic.metrics.bookingLead")}</p>
    </article>
    <article class="metric-card">
      <p class="metric-card__value">${formatConfigValue(translateField(config, "averageResponseTime"), t("common.configured"))}</p>
      <p class="metric-card__label">${t("clinic.metrics.responseTarget")}</p>
    </article>`;
}

export function renderSearchSummary(query = "", resultsCount = 0, hasError = false) {
  if (!query) { elements.searchSummary.textContent = t("search.summaryDefault"); return; }
  if (hasError) { elements.searchSummary.textContent = t("search.summaryInvalid", { query }); return; }
  elements.searchSummary.textContent = resultsCount
    ? t("search.summaryResults", { query, countLabel: formatCountLabel(resultsCount, "result") })
    : t("search.summaryEmpty", { query });
}

export function resetSearchPresentationIfIdle() {
  if (String(elements.searchInput.value || "").trim()) return;
  elements.searchError.textContent = "";
  elements.searchResults.innerHTML = "";
  renderSearchSummary();
}

export function renderBookingTimeSuggestions() {
  const form = elements.bookingForm;
  const serviceId = String(form.elements.namedItem("serviceId")?.value || "").trim();
  const doctorId = String(form.elements.namedItem("doctorId")?.value || "").trim();
  const date = String(form.elements.namedItem("date")?.value || "").trim();
  const timeInput = form.elements.namedItem("time");
  const activeTime = timeInput instanceof HTMLInputElement ? String(timeInput.value || "").trim().slice(0, 5) : "";

  if (!serviceId || !doctorId || !date) {
    renderBookingTimeSlots(elements.bookingTimeSlots, [], activeTime, () => {});
    setQuietFeedback(elements.bookingTimeGuidance, t("portal.suggestedTimesHint"));
    return;
  }

  const { slots, reason } = listAvailableAppointmentTimes(
    { serviceId, doctorId, date },
    { doctors: state.doctors, services: state.services, workingHours: state.workingHours },
    { minimumLeadHours: Number(state.clinicConfig?.bookingLeadHours || 0) },
  );

  if (timeInput instanceof HTMLInputElement && activeTime && slots.length > 0 && !slots.includes(activeTime)) {
    timeInput.value = "";
  }

  const nextActive = timeInput instanceof HTMLInputElement ? String(timeInput.value || "").trim().slice(0, 5) : "";
  renderBookingTimeSlots(elements.bookingTimeSlots, slots, nextActive, (slot) => {
    if (timeInput instanceof HTMLInputElement) { timeInput.value = slot; renderBookingTimeSuggestions(); }
  });

  if (!slots.length) { setQuietFeedback(elements.bookingTimeGuidance, reason || t("portal.suggestedTimesEmpty")); return; }
  if (nextActive && !slots.includes(nextActive)) { setQuietFeedback(elements.bookingTimeGuidance, t("portal.suggestedTimesInvalid")); return; }
  setQuietFeedback(elements.bookingTimeGuidance, t("portal.suggestedTimesAvailable", { countLabel: formatCountLabel(slots.length, "suggestedTime") }));
}

export function renderPortalSummary(cards = [], guidance = "") {
  elements.portalGuidance.textContent = guidance;
  elements.portalSummary.innerHTML = cards.map((c) => `
    <article class="summary-card">
      <p class="summary-card__value">${c.value}</p>
      <p class="summary-card__label">${c.label}</p>
    </article>`).join("");
}

export function renderPublicHours(doctors, entries) {
  if (!doctors.length) { elements.hoursList.innerHTML = `<p class="history-empty">${t("doctors.hoursEmpty")}</p>`; return; }
  const grouped = doctors.map((doc) => {
    const docEntries = entries
      .filter((e) => e.doctorId === doc.doctorId && e.entryType === "weekly" && e.enabled !== false)
      .sort((a, b) => WEEKDAY_LABELS.indexOf(a.dayOfWeek) - WEEKDAY_LABELS.indexOf(b.dayOfWeek));
    const summary = docEntries.length
      ? docEntries.map((e) => `${getWeekdayLabel(e.dayOfWeek)}: ${e.startTime} - ${e.endTime}`).join("<br>")
      : t("doctors.hoursFallback");
    return `<article class="hours-card">
      <h3>${translateField(doc, "fullName")}</h3>
      <p class="card__tag">${translateList(doc, "specialties").join(", ") || t("common.generalPractice")}</p>
      <p class="card__meta">${t("doctors.hoursMeta")}</p>
      <p>${summary}</p>
    </article>`;
  });
  elements.hoursList.innerHTML = grouped.join("");
}

export async function renderServices(category = state.activeServiceCategory) {
  const services = await fetchServices(category);
  state.services = services;
  if (category === "all" || state.serviceCatalog.length === 0) state.serviceCatalog = services;
  const categories = await fetchServiceCategories();
  renderCategoryFilters(elements.serviceFilters, categories.map((c) => ({
    id: c, label: getCategoryLabel(c),
  })), category, async (next) => {
    state.activeServiceCategory = next;
    await renderServices(next);
  });
  renderServiceCards(elements.servicesList, services);
}

export function renderHeaderActions(authState) {
  if (authState.status === "loading") {
    elements.headerSessionActions.classList.remove("site-header__actions--session");
    elements.headerSessionActions.innerHTML = "";
    return;
  }
  elements.headerSessionActions.classList.toggle("site-header__actions--session", authState.isAuthenticated);
  if (authState.isAuthenticated) {
    elements.headerSessionActions.innerHTML = `<span class="session-badge">${formatRoleLabel(authState.role).toUpperCase()}</span>`;
    return;
  }
  elements.headerSessionActions.innerHTML = `
    <button class="button button--ghost" type="button" data-open-auth="patient-login">${t("header.patientSignIn")}</button>
    <button class="button button--primary" type="button" data-open-auth="patient-register">${t("header.register")}</button>`;
}

export function renderAuthBadge(authState) {
  const role = authState.isAuthenticated ? formatRoleLabel(authState.role).toUpperCase() : t("common.public").toUpperCase();
  const name = authState.isAuthenticated ? authState.displayName : t("common.visitor");
  elements.authBadge.textContent = `${role}: ${name}`;
  if (!authState.isAuthenticated) { elements.authGuidance.textContent = t("auth.publicGuidance"); return; }
  if (authState.role === "patient") { elements.authGuidance.textContent = t("auth.patientGuidance"); return; }
  if (authState.role === "doctor") { elements.authGuidance.textContent = t("auth.doctorGuidance"); return; }
  elements.authGuidance.textContent = t("auth.adminGuidance");
}

export function getPortalViewsForRole(role) {
  if (role === "patient") return [
    { id: "patient-dashboard", label: t("portal.views.patientDashboard.label"), heading: t("portal.views.patientDashboard.heading") },
    { id: "patient-booking", label: t("portal.views.patientBooking.label"), heading: t("portal.views.patientBooking.heading") },
    { id: "patient-appointments", label: t("portal.views.patientAppointments.label"), heading: t("portal.views.patientAppointments.heading") },
    { id: "patient-profile", label: t("portal.views.patientProfile.label"), heading: t("portal.views.patientProfile.heading") },
  ];
  if (role === "doctor") return [
    { id: "doctor-dashboard", label: t("portal.views.doctorDashboard.label"), heading: t("portal.views.doctorDashboard.heading") },
    { id: "doctor-hours", label: t("portal.views.doctorHours.label"), heading: t("portal.views.doctorHours.heading") },
    { id: "doctor-queue", label: t("portal.views.doctorQueue.label"), heading: t("portal.views.doctorQueue.heading") },
  ];
  if (role === "super_admin") return [
    { id: "admin-dashboard", label: t("portal.views.adminDashboard.label"), heading: t("portal.views.adminDashboard.heading") },
    { id: "admin-staff", label: t("portal.views.adminStaff.label"), heading: t("portal.views.adminStaff.heading") },
    { id: "admin-profiles", label: t("portal.views.adminProfiles.label"), heading: t("portal.views.adminProfiles.heading") },
    { id: "admin-clinic", label: t("portal.views.adminClinic.label"), heading: t("portal.views.adminClinic.heading") },
    { id: "admin-audit", label: t("portal.views.adminAudit.label"), heading: t("portal.views.adminAudit.heading") },
  ];
  return [];
}

export function setPortalView(viewId) {
  const views = getPortalViewsForRole(state.authState.role);
  const valid = views.find((v) => v.id === viewId) || views[0];
  state.activePortalView = valid?.id || "";
  elements.portalViews.forEach((el) => { el.hidden = el.dataset.portalView !== state.activePortalView; });
  elements.portalHeading.textContent = valid?.heading || t("portal.defaultHeading");
  Array.from(elements.portalNav.querySelectorAll("button")).forEach((btn) => {
    const active = btn.dataset.portalView === state.activePortalView;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

export function renderPortalChrome(authState) {
  const views = getPortalViewsForRole(authState.role);
  elements.portalIdentity.textContent = authState.displayName;
  const subtitles = { patient: t("portal.patientSubtitle"), doctor: t("portal.doctorSubtitle"), super_admin: t("portal.adminSubtitle") };
  elements.portalSubtitle.textContent = subtitles[authState.role] || "";
  elements.portalNav.innerHTML = views.map((v) => `<button type="button" data-portal-view="${v.id}">${v.label}</button>`).join("");
  renderPortalSummary([], t("portal.guidance.patient"));
  setPortalView(state.activePortalView || views[0]?.id || "");
}

export function renderAppShell(authState) {
  state.authState = authState;
  renderHeaderActions(authState);
  renderAuthBadge(authState);
  const loading = authState.status === "loading";
  elements.siteHeader.classList.toggle("site-header--portal", authState.isAuthenticated);
  elements.siteNav.classList.toggle("site-nav--portal", authState.isAuthenticated);
  elements.siteMenuToggle.hidden = authState.isAuthenticated || loading;
  elements.siteNav.hidden = loading;
  elements.publicZone.hidden = loading || authState.isAuthenticated;
  elements.portalZone.hidden = loading || !authState.isAuthenticated;
  if (loading) { renderPortalSummary([], ""); return; }
  if (authState.isAuthenticated) { renderPortalChrome(authState); return; }
  renderPortalSummary([], "");
}

export function enrichAppointments(appointments) {
  const docs = new Map(state.doctors.map((d) => [d.doctorId, translateField(d, "fullName")]));
  const svcs = new Map(state.serviceCatalog.map((s) => [s.id, translateField(s, "name")]));
  return appointments.map((a) => ({ ...a, doctorName: docs.get(a.doctorId) || a.doctorId, serviceName: svcs.get(a.serviceId) || a.serviceId }));
}

export function createAppointmentCardMarkup(appointment, role) {
  const canReschedule = !["canceled", "rejected"].includes(appointment.status);
  const hasProposal = appointment.status === "pending_patient_confirmation" && Boolean(appointment.proposedDate) && Boolean(appointment.proposedTime);
  const canApprove = appointment.status === "requested";
  const canReject = ["requested", "pending_patient_confirmation"].includes(appointment.status);
  const showReview = canReject && ["doctor", "super_admin"].includes(role);
  const showDocReschedule = canReschedule && ["doctor", "super_admin"].includes(role) && ["requested", "pending_patient_confirmation"].includes(appointment.status);
  const showPatReschedule = canReschedule && role === "patient" && !hasProposal;
  const showReschedule = showDocReschedule || showPatReschedule;
  const needsResponse = role === "patient" && hasProposal;
  const tone = getStatusTone(appointment.status);
  const label = formatStatusLabelText(appointment.status);
  const resMin = getTodayInputValue();
  const resDate = showDocReschedule && hasProposal ? appointment.proposedDate : appointment.date;
  const resTime = showDocReschedule && hasProposal ? appointment.proposedTime : appointment.time;

  const buttons = [];
  if (needsResponse) {
    buttons.push(`
      <button type="button" class="button button--ghost" data-appointment-action="cancel">${t("portal.appointment.cancel")}</button>
      <button type="button" class="button button--ghost" data-appointment-action="decline-proposal">${t("portal.appointment.declineProposedTime")}</button>
      <button type="button" class="button button--primary" data-appointment-action="accept-proposal">${t("portal.appointment.acceptProposedTime")}</button>`);
  } else if (role === "patient" && showPatReschedule) {
    buttons.push(`
      <button type="button" class="button button--ghost" data-appointment-action="cancel">${t("portal.appointment.cancel")}</button>
      <button type="button" class="button button--primary" data-appointment-action="reschedule">${t("portal.appointment.reschedule")}</button>`);
  }
  if (["doctor", "super_admin"].includes(role) && showDocReschedule) {
    buttons.push(`
      ${canApprove ? `<button type="button" class="button button--soft" data-appointment-action="approve">${t("portal.appointment.approve")}</button>` : ""}
      ${canReject ? `<button type="button" class="button button--ghost" data-appointment-action="reject">${t("portal.appointment.reject")}</button>` : ""}
      <button type="button" class="button button--primary" data-appointment-action="reschedule">${t("portal.appointment.proposeReschedule")}</button>`);
  }

  return `<article class="history-card" data-appointment-id="${appointment.id}">
    <div class="history-card__header">
      <div class="history-card__meta">
        <h3>${role === "patient" ? appointment.serviceName || appointment.serviceId : appointment.patientName}</h3>
        <p class="history-card__when">${formatDateTimeLabel(appointment.date, appointment.time)}</p>
      </div>
      <p class="status-pill status-pill--${tone}">${label}</p>
    </div>
    <dl class="detail-list">
      <div><dt>${t("portal.appointment.doctor")}</dt><dd>${appointment.doctorName || appointment.doctorId}</dd></div>
      <div><dt>${t("portal.appointment.service")}</dt><dd>${appointment.serviceName || appointment.serviceId}</dd></div>
      ${appointment.patientContact ? `<div><dt>${t("portal.appointment.contact")}</dt><dd>${appointment.patientContact}</dd></div>` : ""}
      ${appointment.status === "rejected" && appointment.rejectionReason ? `<div><dt>${t("portal.appointment.reason")}</dt><dd>${appointment.rejectionReason}</dd></div>` : ""}
      ${hasProposal ? `
        <div><dt>${t("portal.appointment.currentRequest")}</dt><dd>${formatDateTimeLabel(appointment.date, appointment.time)}</dd></div>
        <div><dt>${t("portal.appointment.suggestedTime")}</dt><dd>${formatDateTimeLabel(appointment.proposedDate, appointment.proposedTime)}</dd></div>
        <div><dt>${t("portal.appointment.responseStatus")}</dt><dd>${role === "patient" ? t("portal.appointment.responseNeeded") : t("portal.appointment.waitingForPatient")}</dd></div>` : ""}
    </dl>
    <div class="history-card__actions">
      ${showReschedule ? `
        <label>${t("portal.appointment.newDate")}
          <input type="date" min="${resMin}" value="${resDate}" data-reschedule-date>
          <span class="field-error" data-appointment-field-error="date"></span>
        </label>
        <label>${t("portal.appointment.newTime")}
          <input type="time" value="${resTime}" data-reschedule-time>
          <span class="field-error" data-appointment-field-error="time"></span>
        </label>` : ""}
      ${showReview ? `<label class="history-card__reason">${t("portal.appointment.rejectionReason")}
        <input type="text" maxlength="140" value="${appointment.rejectionReason || ""}" placeholder="${t("portal.appointment.rejectionPlaceholder")}" data-rejection-reason>
      </label>` : ""}
      ${buttons.length ? `<div class="history-card__button-row">${buttons.join("")}</div>` : ""}
    </div>
    <p class="inline-feedback inline-feedback--quiet" data-appointment-action-feedback></p>
  </article>`;
}

export function renderAppointmentList(root, appointments, role) {
  if (!appointments.length) { root.innerHTML = `<p class="history-empty">${t("portal.historyEmpty")}</p>`; return; }
  root.innerHTML = enrichAppointments(appointments).map((a) => createAppointmentCardMarkup(a, role)).join("");
}

export function renderPatientTimeline(appointments) {
  if (!appointments.length) { elements.patientStatusTimeline.innerHTML = `<p class="history-empty">${t("portal.patientTimelineEmpty")}</p>`; return; }
  elements.patientStatusTimeline.innerHTML = `<div class="stacked-panel">${appointments.map((a) => `
    <div class="summary-card">
      <p class="status-pill status-pill--${getStatusTone(a.status)}">${formatStatusLabelText(a.status)}</p>
      <p class="summary-card__value">${formatDateLabel(a.proposedDate || a.date)}</p>
      <p class="summary-card__label">${a.proposedTime || a.time}</p>
    </div>`).join("")}</div>`;
}

export function renderPatientNextAppointment(appointment) {
  if (!appointment) { elements.patientNextAppointment.innerHTML = `<p class="history-empty">${t("portal.patientNextEmpty")}</p>`; return; }
  const e = enrichAppointments([appointment])[0];
  elements.patientNextAppointment.innerHTML = `
    <h3>${e.serviceName}</h3>
    <p class="history-card__when">${formatDateTimeLabel(e.proposedDate || e.date, e.proposedTime || e.time)}</p>
    <dl class="detail-list">
      <div><dt>${t("portal.appointment.doctor")}</dt><dd>${e.doctorName}</dd></div>
      <div><dt>${t("portal.status")}</dt><dd>${formatStatusLabelText(e.status)}</dd></div>
    </dl>`;
}

export function renderBookingPolicy() {
  const c = state.clinicConfig || {};
  elements.bookingPolicy.innerHTML = `<dl class="detail-list">
    <div><dt>${t("portal.bookingPolicy.leadTime")}</dt><dd>${Number(c.bookingLeadHours || 0)} ${t("common.hours")}</dd></div>
    <div><dt>${t("portal.bookingPolicy.changeWindow")}</dt><dd>${Number(c.cancellationWindowHours || 0)} ${t("common.hours")}</dd></div>
    <div><dt>${t("portal.bookingPolicy.guestBooking")}</dt><dd>${c.guestBookingEnabled ? t("common.enabled") : t("common.disabled")}</dd></div>
    <div><dt>${t("portal.bookingPolicy.responseTarget")}</dt><dd>${formatConfigValue(translateField(c, "averageResponseTime"))}</dd></div>
  </dl>`;
}

export function renderDoctorCapacity(capacity) {
  if (!capacity) { elements.doctorCapacity.innerHTML = ""; return; }
  elements.doctorCapacity.innerHTML = `
    <article class="metric-card"><p class="metric-card__value">${capacity.used}/${capacity.total}</p><p class="metric-card__label">${t("portal.doctorTodayLoad")}</p></article>
    <article class="metric-card"><p class="metric-card__value">${capacity.pending}</p><p class="metric-card__label">${t("portal.doctorPendingApprovals")}</p></article>
    <article class="metric-card"><p class="metric-card__value">${Math.max(capacity.total - capacity.used, 0)}</p><p class="metric-card__label">${t("portal.doctorOpenSlots")}</p></article>`;
}

function formatWeekdayHoursLabel(enabled, start, end) {
  return enabled ? `${start || "09:00"} - ${end || "17:00"}` : t("portal.weekdayClosed");
}

function formatWeekdayBreakLabel(start, end) {
  return start && end ? t("portal.weekdayBreak", { start, end }) : t("portal.weekdayNoBreak");
}

export function updateWeekdaySummary(row) {
  if (!(row instanceof HTMLElement)) return;
  const day = row.dataset.day || "";
  const enabled = row.querySelector(`[name="enabled-${day}"]`) instanceof HTMLInputElement
    ? row.querySelector(`[name="enabled-${day}"]`).checked : true;
  const start = String(row.querySelector(`[name="start-${day}"]`)?.value || "").trim();
  const end = String(row.querySelector(`[name="end-${day}"]`)?.value || "").trim();
  const bStart = String(row.querySelector(`[name="break-start-${day}"]`)?.value || "").trim();
  const bEnd = String(row.querySelector(`[name="break-end-${day}"]`)?.value || "").trim();
  row.classList.toggle("weekday-row--disabled", !enabled);
  const status = row.querySelector("[data-weekday-status]");
  if (status instanceof HTMLElement) {
    status.textContent = enabled ? t("common.open") : t("common.closed");
    status.className = `status-pill status-pill--${enabled ? "success" : "info"}`;
  }
  const hours = row.querySelector("[data-weekday-hours]");
  if (hours instanceof HTMLElement) hours.textContent = formatWeekdayHoursLabel(enabled, start, end);
  const brk = row.querySelector("[data-weekday-break]");
  if (brk instanceof HTMLElement) brk.textContent = formatWeekdayBreakLabel(bStart, bEnd);
}

export function renderWeeklyTemplate(entries) {
  const weekly = WEEKDAY_LABELS.map((d) => entries.find((e) => e.entryType === "weekly" && e.dayOfWeek === d) || null);
  const compact = typeof window !== "undefined" && window.matchMedia("(max-width: 780px)").matches;
  let opened = false;

  elements.doctorWeeklyTemplate.innerHTML = weekly.map((entry, i) => {
    const day = WEEKDAY_LABELS[i];
    const enabled = entry?.enabled !== false;
    const start = entry?.startTime || "09:00";
    const end = entry?.endTime || "17:00";
    const [bS = "", bE = ""] = String(entry?.breaks?.[0] || "").split("-");
    const shouldOpen = !compact || (!opened && (enabled || i === 0));
    if (shouldOpen) opened = true;

    return `<details class="weekday-row ${enabled ? "" : "weekday-row--disabled"}" data-day="${day}" ${shouldOpen ? "open" : ""}>
      <summary class="weekday-row__summary">
        <div class="weekday-row__summary-main">
          <span class="weekday-row__day">${getWeekdayLabel(day)}</span>
          <span class="status-pill status-pill--${enabled ? "success" : "info"}" data-weekday-status>${enabled ? t("common.open") : t("common.closed")}</span>
        </div>
        <div class="weekday-row__summary-meta">
          <span data-weekday-hours>${formatWeekdayHoursLabel(enabled, start, end)}</span>
          <span data-weekday-break>${formatWeekdayBreakLabel(bS, bE)}</span>
        </div>
      </summary>
      <div class="weekday-row__panel">
        <label class="consent-field weekday-row__toggle">
          <input type="checkbox" name="enabled-${day}" ${enabled ? "checked" : ""}><span>${t("portal.weekdayAccept", { day: getWeekdayLabel(day) })}</span>
        </label>
        <div class="weekday-row__time">
          <label>${t("portal.weekdayStart")}<input type="time" name="start-${day}" value="${start}"></label>
          <label>${t("portal.weekdayEnd")}<input type="time" name="end-${day}" value="${end}"></label>
        </div>
        <div class="weekday-row__time">
          <label>${t("portal.weekdayBreakStart")}<input type="time" name="break-start-${day}" value="${bS}"></label>
          <label>${t("portal.weekdayBreakEnd")}<input type="time" name="break-end-${day}" value="${bE}"></label>
        </div>
      </div>
    </details>`;
  }).join("");
}

export function renderExceptionList(entries) {
  const exceptions = entries.filter((e) => e.entryType === "exception")
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!exceptions.length) { elements.doctorExceptionList.innerHTML = `<p class="history-empty">${t("portal.exceptionDaysEmpty")}</p>`; return; }
  elements.doctorExceptionList.innerHTML = exceptions.map((e) => `
    <article class="card">
      <p class="status-pill status-pill--${e.availability === "closed" ? "error" : "info"}">${e.availability === "closed" ? t("portal.availabilityClosed") : t("portal.availabilityCustom")}</p>
      <h3>${formatDateLabel(e.date)}</h3>
      <p>${e.startTime && e.endTime ? `${e.startTime} - ${e.endTime}` : t("common.closed")}</p>
      <button class="button button--ghost" type="button" data-remove-exception="${e.id}">${t("portal.removeException")}</button>
    </article>`).join("");
}

export function renderAdminSummary(summary) {
  if (!summary) { elements.adminSummaryCards.innerHTML = ""; return; }
  elements.adminSummaryCards.innerHTML = `
    <article class="metric-card"><p class="metric-card__value">${summary.totalAppointments}</p><p class="metric-card__label">${t("portal.adminSummary.appointments")}</p></article>
    <article class="metric-card"><p class="metric-card__value">${summary.activeDoctors}</p><p class="metric-card__label">${t("portal.adminSummary.activeDoctors")}</p></article>
    <article class="metric-card"><p class="metric-card__value">${summary.pendingAppointments}</p><p class="metric-card__label">${t("portal.adminSummary.pendingRequests")}</p></article>
    <article class="metric-card"><p class="metric-card__value">${summary.services}</p><p class="metric-card__label">${t("portal.adminSummary.publishedServices")}</p></article>`;
}

export function renderStaffDirectory(records) {
  state.staffDirectory = records;
  if (!records.length) { elements.adminStaffList.innerHTML = `<p class="history-empty">${t("portal.staffEmpty")}</p>`; return; }
  elements.adminStaffList.innerHTML = records.map((u) => `
    <article class="card staff-card">
      <div class="staff-card__header">
        <div class="staff-card__identity">
          <p class="card__tag">${formatStatusLabelText(u.role)}</p>
          <h3>${u.fullName}</h3>
          <p class="card__meta">${u.email}</p>
        </div>
        <p class="status-pill status-pill--${getStatusTone(u.status)}">${formatStatusLabelText(u.status)}</p>
      </div>
      <div class="history-card__actions">
        <button class="button button--soft" type="button" data-target-uid="${u.uid}" data-staff-status="active">${t("portal.staffActivate")}</button>
        <button class="button button--ghost" type="button" data-target-uid="${u.uid}" data-staff-status="disabled">${t("portal.staffDisable")}</button>
        <button class="button button--ghost" type="button" data-target-uid="${u.uid}" data-staff-status="revoked">${t("portal.staffRevoke")}</button>
      </div>
    </article>`).join("");
}

export function populateDoctorProfileSelector(doctors) {
  const select = elements.adminDoctorProfileForm.querySelector('select[name="doctorId"]');
  select.innerHTML = doctors.map((d) => `<option value="${d.doctorId}">${translateField(d, "fullName")}</option>`).join("");
}

export function syncDoctorProfileForm(doctorId) {
  const doc = state.doctors.find((d) => d.doctorId === doctorId) || state.doctors[0];
  if (!doc) return;
  const f = elements.adminDoctorProfileForm;
  f.elements.namedItem("doctorId").value = doc.doctorId;
  f.elements.namedItem("fullName").value = translateField(doc, "fullName");
  f.elements.namedItem("specialties").value = translateList(doc, "specialties").join(", ");
  f.elements.namedItem("bio").value = translateField(doc, "bio");
  f.elements.namedItem("dailyCapacity").value = String(doc.dailyCapacity || 12);
  f.elements.namedItem("active").checked = doc.active !== false;
}

export function populateClinicConfigForm() {
  const c = state.clinicConfig || {};
  const f = elements.adminClinicConfigForm;
  f.elements.namedItem("clinicName").value = translateField(c, "clinicName");
  f.elements.namedItem("urgentLine").value = c.urgentLine || "";
  f.elements.namedItem("receptionHoursLabel").value = translateField(c, "receptionHoursLabel");
  f.elements.namedItem("bookingLeadHours").value = String(c.bookingLeadHours ?? 24);
  f.elements.namedItem("cancellationWindowHours").value = String(c.cancellationWindowHours ?? 12);
  f.elements.namedItem("averageResponseTime").value = translateField(c, "averageResponseTime");
  f.elements.namedItem("guestBookingEnabled").checked = c.guestBookingEnabled === true;
}

export function renderServicesAdminList(services) {
  if (!services.length) { elements.adminServicesList.innerHTML = `<p class="history-empty">${t("portal.currentServicesEmpty")}</p>`; return; }
  elements.adminServicesList.innerHTML = services.map((s) => `
    <article class="card">
      <p class="card__tag">${translateField(s, "category")}</p>
      <h3>${translateField(s, "name")}</h3>
      <p>${translateField(s, "description")}</p>
      <p class="card__meta">${s.durationMinutes} ${t("common.min")}</p>
    </article>`).join("");
}

export function renderAuditLogs(logs) {
  if (!logs.length) { elements.adminAuditList.innerHTML = `<p class="history-empty">${t("portal.auditEmpty")}</p>`; return; }
  elements.adminAuditList.innerHTML = logs.map((e) => `
    <article class="card">
      <p class="card__tag">${formatStatusLabelText(e.action)}</p>
      <h3>${formatStatusLabelText(e.actorRole)} -> ${e.targetUid || t("common.notApplicable")}</h3>
      <p>${e.details || t("common.noDetails")}</p>
      <p class="card__meta">${formatDateTimeLabel(String(e.timestamp || "").slice(0, 10), String(e.timestamp || "").slice(11, 16))}</p>
    </article>`).join("");
}

export function gatherDoctorAvailabilityFromForm(form, existing, doctorId) {
  const weekly = WEEKDAY_LABELS.map((day) => {
    const enabled = form.elements.namedItem(`enabled-${day}`).checked;
    const start = String(form.elements.namedItem(`start-${day}`).value || "").trim();
    const end = String(form.elements.namedItem(`end-${day}`).value || "").trim();
    const bS = String(form.elements.namedItem(`break-start-${day}`).value || "").trim();
    const bE = String(form.elements.namedItem(`break-end-${day}`).value || "").trim();
    const breaks = bS && bE ? [`${bS}-${bE}`] : [];
    return { id: `${doctorId}--weekly--${day}`, doctorId, entryType: "weekly", dayOfWeek: day, startTime: start, endTime: end, breaks, enabled, availability: "open" };
  });
  const exceptions = existing.filter((e) => e.entryType === "exception");
  return [...weekly, ...exceptions];
}

export function applyDateConstraints() {
  const bookingDate = elements.bookingForm.elements.namedItem("date");
  const exceptionDate = elements.doctorExceptionForm.elements.namedItem("date");
  if (bookingDate instanceof HTMLInputElement) {
    const lead = Number(state.clinicConfig?.bookingLeadHours || 0);
    bookingDate.min = new Date(Date.now() + lead * 3600000).toISOString().slice(0, 10);
  }
  if (exceptionDate instanceof HTMLInputElement) exceptionDate.min = getTodayInputValue();
}

export function setPublicNavState(activeSectionId) {
  elements.siteNavLinks.forEach((link) => {
    const matches = link.getAttribute("href") === `#${activeSectionId}`;
    link.classList.toggle("is-active", matches);
    if (matches) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

export function setMobileMenuOpen(isOpen) {
  const shouldOpen = Boolean(isOpen) && !elements.siteMenuToggle.hidden && window.matchMedia("(max-width: 780px)").matches;
  elements.siteHeader.classList.toggle("site-header--menu-open", shouldOpen);
  elements.siteMenuToggle.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
  elements.siteMenuToggle.setAttribute("aria-label", shouldOpen ? t("nav.menuCloseAria") : t("nav.menuOpenAria"));
  const label = elements.siteMenuToggle.querySelector(".site-menu-toggle__label");
  if (label) label.textContent = shouldOpen ? t("common.close") : t("common.menu");
}

export function closeMobileMenu() {
  setMobileMenuOpen(false);
}

export function initializePublicNav() {
  setPublicNavState("home");
  if (typeof IntersectionObserver !== "function") return;
  const sections = ["home", "auth", "search", "doctors", "services", "hours"]
    .map((id) => document.getElementById(id)).filter(Boolean);
  const observer = new IntersectionObserver((entries) => {
    const visible = entries.filter((e) => e.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (visible?.target?.id) setPublicNavState(visible.target.id);
  }, { rootMargin: "-30% 0px -50% 0px", threshold: [0.2, 0.35, 0.6] });
  sections.forEach((s) => observer.observe(s));
  window.addEventListener("hashchange", () => {
    const id = window.location.hash.replace("#", "");
    if (["home", "auth", "search", "doctors", "services", "hours"].includes(id)) setPublicNavState(id);
  });
}
