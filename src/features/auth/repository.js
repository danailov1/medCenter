import { collection, doc, getDoc, getDocs, orderBy, query, setDoc } from "firebase/firestore";
import { getFirestoreDb } from "../../firebase/client.js";
import { normalizeTranslations } from "../../i18n/content.js";
import { normalizeString, normalizeBoolean, normalizeNumber } from "../../utils/normalize.js";

const USERS_COLLECTION = "users";
const ROLE_AUDIT_LOGS_COLLECTION = "roleAuditLogs";
const CLINIC_CONFIG_COLLECTION = "clinicConfig";
const DEFAULT_CLINIC_CONFIG_DOC_ID = "default";
const CLINIC_CONFIG_TRANSLATION_SCHEMA = {
  clinicName: "string",
  receptionHoursLabel: "string",
  averageResponseTime: "string",
};

function mapUserRecord(user, fallbackUid = "") {
  return {
    uid: normalizeString(user.uid || fallbackUid),
    role: normalizeString(user.role || "patient") || "patient",
    status: normalizeString(user.status || "active") || "active",
    email: normalizeString(user.email).toLowerCase(),
    fullName: normalizeString(user.fullName),
    phone: normalizeString(user.phone),
    doctorId: normalizeString(user.doctorId),
    consentToReminders: normalizeBoolean(user.consentToReminders),
    createdAt: normalizeString(user.createdAt),
    updatedAt: normalizeString(user.updatedAt),
    lastLoginAt: normalizeString(user.lastLoginAt),
  };
}

function mapAuditLogRecord(entry, fallbackId = "") {
  return {
    id: normalizeString(entry.id || fallbackId),
    actorUid: normalizeString(entry.actorUid),
    actorRole: normalizeString(entry.actorRole),
    targetUid: normalizeString(entry.targetUid),
    targetDoctorId: normalizeString(entry.targetDoctorId),
    action: normalizeString(entry.action),
    details: normalizeString(entry.details),
    timestamp: normalizeString(entry.timestamp),
  };
}

function mapClinicConfigRecord(config, fallbackId = DEFAULT_CLINIC_CONFIG_DOC_ID) {
  return {
    id: normalizeString(config.id || fallbackId) || DEFAULT_CLINIC_CONFIG_DOC_ID,
    clinicName: normalizeString(config.clinicName),
    urgentLine: normalizeString(config.urgentLine),
    receptionHoursLabel: normalizeString(config.receptionHoursLabel),
    guestBookingEnabled: normalizeBoolean(config.guestBookingEnabled),
    bookingLeadHours: normalizeNumber(config.bookingLeadHours, 0),
    cancellationWindowHours: normalizeNumber(config.cancellationWindowHours, 0),
    averageResponseTime: normalizeString(config.averageResponseTime),
    translations: normalizeTranslations(config.translations, CLINIC_CONFIG_TRANSLATION_SCHEMA),
  };
}

function ensureFirestoreDb() {
  return getFirestoreDb();
}

export async function fetchUserRecord(uid) {
  const db = ensureFirestoreDb();
  if (!db) return null;
  const normalizedUid = normalizeString(uid);
  if (!normalizedUid) return null;
  const snapshot = await getDoc(doc(db, USERS_COLLECTION, normalizedUid));
  if (!snapshot.exists()) return null;
  return mapUserRecord(snapshot.data(), snapshot.id);
}

export async function listUserRecords() {
  const db = ensureFirestoreDb();
  if (!db) return [];
  const snapshot = await getDocs(collection(db, USERS_COLLECTION));
  return snapshot.docs.map((d) => mapUserRecord(d.data(), d.id));
}

export async function saveUserRecord(uid, userInput) {
  const db = ensureFirestoreDb();
  if (!db) return null;
  const normalizedUid = normalizeString(uid || userInput?.uid);
  const normalized = mapUserRecord({ ...userInput, uid: normalizedUid, updatedAt: new Date().toISOString() }, normalizedUid);
  if (!normalized.uid || !normalized.email || !normalized.fullName) throw new Error("User record requires uid, email, and fullName.");
  await setDoc(doc(db, USERS_COLLECTION, normalized.uid), normalized, { merge: true });
  return normalized;
}

export async function listStaffRecords() {
  const users = await listUserRecords();
  return users.filter((user) => user.role === "doctor" || user.role === "super_admin");
}

export async function recordRoleAuditLog(entryInput) {
  const db = ensureFirestoreDb();
  if (!db) return null;
  const normalized = mapAuditLogRecord({
    ...entryInput,
    id: entryInput?.id || `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: entryInput?.timestamp || new Date().toISOString(),
  }, entryInput?.id);
  if (!normalized.action) throw new Error("Audit log action is required.");
  await setDoc(doc(db, ROLE_AUDIT_LOGS_COLLECTION, normalized.id), normalized, { merge: true });
  return normalized;
}

export async function fetchRoleAuditLogs(limitCount = 24) {
  const db = ensureFirestoreDb();
  if (!db) return [];
  const snapshot = await getDocs(query(collection(db, ROLE_AUDIT_LOGS_COLLECTION), orderBy("timestamp", "desc")));
  return snapshot.docs.map((d) => mapAuditLogRecord(d.data(), d.id)).slice(0, limitCount);
}

export async function fetchClinicConfig() {
  const db = ensureFirestoreDb();
  if (!db) return null;
  const snapshot = await getDoc(doc(db, CLINIC_CONFIG_COLLECTION, DEFAULT_CLINIC_CONFIG_DOC_ID));
  if (!snapshot.exists()) return mapClinicConfigRecord({ id: DEFAULT_CLINIC_CONFIG_DOC_ID }, DEFAULT_CLINIC_CONFIG_DOC_ID);
  return mapClinicConfigRecord(snapshot.data(), snapshot.id);
}

export async function saveClinicConfig(configInput) {
  const db = ensureFirestoreDb();
  if (!db) return null;
  const normalized = mapClinicConfigRecord(configInput, DEFAULT_CLINIC_CONFIG_DOC_ID);
  await setDoc(doc(db, CLINIC_CONFIG_COLLECTION, normalized.id), { ...normalized, updatedAt: new Date().toISOString() }, { merge: true });
  return normalized;
}
