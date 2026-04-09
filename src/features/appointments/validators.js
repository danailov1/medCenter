import { isAtLeastHoursAway, isFutureOrToday, normalizeDateInput, normalizeTimeInput } from "../../utils/date-time.js";
import { t } from "../../i18n/index.js";

const HUMAN_CHECK_EXPECTED_ANSWER = "8";
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEFAULT_SLOT_INTERVAL_MINUTES = 15;

function parseTimeToMinutes(value) {
  const normalized = normalizeTimeInput(value);
  const [hoursText, minutesText] = normalized.split(":");
  const hours = Number.parseInt(hoursText, 10);
  const minutes = Number.parseInt(minutesText, 10);

  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    return null;
  }

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return (hours * 60) + minutes;
}

function getWeekdayLabel(dateValue) {
  const [yearText, monthText, dayText] = String(dateValue || "").split("-");
  const year = Number.parseInt(yearText, 10);
  const monthIndex = Number.parseInt(monthText, 10) - 1;
  const day = Number.parseInt(dayText, 10);

  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) {
    return "";
  }

  const parsedDate = new Date(year, monthIndex, day);
  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  return WEEKDAY_LABELS[parsedDate.getDay()] || "";
}

function expandDayExpression(dayExpression) {
  const normalized = String(dayExpression || "").trim();
  if (!normalized) {
    return [];
  }

  if (!normalized.includes("-")) {
    return [normalized];
  }

  const [fromDay, toDay] = normalized.split("-").map((value) => value.trim());
  const fromIndex = WEEKDAY_LABELS.indexOf(fromDay);
  const toIndex = WEEKDAY_LABELS.indexOf(toDay);

  if (fromIndex < 0 || toIndex < 0) {
    return [];
  }

  const days = [];
  let cursor = fromIndex;
  while (true) {
    days.push(WEEKDAY_LABELS[cursor]);
    if (cursor === toIndex) {
      break;
    }

    cursor = (cursor + 1) % WEEKDAY_LABELS.length;
  }

  return days;
}

function doctorWorksOnDay(workingHour, weekday) {
  if (workingHour.entryType && workingHour.entryType !== "weekly") {
    return false;
  }

  if (workingHour.enabled === false) {
    return false;
  }

  const dayExpressions = String(workingHour.dayOfWeek || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return dayExpressions.some((expression) => expandDayExpression(expression).includes(weekday));
}

function overlapsWithBreak(appointmentStart, appointmentEnd, breaks) {
  return breaks.some((window) => {
    const [breakStartText, breakEndText] = String(window || "").split("-").map((value) => value.trim());
    const breakStart = parseTimeToMinutes(breakStartText);
    const breakEnd = parseTimeToMinutes(breakEndText);

    if (breakStart === null || breakEnd === null || breakEnd <= breakStart) {
      return false;
    }

    return appointmentStart < breakEnd && appointmentEnd > breakStart;
  });
}

function getExceptionAvailabilityForDate(workingHours, doctorId, date) {
  return workingHours.filter((entry) =>
    entry.doctorId === doctorId
    && entry.entryType === "exception"
    && String(entry.date || "").trim() === String(date || "").trim());
}

function buildAvailabilityContext(input, context) {
  const doctors = Array.isArray(context?.doctors) ? context.doctors : [];
  const services = Array.isArray(context?.services) ? context.services : [];
  const workingHours = Array.isArray(context?.workingHours) ? context.workingHours : [];

  if (doctors.length === 0 || services.length === 0 || workingHours.length === 0) {
    return { doctor: null, service: null, matchingHours: [], weekday: "", reason: "" };
  }

  const doctor = doctors.find((candidate) => candidate.id === input.doctorId && candidate.active !== false);
  if (!doctor) {
    return {
      doctor: null,
      service: null,
      matchingHours: [],
      weekday: "",
      reason: t("validation.chooseValidDoctor"),
    };
  }

  const service = services.find((candidate) => candidate.id === input.serviceId && candidate.active !== false);
  if (!service) {
    return {
      doctor,
      service: null,
      matchingHours: [],
      weekday: "",
      reason: t("validation.chooseValidService"),
    };
  }

  const weekday = getWeekdayLabel(input.date);
  if (!weekday) {
    return {
      doctor,
      service,
      matchingHours: [],
      weekday: "",
      reason: t("validation.chooseValidDate"),
    };
  }

  const exceptionEntries = getExceptionAvailabilityForDate(workingHours, doctor.id, input.date);
  if (exceptionEntries.some((entry) => String(entry.availability || "").trim() === "closed")) {
    return {
      doctor,
      service,
      matchingHours: [],
      weekday,
      reason: t("validation.doctorUnavailable"),
    };
  }

  const matchingHours = exceptionEntries.length > 0
    ? exceptionEntries.filter((entry) => String(entry.availability || "").trim() !== "closed")
    : workingHours.filter((entry) => entry.doctorId === doctor.id && doctorWorksOnDay(entry, weekday));

  if (matchingHours.length === 0) {
    return {
      doctor,
      service,
      matchingHours: [],
      weekday,
      reason: t("validation.doctorUnavailable"),
    };
  }

  return {
    doctor,
    service,
    matchingHours,
    weekday,
    reason: "",
  };
}

function createTimeLabel(minutes) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mins = String(minutes % 60).padStart(2, "0");
  return `${hours}:${mins}`;
}

