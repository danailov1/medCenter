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

  serviceSelect.innerHTML = `<option value="">Select service</option>${createOptionMarkup(
    services,
    (service) => `${service.name} (${service.durationMinutes} min)`,
  )}`;

  doctorSelect.innerHTML = `<option value="">Select doctor</option>${createOptionMarkup(
    doctors,
    (doctor) => `${doctor.fullName} - ${doctor.specialties.join(", ")}`,
  )}`;
}

export function renderBookingFeedback(feedbackElement, message, isSuccess) {
  feedbackElement.textContent = message;
  feedbackElement.classList.toggle("booking-feedback--error", !isSuccess);
  feedbackElement.classList.toggle("booking-feedback--success", isSuccess);
}
