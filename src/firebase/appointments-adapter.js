import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { getFirestoreDb } from "./client.js";
import { buildAppointmentSlotKey } from "../utils/date-time.js";

const APPOINTMENTS_COLLECTION = "appointments";
const APPOINTMENT_SLOTS_COLLECTION = "appointmentSlots";
const BOOKING_RATE_LIMITS_COLLECTION = "bookingRateLimits";
const APPOINTMENT_RATE_LIMIT_WINDOW_MS = 2 * 60 * 1000;

export const APPOINTMENT_CONFLICT_ERROR_CODE = "APPOINTMENT_CONFLICT";
export const APPOINTMENT_RATE_LIMIT_ERROR_CODE = "APPOINTMENT_RATE_LIMIT";
export const APPOINTMENT_NOT_FOUND_ERROR_CODE = "APPOINTMENT_NOT_FOUND";
export const APPOINTMENT_ACCESS_DENIED_ERROR_CODE = "APPOINTMENT_ACCESS_DENIED";
export const APPOINTMENT_INVALID_STATE_ERROR_CODE = "APPOINTMENT_INVALID_STATE";

function createAppointmentConflictError() {
  const error = new Error("This slot is already occupied. Please select another time.");
  error.code = APPOINTMENT_CONFLICT_ERROR_CODE;
  return error;
}

function createAppointmentRateLimitError() {
  const error = new Error("Too many booking attempts. Please wait before trying again.");
  error.code = APPOINTMENT_RATE_LIMIT_ERROR_CODE;
  return error;
}

function createAppointmentNotFoundError() {
  const error = new Error("Appointment was not found.");
  error.code = APPOINTMENT_NOT_FOUND_ERROR_CODE;
  return error;
}

function createAppointmentAccessDeniedError() {
  const error = new Error("You are not allowed to update this appointment.");
  error.code = APPOINTMENT_ACCESS_DENIED_ERROR_CODE;
  return error;
}

function createAppointmentInvalidStateError(message = "Appointment is not in a valid state for this action.") {
  const error = new Error(message);
  error.code = APPOINTMENT_INVALID_STATE_ERROR_CODE;
  return error;
}

function mapAppointmentDoc(docSnapshot) {
  const data = docSnapshot.data();

  return {
    id: docSnapshot.id,
    patientUid: String(data.patientUid || ""),
    patientName: String(data.patientName || ""),
    patientContact: String(data.patientContact || ""),
    doctorId: String(data.doctorId || ""),
    serviceId: String(data.serviceId || ""),
    date: String(data.date || ""),
    time: String(data.time || ""),
    status: String(data.status || "requested"),
    rejectionReason: String(data.rejectionReason || ""),
    proposedDate: String(data.proposedDate || ""),
    proposedTime: String(data.proposedTime || ""),
    proposedByRole: String(data.proposedByRole || ""),
    createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : String(data.createdAt || ""),
    updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : String(data.updatedAt || ""),
    approvedAt: data.approvedAt?.toDate ? data.approvedAt.toDate().toISOString() : String(data.approvedAt || ""),
    canceledAt: data.canceledAt?.toDate ? data.canceledAt.toDate().toISOString() : String(data.canceledAt || ""),
    rejectedAt: data.rejectedAt?.toDate ? data.rejectedAt.toDate().toISOString() : String(data.rejectedAt || ""),
    proposedAt: data.proposedAt?.toDate ? data.proposedAt.toDate().toISOString() : String(data.proposedAt || ""),
  };
}

function ensureFirestoreDb() {
  const db = getFirestoreDb();
  if (!db) {
    throw new Error("Firestore is not initialized.");
  }

  return db;
}

function scopeCanManageAppointment(scope, appointment) {
  if (!scope || !appointment) {
    return false;
  }

  if (scope.role === "super_admin") {
    return true;
  }

  if (scope.role === "doctor") {
    return String(scope.doctorId || "").trim() !== ""
      && String(scope.doctorId || "").trim() === String(appointment.doctorId || "").trim();
  }

  if (scope.role === "patient") {
    return String(scope.uid || "").trim() !== ""
      && String(scope.uid || "").trim() === String(appointment.patientUid || "").trim();
  }

  return false;
}

function getAppointmentSlotId(appointment) {
  return buildAppointmentSlotKey(appointment.doctorId, appointment.date, appointment.time);
}

