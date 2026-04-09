import {
  approveAppointmentRequest,
  cancelAppointmentRequest,
  getBookingFormOptions,
  loadAppointmentHistory,
  rescheduleAppointmentRequest,
  submitAppointment,
} from "./service.js";
import { getAuthState, subscribeAuthState } from "../auth/service.js";
import {
  renderAppointmentHistory,
  renderBookingFeedback,
  renderBookingSelects,
  renderHistoryFeedback,
} from "./view.js";

function formDataToObject(formData) {
  return Object.fromEntries(formData.entries());
}

function clearFormErrors(formElement) {
  const controls = formElement.querySelectorAll("input, select");
  controls.forEach((control) => {
    control.removeAttribute("aria-invalid");
  });

  const errorElements = formElement.querySelectorAll("[data-field-error]");
  errorElements.forEach((element) => {
    element.textContent = "";
  });
}

function renderFormErrors(formElement, errors) {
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

function getHistoryContact(historyFormElement) {
  const contactInput = historyFormElement.querySelector('input[name="historyContact"]');
  return String(contactInput?.value || "").trim();
}

function clearActionErrors(historyRootElement) {
  historyRootElement.querySelectorAll("[data-action-error]").forEach((element) => {
    element.textContent = "";
  });
}

function renderActionError(cardElement, message) {
  const errorElement = cardElement.querySelector("[data-action-error]");
  if (errorElement) {
    errorElement.textContent = message;
  }
}

export async function initAppointmentsController(
  formElement,
  feedbackElement,
  historyFormElement,
  historyFeedbackElement,
  historyRootElement,
) {
  const { doctors, services } = await getBookingFormOptions();
  renderBookingSelects(formElement, doctors, services);

  async function refreshHistory() {
    const patientContact = getHistoryContact(historyFormElement);
    const result = await loadAppointmentHistory(patientContact);
    renderHistoryFeedback(historyFeedbackElement, result.message, result.isSuccess);
    renderAppointmentHistory(historyRootElement, result.appointments, doctors, services, getAuthState().role);
  }

  function applyRoleToHistoryForm() {
    const authState = getAuthState();
    const contactInput = historyFormElement.querySelector('input[name="historyContact"]');
    const submitButton = historyFormElement.querySelector('button[type="submit"]');

    if (!(contactInput instanceof HTMLInputElement)) {
      return;
    }

    if (authState.role === "patient") {
      contactInput.value = authState.patientContact;
      contactInput.readOnly = true;
      contactInput.placeholder = "Loaded from patient session";
      if (submitButton instanceof HTMLButtonElement) {
        submitButton.textContent = "Load My Appointments";
      }
      return;
    }

    contactInput.readOnly = false;
    contactInput.placeholder = authState.role === "staff"
      ? "Optional for staff. Leave empty to load all."
      : "Enter booking contact";

    if (submitButton instanceof HTMLButtonElement) {
      submitButton.textContent = authState.role === "staff"
        ? "Load Appointments"
        : "Load My Appointments";
    }
  }

  formElement.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearFormErrors(formElement);

    const formData = new FormData(formElement);
    const input = formDataToObject(formData);

    const result = await submitAppointment(input);
    if (!result.isSuccess) {
      renderFormErrors(formElement, result.errors);
    }

    renderBookingFeedback(feedbackElement, result.message, result.isSuccess);

    if (result.isSuccess) {
      formElement.reset();
      renderBookingSelects(formElement, doctors, services);
      clearFormErrors(formElement);
      if (getHistoryContact(historyFormElement)) {
        await refreshHistory();
      }
    }
  });

  historyFormElement.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearActionErrors(historyRootElement);
    await refreshHistory();
  });

  historyRootElement.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const action = target.dataset.action;
    if (!action) {
      return;
    }

    const cardElement = target.closest("[data-appointment-id]");
    if (!(cardElement instanceof HTMLElement)) {
      return;
    }

    const appointmentId = cardElement.dataset.appointmentId || "";
    const patientContact = getHistoryContact(historyFormElement);
    clearActionErrors(historyRootElement);

    if (action === "cancel") {
      const result = await cancelAppointmentRequest(appointmentId, patientContact);
      renderHistoryFeedback(historyFeedbackElement, result.message, result.isSuccess);
      if (!result.isSuccess) {
        renderActionError(cardElement, result.message);
        return;
      }

      await refreshHistory();
      return;
    }

    if (action === "approve") {
      const result = await approveAppointmentRequest(appointmentId, patientContact);
      renderHistoryFeedback(historyFeedbackElement, result.message, result.isSuccess);
      if (!result.isSuccess) {
        renderActionError(cardElement, result.message);
        return;
      }

      await refreshHistory();
      return;
    }

    if (action === "reschedule") {
      const dateInput = cardElement.querySelector('input[data-action-input="date"]');
      const timeInput = cardElement.querySelector('input[data-action-input="time"]');
      const nextDate = dateInput instanceof HTMLInputElement ? dateInput.value : "";
      const nextTime = timeInput instanceof HTMLInputElement ? timeInput.value : "";
      const result = await rescheduleAppointmentRequest(appointmentId, patientContact, nextDate, nextTime);

      renderHistoryFeedback(historyFeedbackElement, result.message, result.isSuccess);
      if (!result.isSuccess) {
        renderActionError(cardElement, result.errors.time || result.errors.date || result.message);
        return;
      }

      await refreshHistory();
    }
  });

  applyRoleToHistoryForm();
  subscribeAuthState(() => {
    applyRoleToHistoryForm();
    historyRootElement.innerHTML = "";
    renderHistoryFeedback(historyFeedbackElement, "Role changed. Reload appointments.", true);
  });
}
