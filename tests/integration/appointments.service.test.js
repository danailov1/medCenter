import { beforeEach, describe, expect, it, vi } from "vitest";

const authRuntime = vi.hoisted(() => ({
  currentUser: null,
  listeners: new Set(),
  credentialsByEmail: new Map(),
  profileByUid: new Map(),
}));

const dataRuntime = vi.hoisted(() => ({
  userRecords: new Map(),
  appointments: new Map(),
  clinicConfig: {
    id: "default",
    clinicName: "MediCore Center",
    urgentLine: "+359 888 123 456",
    receptionHoursLabel: "Mon-Fri, 08:00-18:30",
    guestBookingEnabled: false,
    bookingLeadHours: 0,
    cancellationWindowHours: 0,
    averageResponseTime: "Same-day confirmation",
  },
  doctors: [],
  workingHours: [],
  services: [],
  rateLimits: new Map(),
}));

const mainAuth = {
  kind: "main",
  get currentUser() {
    return authRuntime.currentUser;
  },
};

function clone(value) {
  return value ? JSON.parse(JSON.stringify(value)) : value;
}

function emitAuthState() {
  authRuntime.listeners.forEach((listener) => listener(authRuntime.currentUser));
}

function createAuthError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function appointmentSlotKey(appointment) {
  return `${appointment.doctorId}|${appointment.date}|${appointment.time}`;
}

function appointmentReservedSlotKeys(appointment) {
  const slotKeys = [appointmentSlotKey(appointment)];
  if (appointment.proposedDate && appointment.proposedTime) {
    slotKeys.push(`${appointment.doctorId}|${appointment.proposedDate}|${appointment.proposedTime}`);
  }

  return slotKeys;
}

function scopeCanManage(scope, appointment) {
  if (!scope || !appointment) {
    return false;
  }

  if (scope.role === "super_admin") {
    return true;
  }

  if (scope.role === "doctor") {
    return scope.doctorId && scope.doctorId === appointment.doctorId;
  }

  if (scope.role === "patient") {
    return scope.uid && scope.uid === appointment.patientUid;
  }

  return false;
}

vi.mock("firebase/app", () => ({
  initializeApp: vi.fn(() => ({})),
  deleteApp: vi.fn(async () => {}),
}));

