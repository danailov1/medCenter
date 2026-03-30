import { getBookingFormOptions, submitAppointment } from "./service.js";
import { renderBookingFeedback, renderBookingSelects } from "./view.js";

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

export async function initAppointmentsController(formElement, feedbackElement) {
  const { doctors, services } = await getBookingFormOptions();
  renderBookingSelects(formElement, doctors, services);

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
    }
  });
}
