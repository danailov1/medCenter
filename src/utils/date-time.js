export function normalizeDateInput(value) {
  return String(value || "").trim();
}

export function normalizeTimeInput(value) {
  return String(value || "").trim().slice(0, 5);
}

export function buildAppointmentSlotKey(doctorId, date, time) {
  return [doctorId, normalizeDateInput(date), normalizeTimeInput(time)].join("|");
}

export function combineDateAndTime(dateValue, timeValue) {
  const normalizedDate = normalizeDateInput(dateValue);
  const normalizedTime = normalizeTimeInput(timeValue) || "00:00";
  if (!normalizedDate) {
    return null;
  }

  const combined = new Date(`${normalizedDate}T${normalizedTime}:00`);
  return Number.isNaN(combined.getTime()) ? null : combined;
}

export function isFutureOrToday(dateValue) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const input = new Date(dateValue);
  if (Number.isNaN(input.getTime())) {
    return false;
  }

  input.setHours(0, 0, 0, 0);
  return input >= today;
}

export function isAtLeastHoursAway(dateValue, timeValue, hours) {
  const combined = combineDateAndTime(dateValue, timeValue);
  if (!(combined instanceof Date)) {
    return false;
  }

  return combined.getTime() - Date.now() >= Number(hours || 0) * 60 * 60 * 1000;
}