vi.mock("firebase/auth", () => ({
  connectAuthEmulator: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(async (auth, email, password) => {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (authRuntime.credentialsByEmail.has(normalizedEmail)) {
      throw createAuthError("auth/email-already-in-use", "Email already in use.");
    }

    const uid = `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const user = {
      uid,
      email: normalizedEmail,
      displayName: "",
    };

    authRuntime.credentialsByEmail.set(normalizedEmail, {
      uid,
      password: String(password || ""),
    });
    authRuntime.profileByUid.set(uid, user);

    if (auth?.kind === "main") {
      authRuntime.currentUser = user;
      emitAuthState();
    }

    return { user };
  }),
  inMemoryPersistence: {},
  initializeAuth: vi.fn(() => ({
    kind: "isolated",
    currentUser: null,
  })),
  onAuthStateChanged: vi.fn((_auth, listener) => {
    authRuntime.listeners.add(listener);
    listener(authRuntime.currentUser);
    return () => {
      authRuntime.listeners.delete(listener);
    };
  }),
  signInWithEmailAndPassword: vi.fn(async (auth, email, password) => {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const record = authRuntime.credentialsByEmail.get(normalizedEmail);
    if (!record || record.password !== String(password || "")) {
      throw createAuthError("auth/invalid-credential", "Invalid credential.");
    }

    const user = authRuntime.profileByUid.get(record.uid);
    if (auth?.kind === "main") {
      authRuntime.currentUser = user;
      emitAuthState();
    } else if (auth) {
      auth.currentUser = user;
    }

    return { user };
  }),
  signOut: vi.fn(async (auth) => {
    if (auth?.kind === "main") {
      authRuntime.currentUser = null;
      emitAuthState();
    } else if (auth) {
      auth.currentUser = null;
    }
  }),
  updateProfile: vi.fn(async (user, profile) => {
    if (!user) {
      return;
    }

    user.displayName = String(profile?.displayName || user.displayName || "");
    authRuntime.profileByUid.set(user.uid, user);
  }),
}));

vi.mock("../../src/firebase/client.js", () => ({
  getFirebaseAuth: () => mainAuth,
  getFirestoreDb: () => ({}),
}));

vi.mock("../../src/features/auth/repository.js", () => ({
  fetchUserRecord: vi.fn(async (uid) => clone(dataRuntime.userRecords.get(String(uid || "").trim()) || null)),
  listUserRecords: vi.fn(async () => Array.from(dataRuntime.userRecords.values()).map((value) => clone(value))),
  saveUserRecord: vi.fn(async (uid, input) => {
    const normalizedUid = String(uid || input?.uid || "").trim();
    const nextRecord = {
      ...(dataRuntime.userRecords.get(normalizedUid) || {}),
      ...clone(input),
      uid: normalizedUid,
    };
    dataRuntime.userRecords.set(normalizedUid, nextRecord);
    return clone(nextRecord);
  }),
  listStaffRecords: vi.fn(async () =>
    Array.from(dataRuntime.userRecords.values())
      .filter((user) => user.role === "doctor" || user.role === "super_admin")
      .map((value) => clone(value))),
  recordRoleAuditLog: vi.fn(async (entry) => clone(entry)),
  fetchRoleAuditLogs: vi.fn(async () => []),
  fetchClinicConfig: vi.fn(async () => clone(dataRuntime.clinicConfig)),
  saveClinicConfig: vi.fn(async (config) => {
    dataRuntime.clinicConfig = {
      ...dataRuntime.clinicConfig,
      ...clone(config),
    };
    return clone(dataRuntime.clinicConfig);
  }),
}));

vi.mock("../../src/features/doctors/repository.js", () => ({
  fetchDoctors: vi.fn(async (options = {}) => {
    const doctors = dataRuntime.doctors.map((doctor) => clone(doctor));
    return options.includeInactive ? doctors : doctors.filter((doctor) => doctor.active !== false);
  }),
  fetchWorkingHours: vi.fn(async (options = {}) => {
    const doctorId = String(options.doctorId || "").trim();
    const entries = dataRuntime.workingHours.map((entry) => clone(entry));
    return doctorId ? entries.filter((entry) => entry.doctorId === doctorId) : entries;
  }),
  saveDoctorProfile: vi.fn(async (profile) => {
    const normalized = clone(profile);
    const existingIndex = dataRuntime.doctors.findIndex((doctor) => doctor.doctorId === normalized.doctorId);
    if (existingIndex >= 0) {
      dataRuntime.doctors[existingIndex] = {
        ...dataRuntime.doctors[existingIndex],
        ...normalized,
      };
    } else {
      dataRuntime.doctors.push(normalized);
    }

    return clone(normalized);
  }),
}));

vi.mock("../../src/features/services/repository.js", () => ({
  fetchServices: vi.fn(async (category) => {
    const services = dataRuntime.services.filter((service) => service.active !== false);
    if (!category || category === "all") {
      return services.map((service) => clone(service));
    }

    return services.filter((service) => service.category === category).map((service) => clone(service));
  }),
  fetchAllServices: vi.fn(async () => dataRuntime.services.map((service) => clone(service))),
  saveService: vi.fn(async (service) => clone(service)),
}));

vi.mock("../../src/features/appointments/repository.js", () => ({
  fetchAppointments: vi.fn(async () =>
    Array.from(dataRuntime.appointments.values())
      .map((appointment) => clone(appointment))
      .sort((first, second) => String(second.createdAt || "").localeCompare(String(first.createdAt || "")))),
  fetchAppointmentsForScope: vi.fn(async (scope) => {
    const appointments = Array.from(dataRuntime.appointments.values());
    if (scope.role === "patient") {
      return appointments.filter((appointment) => appointment.patientUid === scope.uid).map((value) => clone(value));
    }

    if (scope.role === "doctor") {
      return appointments.filter((appointment) => appointment.doctorId === scope.doctorId).map((value) => clone(value));
    }

    if (scope.role === "super_admin") {
      return appointments.map((value) => clone(value));
    }

    return [];
  }),
  createAppointment: vi.fn(async (appointment) => {
    const rateLimitKey = String(appointment.patientUid || "").trim();
    const nextAllowedAt = Number(dataRuntime.rateLimits.get(rateLimitKey) || 0);
    if (nextAllowedAt > Date.now()) {
      const error = new Error("Rate limit.");
      error.code = "APPOINTMENT_RATE_LIMIT";
      throw error;
    }

    const slotIsTaken = Array.from(dataRuntime.appointments.values()).some((existingAppointment) =>
      appointmentSlotKey(existingAppointment) === appointmentSlotKey(appointment)
      && existingAppointment.status !== "canceled"
      && existingAppointment.status !== "rejected");
    if (slotIsTaken) {
      const error = new Error("Conflict.");
      error.code = "APPOINTMENT_CONFLICT";
      throw error;
    }

    const id = `apt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nextAppointment = {
      ...clone(appointment),
      id,
      createdAt: appointment.createdAt || new Date().toISOString(),
      updatedAt: appointment.updatedAt || new Date().toISOString(),
      proposedDate: "",
      proposedTime: "",
      proposedByRole: "",
      proposedAt: "",
    };
    dataRuntime.appointments.set(id, nextAppointment);
    dataRuntime.rateLimits.set(rateLimitKey, Date.now() + 2 * 60 * 1000);
    return clone(nextAppointment);
  }),
  cancelAppointment: vi.fn(async (appointmentId, scope) => {
    const appointment = dataRuntime.appointments.get(String(appointmentId || "").trim());
    if (!appointment || !scopeCanManage(scope, appointment)) {
      const error = new Error("Not found.");
      error.code = "APPOINTMENT_NOT_FOUND";
      throw error;
    }

    appointment.status = "canceled";
    appointment.proposedDate = "";
    appointment.proposedTime = "";
    appointment.proposedByRole = "";
    appointment.proposedAt = "";
    appointment.updatedAt = new Date().toISOString();
    return clone(appointment);
  }),
  rescheduleAppointment: vi.fn(async (appointmentId, scope, date, time) => {
    const appointment = dataRuntime.appointments.get(String(appointmentId || "").trim());
    if (!appointment || !scopeCanManage(scope, appointment)) {
      const error = new Error("Not found.");
      error.code = "APPOINTMENT_NOT_FOUND";
      throw error;
    }

    const slotIsTaken = Array.from(dataRuntime.appointments.values()).some((existingAppointment) =>
      existingAppointment.id !== appointment.id
      && existingAppointment.status !== "canceled"
      && existingAppointment.status !== "rejected"
      && appointmentReservedSlotKeys(existingAppointment).includes(`${appointment.doctorId}|${date}|${time}`));
    if (slotIsTaken) {
      const error = new Error("Conflict.");
      error.code = "APPOINTMENT_CONFLICT";
      throw error;
    }

    appointment.date = date;
    appointment.time = time;
    appointment.status = "requested";
    appointment.proposedDate = "";
    appointment.proposedTime = "";
    appointment.proposedByRole = "";
    appointment.proposedAt = "";
    appointment.updatedAt = new Date().toISOString();
    return clone(appointment);
  }),
  proposeAppointmentReschedule: vi.fn(async (appointmentId, scope, date, time) => {
    const appointment = dataRuntime.appointments.get(String(appointmentId || "").trim());
    if (!appointment || !scopeCanManage(scope, appointment)) {
      const error = new Error("Not found.");
      error.code = "APPOINTMENT_NOT_FOUND";
      throw error;
    }

    if (!["requested", "pending_patient_confirmation"].includes(appointment.status)) {
      const error = new Error("Invalid state.");
      error.code = "APPOINTMENT_INVALID_STATE";
      throw error;
    }

    const nextSlotKey = `${appointment.doctorId}|${date}|${time}`;
    if (nextSlotKey === appointmentSlotKey(appointment)) {
      const error = new Error("Invalid state.");
      error.code = "APPOINTMENT_INVALID_STATE";
      throw error;
    }

    const slotIsTaken = Array.from(dataRuntime.appointments.values()).some((existingAppointment) =>
      existingAppointment.id !== appointment.id
      && existingAppointment.status !== "canceled"
      && existingAppointment.status !== "rejected"
      && appointmentReservedSlotKeys(existingAppointment).includes(nextSlotKey));
    if (slotIsTaken) {
      const error = new Error("Conflict.");
      error.code = "APPOINTMENT_CONFLICT";
      throw error;
    }

    appointment.status = "pending_patient_confirmation";
    appointment.proposedDate = date;
    appointment.proposedTime = time;
    appointment.proposedByRole = scope.role;
    appointment.proposedAt = new Date().toISOString();
    appointment.updatedAt = new Date().toISOString();
    return clone(appointment);
  }),
  acceptAppointmentProposal: vi.fn(async (appointmentId, scope) => {
    const appointment = dataRuntime.appointments.get(String(appointmentId || "").trim());
    if (!appointment || !scopeCanManage(scope, appointment)) {
      const error = new Error("Not found.");
      error.code = "APPOINTMENT_NOT_FOUND";
      throw error;
    }

    if (appointment.status !== "pending_patient_confirmation" || !appointment.proposedDate || !appointment.proposedTime) {
      const error = new Error("Invalid state.");
      error.code = "APPOINTMENT_INVALID_STATE";
      throw error;
    }

    appointment.date = appointment.proposedDate;
    appointment.time = appointment.proposedTime;
    appointment.status = "requested";
    appointment.proposedDate = "";
    appointment.proposedTime = "";
    appointment.proposedByRole = "";
    appointment.proposedAt = "";
    appointment.updatedAt = new Date().toISOString();
    return clone(appointment);
  }),
  declineAppointmentProposal: vi.fn(async (appointmentId, scope) => {
    const appointment = dataRuntime.appointments.get(String(appointmentId || "").trim());
    if (!appointment || !scopeCanManage(scope, appointment)) {
      const error = new Error("Not found.");
      error.code = "APPOINTMENT_NOT_FOUND";
      throw error;
    }

    if (appointment.status !== "pending_patient_confirmation" || !appointment.proposedDate || !appointment.proposedTime) {
      const error = new Error("Invalid state.");
      error.code = "APPOINTMENT_INVALID_STATE";
      throw error;
    }

    appointment.status = "requested";
    appointment.proposedDate = "";
    appointment.proposedTime = "";
    appointment.proposedByRole = "";
    appointment.proposedAt = "";
    appointment.updatedAt = new Date().toISOString();
    return clone(appointment);
  }),
  updateAppointmentStatus: vi.fn(async (appointmentId, scope, status) => {
    const appointment = dataRuntime.appointments.get(String(appointmentId || "").trim());
    if (!appointment || !scopeCanManage(scope, appointment)) {
      const error = new Error("Not found.");
      error.code = "APPOINTMENT_NOT_FOUND";
      throw error;
    }

    if (status === "approved" && appointment.status === "pending_patient_confirmation") {
      const error = new Error("Invalid state.");
      error.code = "APPOINTMENT_INVALID_STATE";
      throw error;
    }

    appointment.status = status;
    if (status === "rejected" || status === "canceled") {
      appointment.proposedDate = "";
      appointment.proposedTime = "";
      appointment.proposedByRole = "";
      appointment.proposedAt = "";
    }
    appointment.updatedAt = new Date().toISOString();
    return clone(appointment);
  }),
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
import {
  registerPatient,
  signInWithCredentials,
  signOutCurrentUser,
} from "../../src/features/auth/service.js";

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

function seedBaseData() {
  dataRuntime.userRecords.clear();
  dataRuntime.appointments.clear();
  dataRuntime.rateLimits.clear();
  dataRuntime.services = [
    {
      id: "srv-cardiology-consult",
      name: "Cardiology Consultation",
      category: "Cardiology",
      durationMinutes: 30,
      description: "Assessment",
      active: true,
    },
    {
      id: "srv-pediatrics-checkup",
      name: "Pediatrics Checkup",
      category: "Pediatrics",
      durationMinutes: 25,
      description: "Checkup",
      active: true,
    },
  ];
  dataRuntime.doctors = [
    {
      id: "doc-petrov",
      doctorId: "doc-petrov",
      uid: "seed-doctor-petrov",
      fullName: "Dr. Ivan Petrov",
      specialties: ["Cardiology"],
      bio: "Cardiology specialist",
      active: true,
      dailyCapacity: 12,
    },
    {
      id: "doc-georgieva",
      doctorId: "doc-georgieva",
      uid: "seed-doctor-georgieva",
      fullName: "Dr. Elena Georgieva",
      specialties: ["Pediatrics"],
      bio: "Pediatrics specialist",
      active: true,
      dailyCapacity: 12,
    },
  ];
  dataRuntime.workingHours = [
    {
      id: "doc-petrov--weekly--Mon",
      doctorId: "doc-petrov",
      entryType: "weekly",
      dayOfWeek: "Mon",
      startTime: "09:00",
      endTime: "17:00",
      breaks: [],
      enabled: true,
      availability: "open",
    },
    {
      id: "doc-petrov--weekly--Tue",
      doctorId: "doc-petrov",
      entryType: "weekly",
      dayOfWeek: "Tue",
      startTime: "09:00",
      endTime: "17:00",
      breaks: [],
      enabled: true,
      availability: "open",
    },
    {
      id: "doc-georgieva--weekly--Tue",
      doctorId: "doc-georgieva",
      entryType: "weekly",
      dayOfWeek: "Tue",
      startTime: "09:00",
      endTime: "17:00",
      breaks: [],
      enabled: true,
      availability: "open",
    },
  ];

  const doctorUser = {
    uid: "seed-doctor-petrov",
    role: "doctor",
    status: "active",
    email: "ivan.petrov@medicore.center",
    fullName: "Dr. Ivan Petrov",
    phone: "+359888101101",
    doctorId: "doc-petrov",
    consentToReminders: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastLoginAt: "",
  };
  const doctorAuthProfile = {
    uid: doctorUser.uid,
    email: doctorUser.email,
    displayName: doctorUser.fullName,
  };

  dataRuntime.userRecords.set(doctorUser.uid, doctorUser);
  authRuntime.credentialsByEmail.set(doctorUser.email, {
    uid: doctorUser.uid,
    password: "Doctor123!",
  });
  authRuntime.profileByUid.set(doctorUser.uid, doctorAuthProfile);
}

async function registerPatientAccount(email, fullName = "Alice A") {
  return registerPatient({
    fullName,
    email,
    password: "Patient123!",
    phone: "+359888123456",
  });
}

async function createBooking(overrides = {}) {
  return submitAppointment({
    patientName: overrides.patientName || "Alice A",
    patientContact: overrides.patientContact || "alice@example.com",
    doctorId: overrides.doctorId || "doc-petrov",
    serviceId: overrides.serviceId || "srv-cardiology-consult",
    date: overrides.date || mondayDate,
    time: overrides.time || "10:00",
  });
}

describe("appointments service integration (firebase-only role model)", () => {
  beforeEach(() => {
    authRuntime.currentUser = null;
    authRuntime.listeners.clear();
    authRuntime.credentialsByEmail.clear();
    authRuntime.profileByUid.clear();
    seedBaseData();
  });

  it("prevents booking conflict for the same doctor, date, and time", async () => {
    await registerPatientAccount("alice@example.com");
    const first = await createBooking({ time: "10:00" });

    await signOutCurrentUser();
    await registerPatientAccount("bob@example.com", "Bob B");
    const second = await createBooking({
      patientName: "Bob B",
      patientContact: "bob@example.com",
      time: "10:00",
    });

    expect(first.isSuccess).toBe(true);
    expect(second.isSuccess).toBe(false);
    expect(second.message).toContain("conflict");
  });

  it("loads and cancels the current patient's own appointment", async () => {
    await registerPatientAccount("alice@example.com");
    const created = await createBooking({ time: "13:00" });

    expect(created.isSuccess).toBe(true);

    const historyBeforeCancel = await loadAppointmentHistory();
    expect(historyBeforeCancel.isSuccess).toBe(true);
    expect(historyBeforeCancel.appointments.length).toBeGreaterThan(0);

    const targetAppointment = historyBeforeCancel.appointments[0];
    const cancelResult = await cancelAppointmentRequest(targetAppointment.id);

    expect(cancelResult.isSuccess).toBe(true);

    const historyAfterCancel = await loadAppointmentHistory();
    const canceled = historyAfterCancel.appointments.find((item) => item.id === targetAppointment.id);
    expect(canceled?.status).toBe("canceled");
  });

  it("reschedules appointment and blocks conflict on occupied slot", async () => {
    await registerPatientAccount("alice@example.com");
    const first = await createBooking({ time: "09:00" });
    expect(first.isSuccess).toBe(true);

    await signOutCurrentUser();
    await registerPatientAccount("bob@example.com", "Bob B");
    const second = await createBooking({
      patientName: "Bob B",
      patientContact: "bob@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: mondayDate,
      time: "10:00",
    });
    expect(second.isSuccess).toBe(true);

    const bobHistory = await loadAppointmentHistory();
    const bobAppointment = bobHistory.appointments[0];

    const conflictReschedule = await rescheduleAppointmentRequest(
      bobAppointment.id,
      mondayDate,
      "09:00",
    );
    expect(conflictReschedule.isSuccess).toBe(false);
    expect(conflictReschedule.message).toContain("conflict");

    const successfulReschedule = await rescheduleAppointmentRequest(
      bobAppointment.id,
      mondayDate,
      "11:30",
    );
    expect(successfulReschedule.isSuccess).toBe(true);

    const bobHistoryAfterReschedule = await loadAppointmentHistory();
    const rescheduled = bobHistoryAfterReschedule.appointments.find((item) => item.id === bobAppointment.id);
    expect(rescheduled?.time).toBe("11:30");
    expect(rescheduled?.date).toBe(mondayDate);
    expect(rescheduled?.status).toBe("requested");
  });

  it("requires patient acceptance before a doctor can approve a suggested new time", async () => {
    await registerPatientAccount("alice@example.com");
    const created = await createBooking({ time: "14:00" });
    expect(created.isSuccess).toBe(true);

    await signOutCurrentUser();
    const doctorSignIn = await signInWithCredentials({
      email: "ivan.petrov@medicore.center",
      password: "Doctor123!",
    });
    expect(doctorSignIn.isSuccess).toBe(true);

    const doctorHistory = await loadAppointmentHistory();
    const targetAppointment = doctorHistory.appointments.find((item) => item.patientContact === "alice@example.com");

    const proposalResult = await rescheduleAppointmentRequest(targetAppointment?.id || "", mondayDate, "15:30");
    expect(proposalResult.isSuccess).toBe(true);

    const blockedApproval = await approveAppointmentRequest(targetAppointment?.id || "");
    expect(blockedApproval.isSuccess).toBe(false);
    expect(blockedApproval.message).toContain("patient");

    await signOutCurrentUser();
    const patientSignIn = await signInWithCredentials({
      email: "alice@example.com",
      password: "Patient123!",
    });
    expect(patientSignIn.isSuccess).toBe(true);

    const patientHistory = await loadAppointmentHistory();
    const proposedAppointment = patientHistory.appointments.find((item) => item.id === targetAppointment?.id);
    expect(proposedAppointment?.status).toBe("pending_patient_confirmation");
    expect(proposedAppointment?.proposedTime).toBe("15:30");

    const acceptResult = await acceptAppointmentProposalRequest(targetAppointment?.id || "");
    expect(acceptResult.isSuccess).toBe(true);

    await signOutCurrentUser();
    await signInWithCredentials({
      email: "ivan.petrov@medicore.center",
      password: "Doctor123!",
    });

    const approvalResult = await approveAppointmentRequest(targetAppointment?.id || "");
    expect(approvalResult.isSuccess).toBe(true);

    await signOutCurrentUser();
    await signInWithCredentials({
      email: "alice@example.com",
      password: "Patient123!",
    });

    const finalHistory = await loadAppointmentHistory();
    const approvedAppointment = finalHistory.appointments.find((item) => item.id === targetAppointment?.id);
    expect(approvedAppointment?.status).toBe("approved");
    expect(approvedAppointment?.time).toBe("15:30");
    expect(approvedAppointment?.proposedTime).toBe("");
  });

  it("lets the patient decline a doctor's suggested time and keep the original request", async () => {
    await registerPatientAccount("alice@example.com");
    const created = await createBooking({ date: mondayDate, time: "13:00" });
    expect(created.isSuccess).toBe(true);

    await signOutCurrentUser();
    await signInWithCredentials({
      email: "ivan.petrov@medicore.center",
      password: "Doctor123!",
    });

    const doctorHistory = await loadAppointmentHistory();
    const targetAppointment = doctorHistory.appointments.find((item) => item.patientContact === "alice@example.com");
    const proposalResult = await rescheduleAppointmentRequest(targetAppointment?.id || "", mondayDate, "16:00");
    expect(proposalResult.isSuccess).toBe(true);

    await signOutCurrentUser();
    await signInWithCredentials({
      email: "alice@example.com",
      password: "Patient123!",
    });

    const declineResult = await declineAppointmentProposalRequest(targetAppointment?.id || "");
    expect(declineResult.isSuccess).toBe(true);

    const finalHistory = await loadAppointmentHistory();
    const restoredAppointment = finalHistory.appointments.find((item) => item.id === targetAppointment?.id);
    expect(restoredAppointment?.status).toBe("requested");
    expect(restoredAppointment?.time).toBe("13:00");
    expect(restoredAppointment?.proposedTime).toBe("");
  });

  it("lets a doctor approve appointment requests assigned to them", async () => {
    await registerPatientAccount("alice@example.com");
    const created = await createBooking({ time: "14:00" });
    expect(created.isSuccess).toBe(true);

    await signOutCurrentUser();
    const doctorSignIn = await signInWithCredentials({
      email: "ivan.petrov@medicore.center",
      password: "Doctor123!",
    });
    expect(doctorSignIn.isSuccess).toBe(true);

    const doctorHistory = await loadAppointmentHistory();
    const targetAppointment = doctorHistory.appointments.find((item) => item.patientContact === "alice@example.com");
    const approvalResult = await approveAppointmentRequest(targetAppointment?.id || "");

    expect(approvalResult.isSuccess).toBe(true);
  });
});
