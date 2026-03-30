export function normalizeDateInput(value) {
  return String(value || "").trim();
}

export function normalizeTimeInput(value) {
  return String(value || "").trim().slice(0, 5);
}

export function buildAppointmentSlotKey(doctorId, date, time) {
  return [doctorId, normalizeDateInput(date), normalizeTimeInput(time)].join("|");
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