export function listAvailableAppointmentTimes(input, context = {}, options = {}) {
  const normalizedInput = {
    doctorId: String(input?.doctorId || "").trim(),
    serviceId: String(input?.serviceId || "").trim(),
    date: normalizeDateInput(input?.date),
  };
  const availability = buildAvailabilityContext(normalizedInput, context);
  if (!availability.doctor || !availability.service || !availability.matchingHours.length) {
    return {
      slots: [],
      reason: availability.reason,
    };
  }

  const serviceDuration = Number(availability.service.durationMinutes || 0);
  if (serviceDuration <= 0) {
    return {
      slots: [],
      reason: t("validation.missingDuration"),
    };
  }

  const minimumLeadHours = Number(options.minimumLeadHours || 0);
  const intervalMinutes = Number(options.intervalMinutes || DEFAULT_SLOT_INTERVAL_MINUTES);
  const safeIntervalMinutes = Number.isFinite(intervalMinutes) && intervalMinutes > 0
    ? intervalMinutes
    : DEFAULT_SLOT_INTERVAL_MINUTES;

  const uniqueSlots = new Set();
  availability.matchingHours.forEach((entry) => {
    const shiftStart = parseTimeToMinutes(entry.startTime);
    const shiftEnd = parseTimeToMinutes(entry.endTime);
    if (shiftStart === null || shiftEnd === null || shiftEnd <= shiftStart) {
      return;
    }

    for (let slotStart = shiftStart; slotStart + serviceDuration <= shiftEnd; slotStart += safeIntervalMinutes) {
      const slotEnd = slotStart + serviceDuration;
      if (overlapsWithBreak(slotStart, slotEnd, entry.breaks || [])) {
        continue;
      }

      const slotLabel = createTimeLabel(slotStart);
      if (!isAtLeastHoursAway(normalizedInput.date, slotLabel, minimumLeadHours)) {
        continue;
      }

      uniqueSlots.add(slotLabel);
    }
  });

  const slots = Array.from(uniqueSlots).sort();
  if (slots.length > 0) {
    return { slots, reason: "" };
  }

  return {
    slots,
    reason: minimumLeadHours > 0
      ? t("validation.noBookableLead")
      : t("validation.noBookable"),
  };
}

function validateDoctorAvailability(input, errors, context) {
  const availability = buildAvailabilityContext(input, context);
  if (!availability.doctor || !availability.service) {
    return;
  }

  if (!input.doctorId || !input.serviceId || !input.date || !input.time) {
    return;
  }

  if (availability.reason && !availability.matchingHours.length) {
    errors.date = errors.date || availability.reason;
    return;
  }

  const appointmentStart = parseTimeToMinutes(input.time);
  const serviceDuration = Number(availability.service.durationMinutes || 0);
  if (appointmentStart === null || serviceDuration <= 0) {
    return;
  }

  const appointmentEnd = appointmentStart + serviceDuration;
  const canFitInAnyShift = availability.matchingHours.some((entry) => {
    const shiftStart = parseTimeToMinutes(entry.startTime);
    const shiftEnd = parseTimeToMinutes(entry.endTime);
    if (shiftStart === null || shiftEnd === null || shiftEnd <= shiftStart) {
      return false;
    }

    const insideShift = appointmentStart >= shiftStart && appointmentEnd <= shiftEnd;
    if (!insideShift) {
      return false;
    }

    return !overlapsWithBreak(appointmentStart, appointmentEnd, entry.breaks || []);
  });

  if (!canFitInAnyShift) {
    errors.time = errors.time || t("validation.outsideAvailability");
  }
}

export function validateAppointmentInput(input, context = {}) {
  const errors = {};

  if (!input.patientName || input.patientName.trim().length < 2) {
    errors.patientName = t("validation.validPatientName");
  }

  if (!input.patientContact || input.patientContact.trim().length < 5) {
    errors.patientContact = t("validation.validPatientContact");
  }

  if (!input.serviceId) {
    errors.serviceId = t("validation.chooseService");
  }

  if (!input.doctorId) {
    errors.doctorId = t("validation.chooseDoctor");
  }

  const normalizedDate = normalizeDateInput(input.date);
  if (!normalizedDate || !isFutureOrToday(normalizedDate)) {
    errors.date = t("validation.chooseFutureDate");
  }

  const normalizedTime = normalizeTimeInput(input.time);
  if (!normalizedTime) {
    errors.time = t("validation.chooseTime");
  }

  if (String(input.website || "").trim().length > 0) {
    errors.humanCheck = t("validation.retrySubmission");
  }

  if (String(input.humanCheck || "").trim() !== HUMAN_CHECK_EXPECTED_ANSWER) {
    errors.humanCheck = t("validation.humanCheckFailed");
  }

  if (input.consentAccepted !== true) {
    errors.consentAccepted = t("validation.consentRequired");
  }

  if (!errors.date && !errors.time && !errors.doctorId && !errors.serviceId) {
    validateDoctorAvailability(input, errors, context);
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
