import {
  collection,
  doc,
  getDocs,
  getDoc,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { getFirestoreDb } from "./client.js";
import { buildAppointmentSlotKey } from "../utils/date-time.js";

const APPOINTMENTS_COLLECTION = "appointments";
const APPOINTMENT_SLOTS_COLLECTION = "appointmentSlots";
const BOOKING_RATE_LIMITS_COLLECTION = "bookingRateLimits";
const APPOINTMENT_RATE_LIMIT_WINDOW_MS = 2 * 60 * 1000;

export const APPOINTMENT_CONFLICT_ERROR_CODE = "APPOINTMENT_CONFLICT";
export const APPOINTMENT_RATE_LIMIT_ERROR_CODE = "APPOINTMENT_RATE_LIMIT";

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

function mapAppointmentDoc(docSnapshot) {
  const data = docSnapshot.data();

  return {
    id: docSnapshot.id,
    patientName: String(data.patientName || ""),
    patientContact: String(data.patientContact || ""),
    patientContactRateLimitKey: String(data.patientContactRateLimitKey || ""),
    doctorId: String(data.doctorId || ""),
    serviceId: String(data.serviceId || ""),
    date: String(data.date || ""),
    time: String(data.time || ""),
    consentAccepted: data.consentAccepted === true,
    privacyNoticeVersion: String(data.privacyNoticeVersion || ""),
    consentAcceptedAt: data.consentAcceptedAt?.toDate
      ? data.consentAcceptedAt.toDate().toISOString()
      : String(data.consentAcceptedAt || ""),
    status: String(data.status || "requested"),
    createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : String(data.createdAt || ""),
  };
}

export async function fetchAppointmentsFromFirebase() {
  const db = getFirestoreDb();
  if (!db) {
    throw new Error("Firestore is not initialized.");
  }

  const appointmentsQuery = query(
    collection(db, APPOINTMENTS_COLLECTION),
    orderBy("createdAt", "desc"),
  );

  const snapshot = await getDocs(appointmentsQuery);
  return snapshot.docs.map(mapAppointmentDoc);
}

export async function createAppointmentInFirebase(appointment) {
  const db = getFirestoreDb();
  if (!db) {
    throw new Error("Firestore is not initialized.");
  }

  const slotId = buildAppointmentSlotKey(appointment.doctorId, appointment.date, appointment.time);
  const rateLimitKey = String(
    appointment.patientContactRateLimitKey || appointment.patientContact || "",
  ).trim();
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
      const createdAt = serverTimestamp();

      transaction.set(slotReference, {
        appointmentId: newAppointmentReference.id,
        doctorId: appointment.doctorId,
        date: appointment.date,
        time: appointment.time,
        createdAt,
      });

      transaction.set(newAppointmentReference, {
        patientName: appointment.patientName,
        patientContact: appointment.patientContact,
        patientContactRateLimitKey: rateLimitKey,
        doctorId: appointment.doctorId,
        serviceId: appointment.serviceId,
        date: appointment.date,
        time: appointment.time,
        consentAccepted: appointment.consentAccepted === true,
        privacyNoticeVersion: appointment.privacyNoticeVersion,
        consentAcceptedAt: serverTimestamp(),
        status: appointment.status || "requested",
        createdAt,
      });

      transaction.set(rateLimitReference, {
        patientContactKey: rateLimitKey,
        nextAllowedAt: new Date(Date.now() + APPOINTMENT_RATE_LIMIT_WINDOW_MS),
        updatedAt: createdAt,
      });

      return {
        ...appointment,
        id: newAppointmentReference.id,
      };
    });

    return createdAppointment;
  } catch (error) {
    if (
      error?.code === APPOINTMENT_CONFLICT_ERROR_CODE ||
      error?.code === APPOINTMENT_RATE_LIMIT_ERROR_CODE
    ) {
      throw error;
    }

    const slotSnapshot = await getDoc(slotReference);
    if (slotSnapshot.exists()) {
      throw createAppointmentConflictError();
    }

    const rateLimitSnapshot = await getDoc(rateLimitReference);
    const nextAllowedAt = rateLimitSnapshot.data()?.nextAllowedAt?.toDate?.();
    if (nextAllowedAt instanceof Date && nextAllowedAt.getTime() > Date.now()) {
      throw createAppointmentRateLimitError();
    }

    throw error;
  }
}
