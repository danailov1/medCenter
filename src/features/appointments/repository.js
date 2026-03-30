import { appEnvironment } from "../../config/environment.js";
import {
  APPOINTMENT_CONFLICT_ERROR_CODE,
  APPOINTMENT_RATE_LIMIT_ERROR_CODE,
  createAppointmentInFirebase,
  fetchAppointmentsFromFirebase,
} from "../../firebase/appointments-adapter.js";
import { buildAppointmentSlotKey } from "../../utils/date-time.js";

const APPOINTMENTS_STORAGE_KEY = "medicore-appointments";
const APPOINTMENT_RATE_LIMITS_STORAGE_KEY = "medicore-appointment-rate-limits";
const APPOINTMENT_RATE_LIMIT_WINDOW_MS = 2 * 60 * 1000;

function getStoredAppointments() {
  try {
    const serialized = localStorage.getItem(APPOINTMENTS_STORAGE_KEY);
    if (!serialized) {
      return [];
    }

    const parsed = JSON.parse(serialized);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setStoredAppointments(appointments) {
  localStorage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(appointments));
}

function getStoredRateLimits() {
  try {
    const serialized = localStorage.getItem(APPOINTMENT_RATE_LIMITS_STORAGE_KEY);
    if (!serialized) {
      return {};
    }

    const parsed = JSON.parse(serialized);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function setStoredRateLimits(rateLimits) {
  localStorage.setItem(APPOINTMENT_RATE_LIMITS_STORAGE_KEY, JSON.stringify(rateLimits));
}

function createConflictError() {
  const error = new Error("This slot is already occupied. Please select another time.");
  error.code = APPOINTMENT_CONFLICT_ERROR_CODE;
  return error;
}

function createRateLimitError() {
  const error = new Error("Too many booking attempts. Please wait before trying again.");
  error.code = APPOINTMENT_RATE_LIMIT_ERROR_CODE;
  return error;
}

export async function fetchAppointments() {
  if (appEnvironment.useFirebase) {
    return fetchAppointmentsFromFirebase();
  }

  return getStoredAppointments();
}

export async function createAppointment(appointment) {
  if (appEnvironment.useFirebase) {
    return createAppointmentInFirebase(appointment);
  }

  const contactRateLimitKey = String(
    appointment.patientContactRateLimitKey || appointment.patientContact || "",
  ).trim();
  const now = Date.now();
  const rateLimits = getStoredRateLimits();
  const nextAllowedAt = Number(rateLimits[contactRateLimitKey] || 0);
  if (contactRateLimitKey && Number.isFinite(nextAllowedAt) && nextAllowedAt > now) {
    throw createRateLimitError();
  }

  const current = getStoredAppointments();
  const requestedSlot = buildAppointmentSlotKey(appointment.doctorId, appointment.date, appointment.time);
  const hasConflict = current.some(
    (item) => buildAppointmentSlotKey(item.doctorId, item.date, item.time) === requestedSlot,
  );

  if (hasConflict) {
    throw createConflictError();
  }

  current.push(appointment);
  setStoredAppointments(current);

  if (contactRateLimitKey) {
    rateLimits[contactRateLimitKey] = now + APPOINTMENT_RATE_LIMIT_WINDOW_MS;
    setStoredRateLimits(rateLimits);
  }

  return appointment;
}
