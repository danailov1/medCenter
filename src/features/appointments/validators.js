import { isFutureOrToday, normalizeDateInput, normalizeTimeInput } from "../../utils/date-time.js";

const HUMAN_CHECK_EXPECTED_ANSWER = "8";

export function validateAppointmentInput(input) {
  const errors = {};

  if (!input.patientName || input.patientName.trim().length < 2) {
    errors.patientName = "Please enter a valid full name.";
  }

  if (!input.patientContact || input.patientContact.trim().length < 5) {
    errors.patientContact = "Please enter a valid contact.";
  }

  if (!input.serviceId) {
    errors.serviceId = "Please choose a service.";
  }

  if (!input.doctorId) {
    errors.doctorId = "Please choose a doctor.";
  }

  const normalizedDate = normalizeDateInput(input.date);
  if (!normalizedDate || !isFutureOrToday(normalizedDate)) {
    errors.date = "Please choose today or a future date.";
  }

  const normalizedTime = normalizeTimeInput(input.time);
  if (!normalizedTime) {
    errors.time = "Please choose a valid time.";
  }

  if (String(input.website || "").trim().length > 0) {
    errors.humanCheck = "Please retry the form submission.";
  }

  if (String(input.humanCheck || "").trim() !== HUMAN_CHECK_EXPECTED_ANSWER) {
    errors.humanCheck = "Human check failed. Please type 8.";
  }

  if (input.consentAccepted !== true) {
    errors.consentAccepted = "Please accept the privacy notice to continue.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
