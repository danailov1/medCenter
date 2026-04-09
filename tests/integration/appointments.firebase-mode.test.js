import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/environment.js", () => ({
  appEnvironment: {
    useFirebase: true,
    firebaseConfig: {},
  },
}));

const adapterMocks = vi.hoisted(() => ({
  createAppointmentInFirebaseMock: vi.fn(),
  fetchAppointmentsFromFirebaseMock: vi.fn(),
  fetchPatientAppointmentsFromFirebaseMock: vi.fn(),
  fetchDoctorAppointmentsFromFirebaseMock: vi.fn(),
}));

const authMocks = vi.hoisted(() => ({
  getAuthStateMock: vi.fn(() => ({
    status: "authenticated",
    isAuthenticated: true,
    role: "patient",
    uid: "patient-1",
    doctorId: "",
    displayName: "Alice A",
    fullName: "Alice A",
    email: "alice@example.com",
    phone: "+359888123456",
    patientContact: "+359888123456",
  })),
}));

const catalogMocks = vi.hoisted(() => ({
  fetchDoctorsMock: vi.fn(),
  fetchWorkingHoursMock: vi.fn(),
  fetchServicesMock: vi.fn(),
  fetchAllServicesMock: vi.fn(),
}));

vi.mock("../../src/firebase/appointments-adapter.js", async () => {
  return {
    APPOINTMENT_ACCESS_DENIED_ERROR_CODE: "APPOINTMENT_ACCESS_DENIED",
    APPOINTMENT_CONFLICT_ERROR_CODE: "APPOINTMENT_CONFLICT",
    APPOINTMENT_NOT_FOUND_ERROR_CODE: "APPOINTMENT_NOT_FOUND",
    APPOINTMENT_RATE_LIMIT_ERROR_CODE: "APPOINTMENT_RATE_LIMIT",
    createAppointmentInFirebase: adapterMocks.createAppointmentInFirebaseMock,
    fetchAppointmentsFromFirebase: adapterMocks.fetchAppointmentsFromFirebaseMock,
    fetchPatientAppointmentsFromFirebase: adapterMocks.fetchPatientAppointmentsFromFirebaseMock,
    fetchDoctorAppointmentsFromFirebase: adapterMocks.fetchDoctorAppointmentsFromFirebaseMock,
  };
});

vi.mock("../../src/features/auth/service.js", () => ({
  getAuthState: authMocks.getAuthStateMock,
}));

vi.mock("../../src/features/auth/repository.js", () => ({
  fetchClinicConfig: vi.fn(async () => ({
    bookingLeadHours: 0,
    cancellationWindowHours: 0,
    guestBookingEnabled: false,
  })),
}));

vi.mock("../../src/features/doctors/repository.js", () => ({
  fetchDoctors: catalogMocks.fetchDoctorsMock,
  fetchWorkingHours: catalogMocks.fetchWorkingHoursMock,
}));

vi.mock("../../src/features/services/repository.js", () => ({
  fetchServices: catalogMocks.fetchServicesMock,
  fetchAllServices: catalogMocks.fetchAllServicesMock,
}));

vi.mock("../../src/services/telemetry.js", () => ({
  trackBookingEvent: vi.fn(),
}));

import { submitAppointment } from "../../src/features/appointments/service.js";

function futureDate(daysAhead = 2) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + daysAhead);

  while ([0, 6].includes(date.getDay())) {
    date.setDate(date.getDate() + 1);
  }

  return date.toISOString().slice(0, 10);
}

function validAppointmentInput() {
  return {
    patientName: "Alice A",
    patientContact: "alice@example.com",
    doctorId: "doc-petrov",
    serviceId: "srv-cardiology-consult",
    date: futureDate(),
    time: "11:00",
  };
}

describe("submitAppointment (firebase mode failure handling)", () => {
  beforeEach(() => {
    Object.values(adapterMocks).forEach((mockFn) => mockFn.mockReset());
    authMocks.getAuthStateMock.mockReset();
    catalogMocks.fetchDoctorsMock.mockReset();
    catalogMocks.fetchWorkingHoursMock.mockReset();
    catalogMocks.fetchServicesMock.mockReset();
    catalogMocks.fetchAllServicesMock.mockReset();

    authMocks.getAuthStateMock.mockReturnValue({
      status: "authenticated",
      isAuthenticated: true,
      role: "patient",
      uid: "patient-1",
      doctorId: "",
      displayName: "Alice A",
      fullName: "Alice A",
      email: "alice@example.com",
      phone: "+359888123456",
      patientContact: "+359888123456",
    });
    catalogMocks.fetchDoctorsMock.mockResolvedValue([
      {
        id: "doc-petrov",
        doctorId: "doc-petrov",
        fullName: "Dr. Ivan Petrov",
        specialties: ["Cardiology"],
        active: true,
      },
    ]);
    catalogMocks.fetchWorkingHoursMock.mockResolvedValue([
      {
        doctorId: "doc-petrov",
        entryType: "weekly",
        dayOfWeek: "Mon",
        startTime: "09:00",
        endTime: "17:00",
        breaks: [],
        enabled: true,
      },
      {
        doctorId: "doc-petrov",
        entryType: "weekly",
        dayOfWeek: "Tue",
        startTime: "09:00",
        endTime: "17:00",
        breaks: [],
        enabled: true,
      },
      {
        doctorId: "doc-petrov",
        entryType: "weekly",
        dayOfWeek: "Wed",
        startTime: "09:00",
        endTime: "17:00",
        breaks: [],
        enabled: true,
      },
      {
        doctorId: "doc-petrov",
        entryType: "weekly",
        dayOfWeek: "Thu",
        startTime: "09:00",
        endTime: "17:00",
        breaks: [],
        enabled: true,
      },
      {
        doctorId: "doc-petrov",
        entryType: "weekly",
        dayOfWeek: "Fri",
        startTime: "09:00",
        endTime: "17:00",
        breaks: [],
        enabled: true,
      },
    ]);
    catalogMocks.fetchServicesMock.mockResolvedValue([
      {
        id: "srv-cardiology-consult",
        durationMinutes: 30,
        active: true,
      },
    ]);
    catalogMocks.fetchAllServicesMock.mockResolvedValue([]);
    adapterMocks.createAppointmentInFirebaseMock.mockResolvedValue({ id: "appt-1" });
  });

  it("returns safe feedback when firebase write is permission denied", async () => {
    const error = new Error("Missing or insufficient permissions.");
    error.code = "permission-denied";
    adapterMocks.createAppointmentInFirebaseMock.mockRejectedValueOnce(error);

    const result = await submitAppointment(validAppointmentInput());

    expect(result.isSuccess).toBe(false);
    expect(result.errors).toEqual({});
    expect(result.message).toBe("We could not submit your appointment. Please try again.");
  });

  it("returns safe feedback when firebase call fails due to network issues", async () => {
    const networkError = new Error("Network request failed.");
    networkError.code = "unavailable";
    adapterMocks.createAppointmentInFirebaseMock.mockRejectedValueOnce(networkError);

    const result = await submitAppointment(validAppointmentInput());

    expect(result.isSuccess).toBe(false);
    expect(result.errors).toEqual({});
    expect(result.message).toBe("We could not submit your appointment. Please try again.");
  });
});