function getProposedAppointmentSlotId(appointment) {
  if (!appointment?.doctorId || !appointment?.proposedDate || !appointment?.proposedTime) {
    return "";
  }

  return buildAppointmentSlotKey(appointment.doctorId, appointment.proposedDate, appointment.proposedTime);
}

async function inferBookingFailureState(slotReference, rateLimitReference) {
  let slotTaken = false;
  let rateLimited = false;

  try {
    const slotSnapshot = await getDoc(slotReference);
    slotTaken = slotSnapshot.exists();
  } catch {
    slotTaken = false;
  }

  try {
    const rateLimitSnapshot = await getDoc(rateLimitReference);
    const nextAllowedAt = rateLimitSnapshot.data()?.nextAllowedAt?.toDate?.();
    rateLimited = nextAllowedAt instanceof Date && nextAllowedAt.getTime() > Date.now();
  } catch {
    rateLimited = false;
  }

  return { slotTaken, rateLimited };
}

export async function fetchAppointmentsFromFirebase() {
  const db = ensureFirestoreDb();
  const appointmentsQuery = query(collection(db, APPOINTMENTS_COLLECTION), orderBy("createdAt", "desc"));
  const snapshot = await getDocs(appointmentsQuery);
  return snapshot.docs.map(mapAppointmentDoc);
}

export async function fetchPatientAppointmentsFromFirebase(patientUid) {
  const db = ensureFirestoreDb();
  const normalizedUid = String(patientUid || "").trim();
  if (!normalizedUid) {
    return [];
  }

  const appointmentsQuery = query(collection(db, APPOINTMENTS_COLLECTION), where("patientUid", "==", normalizedUid));
  const snapshot = await getDocs(appointmentsQuery);
  return snapshot.docs
    .map(mapAppointmentDoc)
    .sort((first, second) => String(second.createdAt).localeCompare(String(first.createdAt)));
}

export async function fetchDoctorAppointmentsFromFirebase(doctorId) {
  const db = ensureFirestoreDb();
  const normalizedDoctorId = String(doctorId || "").trim();
  if (!normalizedDoctorId) {
    return [];
  }

  const appointmentsQuery = query(collection(db, APPOINTMENTS_COLLECTION), where("doctorId", "==", normalizedDoctorId));
  const snapshot = await getDocs(appointmentsQuery);
  return snapshot.docs
    .map(mapAppointmentDoc)
    .sort((first, second) => String(second.createdAt).localeCompare(String(first.createdAt)));
}

export async function createAppointmentInFirebase(appointment) {
  const db = ensureFirestoreDb();

  const slotId = buildAppointmentSlotKey(appointment.doctorId, appointment.date, appointment.time);
  const rateLimitKey = String(appointment.patientUid || "").trim();
  const slotReference = doc(db, APPOINTMENT_SLOTS_COLLECTION, slotId);
  const rateLimitReference = doc(db, BOOKING_RATE_LIMITS_COLLECTION, rateLimitKey);
  const appointmentsCollection = collection(db, APPOINTMENTS_COLLECTION);

  try {
    const createdAppointment = await runTransaction(db, async (transaction) => {
      const existingSlot = await transaction.get(slotReference);
      if (existingSlot.exists()) {
        throw createAppointmentConflictError();
      }

      const existingRateLimit = await transaction.get(rateLimitReference);
      const nextAllowedAt = existingRateLimit.data()?.nextAllowedAt?.toDate?.();
      if (nextAllowedAt instanceof Date && nextAllowedAt.getTime() > Date.now()) {
        throw createAppointmentRateLimitError();
      }

      const newAppointmentReference = doc(appointmentsCollection);
      const timestamp = serverTimestamp();

      transaction.set(slotReference, {
        appointmentId: newAppointmentReference.id,
        doctorId: appointment.doctorId,
        date: appointment.date,
        time: appointment.time,
        createdAt: timestamp,
      });

      transaction.set(newAppointmentReference, {
        patientUid: appointment.patientUid,
        patientName: appointment.patientName,
        patientContact: appointment.patientContact,
        doctorId: appointment.doctorId,
        serviceId: appointment.serviceId,
        date: appointment.date,
        time: appointment.time,
        status: appointment.status || "requested",
        createdAt: timestamp,
        updatedAt: timestamp,
      });

      transaction.set(rateLimitReference, {
        patientUid: rateLimitKey,
        nextAllowedAt: new Date(Date.now() + APPOINTMENT_RATE_LIMIT_WINDOW_MS),
        updatedAt: timestamp,
      });

      return {
        ...appointment,
        id: newAppointmentReference.id,
      };
    });

    return createdAppointment;
  } catch (error) {
    if (
      error?.code === APPOINTMENT_CONFLICT_ERROR_CODE
      || error?.code === APPOINTMENT_RATE_LIMIT_ERROR_CODE
    ) {
      throw error;
    }

    const { slotTaken, rateLimited } = await inferBookingFailureState(slotReference, rateLimitReference);
    if (slotTaken) {
      throw createAppointmentConflictError();
    }

    if (rateLimited) {
      throw createAppointmentRateLimitError();
    }

    throw error;
  }
}

