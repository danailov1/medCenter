import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchAppointmentsMock, createAppointmentMock } = vi.hoisted(() => ({
  fetchAppointmentsMock: vi.fn(),
  createAppointmentMock: vi.fn(),
}));

vi.mock("../../src/features/appointments/repository.js", () => ({
  fetchAppointments: fetchAppointmentsMock,
  createAppointment: createAppointmentMock,
}));

import {
  APPOINTMENT_CONFLICT_ERROR_CODE,
  APPOINTMENT_RATE_LIMIT_ERROR_CODE,
} from "../../src/firebase/appointments-adapter.js";
import { submitAppointment } from "../../src/features/appointments/service.js";

function createValidAppointmentInput() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return {
    patientName: "Alice A",
    patientContact: "alice@example.com",
    doctorId: "doc-petrov",
    serviceId: "srv-cardiology-consult",
    date: tomorrow,
    time: "11:00",
    humanCheck: "8",
    website: "",
    consentAccepted: true,
  };
}

describe("submitAppointment repository error mapping", () => {
  beforeEach(() => {
    fetchAppointmentsMock.mockReset();
    createAppointmentMock.mockReset();
    fetchAppointmentsMock.mockResolvedValue([]);
  });

  it("returns conflict feedback when repository reports an occupied slot", async () => {
    const conflictError = new Error("conflict");
    conflictError.code = APPOINTMENT_CONFLICT_ERROR_CODE;
    createAppointmentMock.mockRejectedValue(conflictError);

    const result = await submitAppointment(createValidAppointmentInput());

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("conflict");
    expect(result.errors.time).toContain("occupied");
  });

  it("returns generic feedback for unexpected repository failures", async () => {
    createAppointmentMock.mockRejectedValue(new Error("network down"));

    const result = await submitAppointment(createValidAppointmentInput());

    expect(result.isSuccess).toBe(false);
    expect(result.errors).toEqual({});
    expect(result.message).toContain("could not submit");
  });

  it("returns rate-limit feedback when repository throttles requests", async () => {
    const rateLimitError = new Error("rate-limit");
    rateLimitError.code = APPOINTMENT_RATE_LIMIT_ERROR_CODE;
    createAppointmentMock.mockRejectedValue(rateLimitError);

    const result = await submitAppointment(createValidAppointmentInput());

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("rate limit");
    expect(result.errors.patientContact).toContain("two minutes");
  });
});
