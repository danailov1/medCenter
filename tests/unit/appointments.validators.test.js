import { describe, expect, it } from "vitest";
import { listAvailableAppointmentTimes, validateAppointmentInput } from "../../src/features/appointments/validators.js";

function nextWeekday(targetDay) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  const daysUntilTarget = (targetDay - date.getDay() + 7) % 7 || 7;
  date.setDate(date.getDate() + daysUntilTarget);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

const mondayDate = nextWeekday(1);
const sundayDate = nextWeekday(0);

const availabilityContext = {
  doctors: [
    {
      id: "doc-petrov",
      doctorId: "doc-petrov",
      fullName: "Dr. Ivan Petrov",
      active: true,
    },
  ],
  services: [
    {
      id: "srv-cardiology-consult",
      durationMinutes: 30,
      active: true,
    },
  ],
  workingHours: [
    {
      doctorId: "doc-petrov",
      entryType: "weekly",
      dayOfWeek: "Mon",
      startTime: "08:30",
      endTime: "16:30",
      breaks: ["12:00-12:30"],
      enabled: true,
    },
    {
      doctorId: "doc-petrov",
      entryType: "weekly",
      dayOfWeek: "Tue",
      startTime: "08:30",
      endTime: "16:30",
      breaks: ["12:00-12:30"],
      enabled: true,
    },
    {
      doctorId: "doc-petrov",
      entryType: "weekly",
      dayOfWeek: "Wed",
      startTime: "08:30",
      endTime: "16:30",
      breaks: ["12:00-12:30"],
      enabled: true,
    },
    {
      doctorId: "doc-petrov",
      entryType: "weekly",
      dayOfWeek: "Thu",
      startTime: "08:30",
      endTime: "16:30",
      breaks: ["12:00-12:30"],
      enabled: true,
    },
    {
      doctorId: "doc-petrov",
      entryType: "weekly",
      dayOfWeek: "Fri",
      startTime: "08:30",
      endTime: "16:30",
      breaks: ["12:00-12:30"],
      enabled: true,
    },
  ],
};

describe("validateAppointmentInput", () => {
  it("returns errors for invalid fields", () => {
    const result = validateAppointmentInput({
      patientName: "",
      patientContact: "",
      serviceId: "",
      doctorId: "",
      date: "2001-01-01",
      time: "",
      humanCheck: "",
      website: "bot-content",
      consentAccepted: false,
    });

    expect(result.isValid).toBe(false);
    expect(result.errors.patientName).toBeTruthy();
    expect(result.errors.patientContact).toBeTruthy();
    expect(result.errors.serviceId).toBeTruthy();
    expect(result.errors.doctorId).toBeTruthy();
    expect(result.errors.date).toBeTruthy();
    expect(result.errors.time).toBeTruthy();
    expect(result.errors.humanCheck).toBeTruthy();
    expect(result.errors.consentAccepted).toBeTruthy();
  });

  it("passes valid input", () => {
    const result = validateAppointmentInput({
      patientName: "John Doe",
      patientContact: "john@example.com",
      serviceId: "srv-cardiology-consult",
      doctorId: "doc-petrov",
      date: mondayDate,
      time: "10:30",
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    }, availabilityContext);

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual({});
  });

  it("rejects bookings outside doctor working day", () => {
    const result = validateAppointmentInput({
      patientName: "John Doe",
      patientContact: "john@example.com",
      serviceId: "srv-cardiology-consult",
      doctorId: "doc-petrov",
      date: sundayDate,
      time: "10:30",
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    }, availabilityContext);

    expect(result.isValid).toBe(false);
    expect(result.errors.date).toContain("not available");
  });

  it("rejects bookings overlapping doctor break window", () => {
    const result = validateAppointmentInput({
      patientName: "John Doe",
      patientContact: "john@example.com",
      serviceId: "srv-cardiology-consult",
      doctorId: "doc-petrov",
      date: mondayDate,
      time: "12:15",
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    }, availabilityContext);

    expect(result.isValid).toBe(false);
    expect(result.errors.time).toContain("outside doctor availability");
  });

  it("lists suggested slots that respect duration and break windows", () => {
    const result = listAvailableAppointmentTimes({
      serviceId: "srv-cardiology-consult",
      doctorId: "doc-petrov",
      date: mondayDate,
    }, availabilityContext);

    expect(result.reason).toBe("");
    expect(result.slots).toContain("11:30");
    expect(result.slots).toContain("12:30");
    expect(result.slots).not.toContain("11:45");
    expect(result.slots).not.toContain("12:00");
  });
});
