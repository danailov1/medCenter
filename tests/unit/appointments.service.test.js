import { beforeEach, describe, expect, it, vi } from "vitest";

const repositoryMocks = vi.hoisted(() => ({
  acceptAppointmentProposalMock: vi.fn(),
  createAppointmentMock: vi.fn(),
  declineAppointmentProposalMock: vi.fn(),
  fetchAppointmentsForScopeMock: vi.fn(),
  proposeAppointmentRescheduleMock: vi.fn(),
  updateAppointmentStatusMock: vi.fn(),
  cancelAppointmentMock: vi.fn(),
  rescheduleAppointmentMock: vi.fn(),
  fetchAppointmentsMock: vi.fn(),
}));

const authStateMock = vi.hoisted(() => ({
  getAuthStateMock: vi.fn(() => ({
    status: "authenticated",
    isAuthenticated: true,
    role: "patient",
    uid: "patient-1",
    doctorId: "",
    displayName: "Alice A",
    fullName: "Alice A",
    email: "alice@example.com",
    phone: "+359888000111",
    patientContact: "+359888000111",
  })),
}));

const catalogMocks = vi.hoisted(() => ({
  fetchDoctorsMock: vi.fn(),
  fetchWorkingHoursMock: vi.fn(),
  fetchServicesMock: vi.fn(),
  fetchAllServicesMock: vi.fn(),
}));

const configMocks = vi.hoisted(() => ({
  fetchClinicConfigMock: vi.fn(),
}));

vi.mock("../../src/features/appointments/repository.js", () => ({
  acceptAppointmentProposal: repositoryMocks.acceptAppointmentProposalMock,
  createAppointment: repositoryMocks.createAppointmentMock,
  declineAppointmentProposal: repositoryMocks.declineAppointmentProposalMock,
  fetchAppointmentsForScope: repositoryMocks.fetchAppointmentsForScopeMock,
  proposeAppointmentReschedule: repositoryMocks.proposeAppointmentRescheduleMock,
  updateAppointmentStatus: repositoryMocks.updateAppointmentStatusMock,
  cancelAppointment: repositoryMocks.cancelAppointmentMock,
  rescheduleAppointment: repositoryMocks.rescheduleAppointmentMock,
  fetchAppointments: repositoryMocks.fetchAppointmentsMock,
}));

vi.mock("../../src/features/auth/service.js", () => ({
  getAuthState: authStateMock.getAuthStateMock,
}));

