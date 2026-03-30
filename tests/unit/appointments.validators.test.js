import { describe, expect, it } from "vitest";
import { validateAppointmentInput } from "../../src/features/appointments/validators.js";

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
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const result = validateAppointmentInput({
      patientName: "John Doe",
      patientContact: "john@example.com",
      serviceId: "srv-cardiology-consult",
      doctorId: "doc-petrov",
      date: tomorrow,
      time: "10:30",
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    });

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual({});
  });
});
