import { collection, deleteDoc, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { getFirestoreDb } from "../../firebase/client.js";
import { normalizeTranslations } from "../../i18n/content.js";
import { normalizeString, normalizeStringList } from "../../utils/normalize.js";

const DOCTOR_PROFILES_COLLECTION = "doctorProfiles";
const DOCTOR_AVAILABILITY_COLLECTION = "doctorAvailability";
const DOCTOR_TRANSLATION_SCHEMA = {
  fullName: "string",
  specialties: "list",
  bio: "string",
};

function mapDoctorProfileRecord(profile, fallbackId = "") {
  const doctorId = normalizeString(profile.doctorId || fallbackId);

  return {
    id: doctorId,
    doctorId,
    uid: normalizeString(profile.uid),
    fullName: normalizeString(profile.fullName),
    specialties: normalizeStringList(profile.specialties),
    bio: normalizeString(profile.bio),
    photoUrl: normalizeString(profile.photoUrl),
    active: profile.active !== false,
    dailyCapacity: Number(profile.dailyCapacity || 12),
    translations: normalizeTranslations(profile.translations, DOCTOR_TRANSLATION_SCHEMA),
  };
}

function mapDoctorAvailabilityRecord(entry, fallbackId = "") {
  return {
    id: normalizeString(entry.id || fallbackId),
    doctorId: normalizeString(entry.doctorId),
    entryType: normalizeString(entry.entryType || "weekly") || "weekly",
    dayOfWeek: normalizeString(entry.dayOfWeek),
    date: normalizeString(entry.date),
    startTime: normalizeString(entry.startTime),
    endTime: normalizeString(entry.endTime),
    breaks: normalizeStringList(entry.breaks),
    enabled: entry.enabled !== false,
    availability: normalizeString(entry.availability),
  };
}

function ensureFirestoreDb() {
  return getFirestoreDb();
}

async function fetchDoctorProfilesFromFirestore() {
  const db = ensureFirestoreDb();
  if (!db) return [];
  const snapshot = await getDocs(collection(db, DOCTOR_PROFILES_COLLECTION));
  return snapshot.docs.map((d) => mapDoctorProfileRecord(d.data(), d.id));
}

async function fetchDoctorAvailabilityFromFirestore() {
  const db = ensureFirestoreDb();
  if (!db) return [];
  const snapshot = await getDocs(collection(db, DOCTOR_AVAILABILITY_COLLECTION));
  return snapshot.docs.map((d) => mapDoctorAvailabilityRecord(d.data(), d.id));
}

export async function fetchDoctors(options = {}) {
  const includeInactive = options.includeInactive === true;
  const profiles = await fetchDoctorProfilesFromFirestore();
  return includeInactive ? profiles : profiles.filter((p) => p.active !== false);
}

export async function fetchWorkingHours(options = {}) {
  const doctorId = normalizeString(options.doctorId);
  const entries = await fetchDoctorAvailabilityFromFirestore();
  return doctorId ? entries.filter((e) => e.doctorId === doctorId) : entries;
}

export async function fetchDoctorProfileByUid(uid) {
  const normalizedUid = normalizeString(uid);
  if (!normalizedUid) return null;
  const doctors = await fetchDoctors({ includeInactive: true });
  return doctors.find((d) => d.uid === normalizedUid) || null;
}

export async function saveDoctorProfile(profileInput) {
  const db = ensureFirestoreDb();
  if (!db) return null;
  const normalized = mapDoctorProfileRecord(profileInput, profileInput?.doctorId || profileInput?.id || "");
  if (!normalized.doctorId || !normalized.fullName) throw new Error("Doctor profile requires doctorId and fullName.");
  await setDoc(doc(db, DOCTOR_PROFILES_COLLECTION, normalized.doctorId), {
    doctorId: normalized.doctorId, uid: normalized.uid, fullName: normalized.fullName,
    specialties: normalized.specialties, bio: normalized.bio, photoUrl: normalized.photoUrl,
    active: normalized.active, dailyCapacity: normalized.dailyCapacity,
    translations: normalized.translations, updatedAt: new Date().toISOString(),
  }, { merge: true });
  return normalized;
}

export async function replaceDoctorAvailability(doctorId, entries) {
  const db = ensureFirestoreDb();
  if (!db) return [];
  const normalizedDoctorId = normalizeString(doctorId);
  if (!normalizedDoctorId) throw new Error("Doctor availability requires doctorId.");
  const normalizedEntries = Array.isArray(entries)
    ? entries.map((e) => mapDoctorAvailabilityRecord({ ...e, doctorId: normalizedDoctorId,
      id: e.id || `${normalizedDoctorId}--${e.entryType || "weekly"}--${e.dayOfWeek || e.date || Math.random().toString(36).slice(2, 6)}`,
    }, e.id)).filter((e) => e.entryType === "weekly" || e.entryType === "exception")
    : [];
  const existing = await getDocs(query(collection(db, DOCTOR_AVAILABILITY_COLLECTION), where("doctorId", "==", normalizedDoctorId)));
  await Promise.all(existing.docs.map((d) => deleteDoc(d.ref)));
  await Promise.all(normalizedEntries.map((e) =>
    setDoc(doc(db, DOCTOR_AVAILABILITY_COLLECTION, e.id), {
      doctorId: e.doctorId, entryType: e.entryType, dayOfWeek: e.dayOfWeek, date: e.date,
      startTime: e.startTime, endTime: e.endTime, breaks: e.breaks, enabled: e.enabled,
      availability: e.availability || (e.entryType === "exception" ? "custom" : "open"),
      updatedAt: new Date().toISOString(),
    })));
  return normalizedEntries;
}
