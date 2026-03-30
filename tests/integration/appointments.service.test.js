import { beforeEach, describe, expect, it, vi } from "vitest";
import { submitAppointment } from "../../src/features/appointments/service.js";

function createStorageMock() {
  const store = new Map();
  return {
    getItem: (key) => store.get(key) || null,
    setItem: (key, value) => store.set(key, value),
    clear: () => store.clear(),
  };
}

describe("submitAppointment", () => {
  beforeEach(() => {
    const storage = createStorageMock();
    vi.stubGlobal("localStorage", storage);
  });

  it("prevents booking conflict for same doctor, date, and time", async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const first = await submitAppointment({
      patientName: "Alice A",
      patientContact: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: tomorrow,
      time: "11:00",
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    });

    const second = await submitAppointment({
      patientName: "Bob B",
      patientContact: "bob@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: tomorrow,
      time: "11:00",
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    });

    expect(first.isSuccess).toBe(true);
    expect(second.isSuccess).toBe(false);
    expect(second.message).toContain("conflict");
  });

  it("rate-limits repeated booking attempts for the same contact", async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const first = await submitAppointment({
      patientName: "Alice A",
      patientContact: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: tomorrow,
      time: "11:00",
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    });

    const second = await submitAppointment({
      patientName: "Alice A",
      patientContact: "alice@example.com",
      doctorId: "doc-ivanova",
      serviceId: "srv-dermatology-check",
      date: tomorrow,
      time: "12:00",
      humanCheck: "8",
      website: "",
      consentAccepted: true,
    });

    expect(first.isSuccess).toBe(true);
    expect(second.isSuccess).toBe(false);
    expect(second.message).toContain("rate limit");
  });
});