vi.mock("../../src/features/auth/repository.js", () => ({
  fetchClinicConfig: configMocks.fetchClinicConfigMock,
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

import {
  acceptAppointmentProposalRequest,
  approveAppointmentRequest,
  cancelAppointmentRequest,
  declineAppointmentProposalRequest,
  loadAppointmentHistory,
  rescheduleAppointmentRequest,
  submitAppointment,
} from "../../src/features/appointments/service.js";

const APPOINTMENT_ACCESS_DENIED_ERROR_CODE = "APPOINTMENT_ACCESS_DENIED";
const APPOINTMENT_CONFLICT_ERROR_CODE = "APPOINTMENT_CONFLICT";
const APPOINTMENT_INVALID_STATE_ERROR_CODE = "APPOINTMENT_INVALID_STATE";
const APPOINTMENT_NOT_FOUND_ERROR_CODE = "APPOINTMENT_NOT_FOUND";
const APPOINTMENT_RATE_LIMIT_ERROR_CODE = "APPOINTMENT_RATE_LIMIT";

function futureDate(daysAhead = 2) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + daysAhead);

  while ([0, 6].includes(date.getDay())) {
    date.setDate(date.getDate() + 1);
  }

  return date.toISOString().slice(0, 10);
}

function createValidAppointmentInput() {
  return {
    patientName: "Alice A",
    patientContact: "alice@example.com",
    doctorId: "doc-petrov",
    serviceId: "srv-cardiology-consult",
    date: futureDate(),
    time: "11:00",
  };
}

function baseCatalogContext() {
  return {
    doctors: [
      {
        id: "doc-petrov",
        doctorId: "doc-petrov",
        fullName: "Dr. Ivan Petrov",
        specialties: ["Cardiology"],
        active: true,
        dailyCapacity: 12,
      },
    ],
    services: [
      {
        id: "srv-cardiology-consult",
        name: "Cardiology Consultation",
        durationMinutes: 30,
        active: true,
      },
    ],
    workingHours: [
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
    ],
  };
}

describe("appointments service", () => {
  beforeEach(() => {
    Object.values(repositoryMocks).forEach((mockFn) => mockFn.mockReset());
    authStateMock.getAuthStateMock.mockReset();
    catalogMocks.fetchDoctorsMock.mockReset();
    catalogMocks.fetchWorkingHoursMock.mockReset();
    catalogMocks.fetchServicesMock.mockReset();
    catalogMocks.fetchAllServicesMock.mockReset();
    configMocks.fetchClinicConfigMock.mockReset();

    authStateMock.getAuthStateMock.mockReturnValue({
      status: "authenticated",
      isAuthenticated: true,
      role: "patient",
      uid: "patient-1",
      doctorId: "",
      displayName: "Alice A",
      fullName: "Alice A",
      email: "alice@example.com",
      phone: "+359888000111",
      patientContact: "+359888000111",
    });

    const catalog = baseCatalogContext();
    catalogMocks.fetchDoctorsMock.mockResolvedValue(catalog.doctors);
    catalogMocks.fetchWorkingHoursMock.mockResolvedValue(catalog.workingHours);
    catalogMocks.fetchServicesMock.mockResolvedValue(catalog.services);
    catalogMocks.fetchAllServicesMock.mockResolvedValue(catalog.services);
    configMocks.fetchClinicConfigMock.mockResolvedValue({
      bookingLeadHours: 0,
      cancellationWindowHours: 0,
      guestBookingEnabled: false,
    });
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([]);
    repositoryMocks.fetchAppointmentsMock.mockResolvedValue([]);
  });

  it("requires patient auth before booking", async () => {
    authStateMock.getAuthStateMock.mockReturnValue({
      status: "anonymous",
      isAuthenticated: false,
      role: "public",
      uid: "",
      doctorId: "",
      displayName: "Visitor",
      fullName: "",
      email: "",
      phone: "",
      patientContact: "",
    });

    const result = await submitAppointment(createValidAppointmentInput());

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("Register or sign in as a patient");
  });

  it("maps repository conflict to field error", async () => {
    const conflictError = new Error("conflict");
    conflictError.code = APPOINTMENT_CONFLICT_ERROR_CODE;
    repositoryMocks.createAppointmentMock.mockRejectedValue(conflictError);

    const result = await submitAppointment(createValidAppointmentInput());

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("conflict");
    expect(result.errors.time).toContain("occupied");
  });

  it("maps repository rate limit to feedback", async () => {
    const rateLimitError = new Error("rate limit");
    rateLimitError.code = APPOINTMENT_RATE_LIMIT_ERROR_CODE;
    repositoryMocks.createAppointmentMock.mockRejectedValue(rateLimitError);

    const result = await submitAppointment(createValidAppointmentInput());

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("rate limit");
    expect(result.errors.time).toContain("two minutes");
  });

  it("loads appointments for current patient scope", async () => {
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([
      {
        id: "apt-1",
        patientUid: "patient-1",
        patientName: "Alice A",
        patientContact: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: futureDate(3),
        time: "10:00",
        status: "requested",
        createdAt: new Date().toISOString(),
      },
    ]);

    const result = await loadAppointmentHistory();

    expect(result.isSuccess).toBe(true);
    expect(result.appointments).toHaveLength(1);
    expect(repositoryMocks.fetchAppointmentsForScopeMock).toHaveBeenCalledWith({
      role: "patient",
      uid: "patient-1",
      doctorId: "",
    });
  });

  it("returns safe message when cancel target does not belong to scope", async () => {
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([
      {
        id: "apt-1",
        patientUid: "patient-1",
        patientName: "Alice A",
        patientContact: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: futureDate(3),
        time: "10:00",
        status: "requested",
      },
    ]);
    const accessError = new Error("denied");
    accessError.code = APPOINTMENT_ACCESS_DENIED_ERROR_CODE;
    repositoryMocks.cancelAppointmentMock.mockRejectedValue(accessError);

    const result = await cancelAppointmentRequest("apt-1");

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("could not be updated");
  });

  it("maps reschedule conflict to time field error", async () => {
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([
      {
        id: "apt-1",
        patientUid: "patient-1",
        patientName: "Alice A",
        patientContact: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: futureDate(3),
        time: "10:00",
        status: "requested",
      },
    ]);

    const conflictError = new Error("occupied");
    conflictError.code = APPOINTMENT_CONFLICT_ERROR_CODE;
    repositoryMocks.rescheduleAppointmentMock.mockRejectedValue(conflictError);

    const result = await rescheduleAppointmentRequest("apt-1", futureDate(3), "11:30");

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("conflict");
    expect(result.errors.time).toContain("occupied");
  });

  it("blocks reschedule when the chosen slot is unchanged", async () => {
    const existingDate = futureDate(3);
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([
      {
        id: "apt-1",
        patientUid: "patient-1",
        patientName: "Alice A",
        patientContact: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: existingDate,
        time: "10:00",
        status: "approved",
      },
    ]);

    const result = await rescheduleAppointmentRequest("apt-1", existingDate, "10:00");

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("different date or time");
    expect(repositoryMocks.rescheduleAppointmentMock).not.toHaveBeenCalled();
  });

  it("returns not-found message for missing appointment during reschedule", async () => {
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([]);

    const result = await rescheduleAppointmentRequest("apt-missing", futureDate(4), "11:30");

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("could not be found");
  });

  it("lets a doctor propose a new time instead of directly rescheduling the appointment", async () => {
    authStateMock.getAuthStateMock.mockReturnValue({
      status: "authenticated",
      isAuthenticated: true,
      role: "doctor",
      uid: "doctor-user-1",
      doctorId: "doc-petrov",
      displayName: "Dr. Ivan Petrov",
      fullName: "Dr. Ivan Petrov",
      email: "dr.petrov@example.com",
      phone: "",
      patientContact: "dr.petrov@example.com",
    });
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([
      {
        id: "apt-1",
        patientUid: "patient-1",
        patientName: "Alice A",
        patientContact: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: futureDate(3),
        time: "10:00",
        status: "requested",
      },
    ]);
    repositoryMocks.proposeAppointmentRescheduleMock.mockResolvedValue({
      id: "apt-1",
      status: "pending_patient_confirmation",
      proposedDate: futureDate(3),
      proposedTime: "11:30",
    });

    const result = await rescheduleAppointmentRequest("apt-1", futureDate(3), "11:30");

    expect(result.isSuccess).toBe(true);
    expect(result.message).toContain("patient");
    expect(repositoryMocks.proposeAppointmentRescheduleMock).toHaveBeenCalledWith(
      "apt-1",
      {
        role: "doctor",
        uid: "doctor-user-1",
        doctorId: "doc-petrov",
      },
      futureDate(3),
      "11:30",
    );
    expect(repositoryMocks.rescheduleAppointmentMock).not.toHaveBeenCalled();
  });

  it("allows doctors to approve requests", async () => {
    authStateMock.getAuthStateMock.mockReturnValue({
      status: "authenticated",
      isAuthenticated: true,
      role: "doctor",
      uid: "doctor-user-1",
      doctorId: "doc-petrov",
      displayName: "Dr. Ivan Petrov",
      fullName: "Dr. Ivan Petrov",
      email: "dr.petrov@example.com",
      phone: "",
      patientContact: "dr.petrov@example.com",
    });
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([
      {
        id: "apt-1",
        patientUid: "patient-1",
        patientName: "Alice A",
        patientContact: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: futureDate(3),
        time: "10:00",
        status: "requested",
      },
    ]);
    repositoryMocks.updateAppointmentStatusMock.mockResolvedValue({
      id: "apt-1",
      status: "approved",
    });

    const result = await approveAppointmentRequest("apt-1");

    expect(result.isSuccess).toBe(true);
    expect(repositoryMocks.updateAppointmentStatusMock).toHaveBeenCalledWith(
      "apt-1",
      {
        role: "doctor",
        uid: "doctor-user-1",
        doctorId: "doc-petrov",
      },
      "approved",
    );
  });

  it("blocks doctor approval while patient confirmation is pending", async () => {
    authStateMock.getAuthStateMock.mockReturnValue({
      status: "authenticated",
      isAuthenticated: true,
      role: "doctor",
      uid: "doctor-user-1",
      doctorId: "doc-petrov",
      displayName: "Dr. Ivan Petrov",
      fullName: "Dr. Ivan Petrov",
      email: "dr.petrov@example.com",
      phone: "",
      patientContact: "dr.petrov@example.com",
    });
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([
      {
        id: "apt-1",
        patientUid: "patient-1",
        patientName: "Alice A",
        patientContact: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: futureDate(3),
        time: "10:00",
        status: "pending_patient_confirmation",
        proposedDate: futureDate(3),
        proposedTime: "11:30",
      },
    ]);

    const result = await approveAppointmentRequest("apt-1");

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("patient");
    expect(repositoryMocks.updateAppointmentStatusMock).not.toHaveBeenCalled();
  });

  it("lets a patient accept a doctor's suggested time", async () => {
    repositoryMocks.acceptAppointmentProposalMock.mockResolvedValue({
      id: "apt-1",
      status: "requested",
      date: futureDate(3),
      time: "11:30",
    });

    const result = await acceptAppointmentProposalRequest("apt-1");

    expect(result.isSuccess).toBe(true);
    expect(result.message).toContain("accepted");
    expect(repositoryMocks.acceptAppointmentProposalMock).toHaveBeenCalledWith(
      "apt-1",
      {
        role: "patient",
        uid: "patient-1",
        doctorId: "",
      },
    );
  });

  it("returns safe feedback when a patient declines without an active proposal", async () => {
    const invalidStateError = new Error("Invalid state");
    invalidStateError.code = APPOINTMENT_INVALID_STATE_ERROR_CODE;
    repositoryMocks.declineAppointmentProposalMock.mockRejectedValue(invalidStateError);

    const result = await declineAppointmentProposalRequest("apt-1");

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("suggested new time");
  });

  it("maps repository not-found on cancel", async () => {
    repositoryMocks.fetchAppointmentsForScopeMock.mockResolvedValue([
      {
        id: "apt-missing",
        patientUid: "patient-1",
        patientName: "Alice A",
        patientContact: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: futureDate(3),
        time: "10:00",
        status: "requested",
      },
    ]);

    const notFoundError = new Error("missing");
    notFoundError.code = APPOINTMENT_NOT_FOUND_ERROR_CODE;
    repositoryMocks.cancelAppointmentMock.mockRejectedValue(notFoundError);

    const result = await cancelAppointmentRequest("apt-missing");

    expect(result.isSuccess).toBe(false);
    expect(result.message).toContain("could not be updated");
  });
});
