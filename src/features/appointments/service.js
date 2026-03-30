import { DOCTORS, SERVICES } from "../../services/catalog-data.js";
import { normalizeDateInput, normalizeTimeInput } from "../../utils/date-time.js";
import { createAppointment } from "./repository.js";
import { validateAppointmentInput } from "./validators.js";
import {
  APPOINTMENT_CONFLICT_ERROR_CODE,
  APPOINTMENT_RATE_LIMIT_ERROR_CODE,
} from "../../firebase/appointments-adapter.js";

const PRIVACY_NOTICE_VERSION = "2026-03";

function mapBookingInput(rawInput) {
  const patientContact = String(rawInput.patientContact || "").trim();

  return {
    patientName: String(rawInput.patientName || "").trim(),
    patientContact,
    doctorId: String(rawInput.doctorId || "").trim(),
    serviceId: String(rawInput.serviceId || "").trim(),
    date: normalizeDateInput(rawInput.date),
    time: normalizeTimeInput(rawInput.time),
    humanCheck: String(rawInput.humanCheck || "").trim(),
    website: String(rawInput.website || "").trim(),
    patientContactRateLimitKey: patientContact,
    consentAccepted: rawInput.consentAccepted === true || rawInput.consentAccepted === "on",
  };
}

export async function getBookingFormOptions() {
  const doctors = DOCTORS.filter((doctor) => doctor.active);
  const services = SERVICES.filter((service) => service.active);
  return { doctors, services };
}

export async function submitAppointment(rawInput) {
  const input = mapBookingInput(rawInput);
  const validation = validateAppointmentInput(input);
  if (!validation.isValid) {
    return {
      isSuccess: false,
      errors: validation.errors,
      message: "Please check the highlighted fields.",
    };
  }

  const appointment = {
    patientName: input.patientName,
    patientContact: input.patientContact,
    patientContactRateLimitKey: input.patientContactRateLimitKey,
    doctorId: input.doctorId,
    serviceId: input.serviceId,
    date: input.date,
    time: input.time,
    consentAccepted: input.consentAccepted,
    status: "requested",
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    consentAcceptedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  try {
    await createAppointment(appointment);
    return {
      isSuccess: true,
      errors: {},
      message: "Appointment request submitted successfully.",
    };
  } catch (error) {
    if (error?.code === APPOINTMENT_CONFLICT_ERROR_CODE) {
      return {
        isSuccess: false,
        errors: { time: "This slot is already occupied. Please select another time." },
        message: "Booking conflict detected.",
      };
    }

    if (error?.code === APPOINTMENT_RATE_LIMIT_ERROR_CODE) {
      return {
        isSuccess: false,
        errors: {
          patientContact: "Too many booking attempts. Please wait two minutes before trying again.",
        },
        message: "Booking rate limit reached.",
      };
    }

    return {
      isSuccess: false,
      errors: {},
      message: "We could not submit your appointment. Please try again.",
    };
  }
}