export async function cancelAppointmentInFirebase(appointmentId, scope) {
  const db = ensureFirestoreDb();
  const appointmentReference = doc(db, APPOINTMENTS_COLLECTION, String(appointmentId || "").trim());

  return runTransaction(db, async (transaction) => {
    const appointmentSnapshot = await transaction.get(appointmentReference);
    if (!appointmentSnapshot.exists()) {
      throw createAppointmentNotFoundError();
    }

    const appointment = mapAppointmentDoc(appointmentSnapshot);
    if (!scopeCanManageAppointment(scope, appointment)) {
      throw createAppointmentAccessDeniedError();
    }

    const slotId = getAppointmentSlotId(appointment);
    const proposedSlotId = getProposedAppointmentSlotId(appointment);
    transaction.delete(doc(db, APPOINTMENT_SLOTS_COLLECTION, slotId));
    if (proposedSlotId && proposedSlotId !== slotId) {
      transaction.delete(doc(db, APPOINTMENT_SLOTS_COLLECTION, proposedSlotId));
    }
    transaction.update(appointmentReference, {
      status: "canceled",
      canceledAt: serverTimestamp(),
      proposedDate: deleteField(),
      proposedTime: deleteField(),
      proposedByRole: deleteField(),
      proposedAt: deleteField(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...appointment,
      status: "canceled",
      proposedDate: "",
      proposedTime: "",
      proposedByRole: "",
      canceledAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      proposedAt: "",
    };
  });
}

export async function rescheduleAppointmentInFirebase(appointmentId, scope, date, time) {
  const db = ensureFirestoreDb();
  const normalizedDate = String(date || "").trim();
  const normalizedTime = String(time || "").trim();
  const appointmentReference = doc(db, APPOINTMENTS_COLLECTION, String(appointmentId || "").trim());

  return runTransaction(db, async (transaction) => {
    const appointmentSnapshot = await transaction.get(appointmentReference);
    if (!appointmentSnapshot.exists()) {
      throw createAppointmentNotFoundError();
    }

    const appointment = mapAppointmentDoc(appointmentSnapshot);
    if (!scopeCanManageAppointment(scope, appointment)) {
      throw createAppointmentAccessDeniedError();
    }

    if (appointment.status === "canceled" || appointment.status === "rejected") {
      throw createAppointmentNotFoundError();
    }

    if (appointment.status === "pending_patient_confirmation") {
      throw createAppointmentInvalidStateError("Resolve the pending proposed time before rescheduling.");
    }

    const currentSlotId = getAppointmentSlotId(appointment);
    const nextSlotId = buildAppointmentSlotKey(appointment.doctorId, normalizedDate, normalizedTime);
    const nextSlotReference = doc(db, APPOINTMENT_SLOTS_COLLECTION, nextSlotId);

    if (currentSlotId !== nextSlotId) {
      const nextSlotSnapshot = await transaction.get(nextSlotReference);
      if (nextSlotSnapshot.exists()) {
        throw createAppointmentConflictError();
      }
    }

    if (currentSlotId !== nextSlotId) {
      transaction.delete(doc(db, APPOINTMENT_SLOTS_COLLECTION, currentSlotId));
    }

    transaction.set(nextSlotReference, {
      appointmentId: appointment.id,
      doctorId: appointment.doctorId,
      date: normalizedDate,
      time: normalizedTime,
      createdAt: serverTimestamp(),
    });

    transaction.update(appointmentReference, {
      date: normalizedDate,
      time: normalizedTime,
      status: "requested",
      approvedAt: deleteField(),
      rejectedAt: deleteField(),
      rejectionReason: deleteField(),
      canceledAt: deleteField(),
      proposedDate: deleteField(),
      proposedTime: deleteField(),
      proposedByRole: deleteField(),
      proposedAt: deleteField(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...appointment,
      date: normalizedDate,
      time: normalizedTime,
      status: "requested",
      updatedAt: new Date().toISOString(),
      proposedDate: "",
      proposedTime: "",
      proposedByRole: "",
      proposedAt: "",
    };
  });
}

export async function proposeAppointmentRescheduleInFirebase(appointmentId, scope, date, time) {
  const db = ensureFirestoreDb();
  const normalizedDate = String(date || "").trim();
  const normalizedTime = String(time || "").trim();
  const appointmentReference = doc(db, APPOINTMENTS_COLLECTION, String(appointmentId || "").trim());

  return runTransaction(db, async (transaction) => {
    const appointmentSnapshot = await transaction.get(appointmentReference);
    if (!appointmentSnapshot.exists()) {
      throw createAppointmentNotFoundError();
    }

    const appointment = mapAppointmentDoc(appointmentSnapshot);
    if (!scopeCanManageAppointment(scope, appointment)) {
      throw createAppointmentAccessDeniedError();
    }

    if (!["requested", "pending_patient_confirmation"].includes(appointment.status)) {
      throw createAppointmentInvalidStateError("Only requested appointments can receive a proposed new time.");
    }

    const currentSlotId = getAppointmentSlotId(appointment);
    const currentProposedSlotId = getProposedAppointmentSlotId(appointment);
    const nextSlotId = buildAppointmentSlotKey(appointment.doctorId, normalizedDate, normalizedTime);

    if (nextSlotId === currentSlotId) {
      throw createAppointmentInvalidStateError("Choose a different slot for the proposed time.");
    }

    if (nextSlotId !== currentProposedSlotId) {
      const nextSlotSnapshot = await transaction.get(doc(db, APPOINTMENT_SLOTS_COLLECTION, nextSlotId));
      if (nextSlotSnapshot.exists()) {
        throw createAppointmentConflictError();
      }
    }

    if (currentProposedSlotId && currentProposedSlotId !== nextSlotId && currentProposedSlotId !== currentSlotId) {
      transaction.delete(doc(db, APPOINTMENT_SLOTS_COLLECTION, currentProposedSlotId));
    }

    if (nextSlotId !== currentProposedSlotId) {
      transaction.set(doc(db, APPOINTMENT_SLOTS_COLLECTION, nextSlotId), {
        appointmentId: appointment.id,
        doctorId: appointment.doctorId,
        date: normalizedDate,
        time: normalizedTime,
        createdAt: serverTimestamp(),
      });
    }

    transaction.update(appointmentReference, {
      status: "pending_patient_confirmation",
      proposedDate: normalizedDate,
      proposedTime: normalizedTime,
      proposedByRole: String(scope?.role || "").trim(),
      proposedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...appointment,
      status: "pending_patient_confirmation",
      proposedDate: normalizedDate,
      proposedTime: normalizedTime,
      proposedByRole: String(scope?.role || "").trim(),
      proposedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });
}

export async function acceptAppointmentProposalInFirebase(appointmentId, scope) {
  const db = ensureFirestoreDb();
  const appointmentReference = doc(db, APPOINTMENTS_COLLECTION, String(appointmentId || "").trim());

  return runTransaction(db, async (transaction) => {
    const appointmentSnapshot = await transaction.get(appointmentReference);
    if (!appointmentSnapshot.exists()) {
      throw createAppointmentNotFoundError();
    }

    const appointment = mapAppointmentDoc(appointmentSnapshot);
    if (!scopeCanManageAppointment(scope, appointment)) {
      throw createAppointmentAccessDeniedError();
    }

    if (appointment.status !== "pending_patient_confirmation" || !appointment.proposedDate || !appointment.proposedTime) {
      throw createAppointmentInvalidStateError("There is no proposed time to accept.");
    }

    const currentSlotId = getAppointmentSlotId(appointment);
    transaction.delete(doc(db, APPOINTMENT_SLOTS_COLLECTION, currentSlotId));
    transaction.update(appointmentReference, {
      date: appointment.proposedDate,
      time: appointment.proposedTime,
      status: "requested",
      proposedDate: deleteField(),
      proposedTime: deleteField(),
      proposedByRole: deleteField(),
      proposedAt: deleteField(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...appointment,
      date: appointment.proposedDate,
      time: appointment.proposedTime,
      status: "requested",
      proposedDate: "",
      proposedTime: "",
      proposedByRole: "",
      proposedAt: "",
      updatedAt: new Date().toISOString(),
    };
  });
}

export async function declineAppointmentProposalInFirebase(appointmentId, scope) {
  const db = ensureFirestoreDb();
  const appointmentReference = doc(db, APPOINTMENTS_COLLECTION, String(appointmentId || "").trim());

  return runTransaction(db, async (transaction) => {
    const appointmentSnapshot = await transaction.get(appointmentReference);
    if (!appointmentSnapshot.exists()) {
      throw createAppointmentNotFoundError();
    }

    const appointment = mapAppointmentDoc(appointmentSnapshot);
    if (!scopeCanManageAppointment(scope, appointment)) {
      throw createAppointmentAccessDeniedError();
    }

    if (appointment.status !== "pending_patient_confirmation" || !appointment.proposedDate || !appointment.proposedTime) {
      throw createAppointmentInvalidStateError("There is no proposed time to decline.");
    }

    const proposedSlotId = getProposedAppointmentSlotId(appointment);
    if (proposedSlotId) {
      transaction.delete(doc(db, APPOINTMENT_SLOTS_COLLECTION, proposedSlotId));
    }

    transaction.update(appointmentReference, {
      status: "requested",
      proposedDate: deleteField(),
      proposedTime: deleteField(),
      proposedByRole: deleteField(),
      proposedAt: deleteField(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...appointment,
      status: "requested",
      proposedDate: "",
      proposedTime: "",
      proposedByRole: "",
      proposedAt: "",
      updatedAt: new Date().toISOString(),
    };
  });
}

export async function updateAppointmentStatusInFirebase(appointmentId, scope, status, meta = {}) {
  const db = ensureFirestoreDb();
  const normalizedStatus = String(status || "").trim();
  const appointmentReference = doc(db, APPOINTMENTS_COLLECTION, String(appointmentId || "").trim());

  if (!["approved", "rejected", "canceled", "requested"].includes(normalizedStatus)) {
    throw new Error("Unsupported appointment status.");
  }

  if (normalizedStatus === "canceled") {
    return cancelAppointmentInFirebase(appointmentId, scope);
  }

  return runTransaction(db, async (transaction) => {
    const appointmentSnapshot = await transaction.get(appointmentReference);
    if (!appointmentSnapshot.exists()) {
      throw createAppointmentNotFoundError();
    }

    const appointment = mapAppointmentDoc(appointmentSnapshot);
    if (!scopeCanManageAppointment(scope, appointment)) {
      throw createAppointmentAccessDeniedError();
    }

    const updatePayload = {
      status: normalizedStatus,
      updatedAt: serverTimestamp(),
    };

    if (normalizedStatus === "approved") {
      if (appointment.status === "pending_patient_confirmation") {
        throw createAppointmentInvalidStateError("Patient confirmation is required before approval.");
      }
      updatePayload.approvedAt = serverTimestamp();
    }

    if (normalizedStatus === "rejected") {
      const slotId = getAppointmentSlotId(appointment);
      const proposedSlotId = getProposedAppointmentSlotId(appointment);
      transaction.delete(doc(db, APPOINTMENT_SLOTS_COLLECTION, slotId));
      if (proposedSlotId && proposedSlotId !== slotId) {
        transaction.delete(doc(db, APPOINTMENT_SLOTS_COLLECTION, proposedSlotId));
      }
      updatePayload.rejectedAt = serverTimestamp();
      updatePayload.rejectionReason = String(meta.rejectionReason || "").trim();
      updatePayload.proposedDate = deleteField();
      updatePayload.proposedTime = deleteField();
      updatePayload.proposedByRole = deleteField();
      updatePayload.proposedAt = deleteField();
    }

    transaction.update(appointmentReference, updatePayload);

    return {
      ...appointment,
      status: normalizedStatus,
      rejectionReason: String(meta.rejectionReason || appointment.rejectionReason || "").trim(),
      proposedDate: normalizedStatus === "rejected" ? "" : appointment.proposedDate,
      proposedTime: normalizedStatus === "rejected" ? "" : appointment.proposedTime,
      proposedByRole: normalizedStatus === "rejected" ? "" : appointment.proposedByRole,
      proposedAt: normalizedStatus === "rejected" ? "" : appointment.proposedAt,
      updatedAt: new Date().toISOString(),
      approvedAt: normalizedStatus === "approved"
        ? new Date().toISOString()
        : appointment.approvedAt,
      rejectedAt: normalizedStatus === "rejected"
        ? new Date().toISOString()
        : appointment.rejectedAt,
    };
  });
}
