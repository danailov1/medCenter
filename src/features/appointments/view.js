import { t, formatStatusLabelText, translateField, translateList } from "../../i18n/index.js";

function createOptionMarkup(items, getLabel) {
  return items
    .map((item) => `<option value="${item.id}">${getLabel(item)}</option>`)
    .join("");
}

export function renderBookingSelects(formElement, doctors, services) {
  const serviceSelect = formElement.querySelector('select[name="serviceId"]');
  const doctorSelect = formElement.querySelector('select[name="doctorId"]');

  if (!serviceSelect || !doctorSelect) {
    return;
  }

  const selectedServiceId = String(serviceSelect.value || "").trim();
  const selectedDoctorId = String(doctorSelect.value || "").trim();

  serviceSelect.innerHTML = `<option value="">${t("appointments.bookingSelectService")}</option>${createOptionMarkup(
    services,
    (service) => `${translateField(service, "name")} (${service.durationMinutes} ${t("common.min")})`,
  )}`;

  doctorSelect.innerHTML = `<option value="">${t("appointments.bookingSelectDoctor")}</option>${createOptionMarkup(
    doctors,
    (doctor) => `${translateField(doctor, "fullName")} - ${translateList(doctor, "specialties").join(", ")}`,
  )}`;

  if (services.some((service) => service.id === selectedServiceId)) {
    serviceSelect.value = selectedServiceId;
  }

  if (doctors.some((doctor) => doctor.id === selectedDoctorId)) {
    doctorSelect.value = selectedDoctorId;
  }
}

export function renderBookingTimeSlots(rootElement, slots, activeTime, onSelect) {
  if (!rootElement) {
    return;
  }

  if (!slots.length) {
    rootElement.innerHTML = "";
    return;
  }

  rootElement.innerHTML = slots
    .map((slot) => `
      <button
        class="chip ${slot === activeTime ? "chip--active" : ""}"
        type="button"
        data-booking-slot="${slot}"
        aria-pressed="${slot === activeTime ? "true" : "false"}"
      >
        ${slot}
      </button>
    `)
    .join("");

  rootElement.querySelectorAll("[data-booking-slot]").forEach((button) => {
    button.addEventListener("click", () => onSelect(button.dataset.bookingSlot || ""));
  });
}

export function renderBookingFeedback(feedbackElement, message, isSuccess) {
  feedbackElement.textContent = message;
  feedbackElement.classList.toggle("booking-feedback--error", !isSuccess);
  feedbackElement.classList.toggle("booking-feedback--success", isSuccess);
}

function createStatusLabel(status) {
  return formatStatusLabelText(status);
}

export function renderHistoryFeedback(feedbackElement, message, isSuccess) {
  feedbackElement.textContent = message;
  feedbackElement.classList.toggle("booking-feedback--error", !isSuccess);
  feedbackElement.classList.toggle("booking-feedback--success", isSuccess);
}

export function renderAppointmentHistory(rootElement, appointments, doctors, services, role = "guest") {
  const doctorsById = new Map(doctors.map((doctor) => [doctor.id, doctor]));
  const servicesById = new Map(services.map((service) => [service.id, service]));

  if (!appointments.length) {
    rootElement.innerHTML = `<p class="history-empty">${t("portal.historyEmpty")}</p>`;
    return;
  }

  rootElement.innerHTML = appointments
    .map((appointment) => {
      const doctor = doctorsById.get(appointment.doctorId);
      const service = servicesById.get(appointment.serviceId);
      const status = createStatusLabel(appointment.status);
      const isCanceled = appointment.status === "canceled";

      return `
        <article class="history-card" data-appointment-id="${appointment.id}">
          <header class="history-card__header">
            <h3>${translateField(service || {}, "name") || t("portal.appointment.service")}</h3>
            <p class="card__tag">${status}</p>
          </header>
          <p><strong>${t("portal.appointment.doctor")}:</strong> ${translateField(doctor || {}, "fullName") || appointment.doctorId}</p>
          <p><strong>${t("portal.date")}:</strong> ${appointment.date}</p>
          <p><strong>${t("portal.time")}:</strong> ${appointment.time}</p>
          <div class="history-card__actions">
            <button type="button" class="button" data-action="cancel" ${isCanceled ? "disabled" : ""}>
              ${t("portal.appointment.cancel")}
            </button>
            ${role === "staff" ? `
              <button type="button" class="button" data-action="approve" ${isCanceled ? "disabled" : ""}>
                ${t("portal.appointment.approve")}
              </button>
            ` : ""}
            <label>
              ${t("portal.appointment.newDate")}
              <input type="date" data-action-input="date" ${isCanceled ? "disabled" : ""} />
            </label>
            <label>
              ${t("portal.appointment.newTime")}
              <input type="time" data-action-input="time" ${isCanceled ? "disabled" : ""} />
            </label>
            <button type="button" class="button button--primary" data-action="reschedule" ${isCanceled ? "disabled" : ""}>
              ${t("portal.appointment.reschedule")}
            </button>
          </div>
          <p class="field-error" data-action-error aria-live="polite"></p>
        </article>
      `;
    })
    .join("");
}
