import { collection, deleteDoc, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { getFirestoreDb } from "../../firebase/client.js";
import { normalizeTranslations } from "../../i18n/content.js";

const DOCTOR_PROFILES_COLLECTION = "doctorProfiles";
const DOCTOR_AVAILABILITY_COLLECTION = "doctorAvailability";
const DOCTOR_TRANSLATION_SCHEMA = {
  fullName: "string",
  specialties: "list",
  bio: "string",
};

function normalizeString(value) {
  return String(value || "").trim();
}

function normalizeStringList(value) {
  return Array.isArray(value)
    ? value.map((item) => normalizeString(item)).filter(Boolean)
    : [];
}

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
  const db = getFirestoreDb();
  if (!db) {
    throw new Error("Firestore is not initialized.");
  }

  return db;
}

async function fetchDoctorProfilesFromFirestore() {
  const profilesSnapshot = await getDocs(collection(ensureFirestoreDb(), DOCTOR_PROFILES_COLLECTION));
  return profilesSnapshot.docs.map((docSnapshot) => mapDoctorProfileRecord(docSnapshot.data(), docSnapshot.id));
}

async function fetchDoctorAvailabilityFromFirestore() {
  const availabilitySnapshot = await getDocs(collection(ensureFirestoreDb(), DOCTOR_AVAILABILITY_COLLECTION));
  return availabilitySnapshot.docs.map((docSnapshot) =>
    mapDoctorAvailabilityRecord(docSnapshot.data(), docSnapshot.id));
}

export async function fetchDoctors(options = {}) {
  const includeInactive = options.includeInactive === true;
  const profiles = await fetchDoctorProfilesFromFirestore();
  return includeInactive ? profiles : profiles.filter((profile) => profile.active !== false);
}

export async function fetchWorkingHours(options = {}) {
  const doctorId = normalizeString(options.doctorId);
  const entries = await fetchDoctorAvailabilityFromFirestore();
  return doctorId ? entries.filter((entry) => entry.doctorId === doctorId) : entries;
}

export async function fetchDoctorProfileByUid(uid) {
  const normalizedUid = normalizeString(uid);
  if (!normalizedUid) {
    return null;
  }

  const doctors = await fetchDoctors({ includeInactive: true });
  return doctors.find((doctor) => doctor.uid === normalizedUid) || null;
}

export async function saveDoctorProfile(profileInput) {
  const normalized = mapDoctorProfileRecord(profileInput, profileInput?.doctorId || profileInput?.id || "");
  if (!normalized.doctorId || !normalized.fullName) {
    throw new Error("Doctor profile requires doctorId and fullName.");
  }

  await setDoc(doc(ensureFirestoreDb(), DOCTOR_PROFILES_COLLECTION, normalized.doctorId), {
    doctorId: normalized.doctorId,
    uid: normalized.uid,
    fullName: normalized.fullName,
    specialties: normalized.specialties,
    bio: normalized.bio,
    photoUrl: normalized.photoUrl,
    active: normalized.active,
    dailyCapacity: normalized.dailyCapacity,
    translations: normalized.translations,
    updatedAt: new Date().toISOString(),
  }, { merge: true });

  return normalized;
}

export async function replaceDoctorAvailability(doctorId, entries) {
  const normalizedDoctorId = normalizeString(doctorId);
  if (!normalizedDoctorId) {
    throw new Error("Doctor availability requires doctorId.");
  }

  const normalizedEntries = Array.isArray(entries)
    ? entries
      .map((entry) => mapDoctorAvailabilityRecord({
        ...entry,
        doctorId: normalizedDoctorId,
        id: entry.id || `${normalizedDoctorId}--${entry.entryType || "weekly"}--${entry.dayOfWeek || entry.date || Math.random().toString(36).slice(2, 6)}`,
      }, entry.id))
      .filter((entry) => entry.entryType === "weekly" || entry.entryType === "exception")
    : [];

  const db = ensureFirestoreDb();
  const existingEntriesSnapshot = await getDocs(
    query(collection(db, DOCTOR_AVAILABILITY_COLLECTION), where("doctorId", "==", normalizedDoctorId)),
  );

  await Promise.all(existingEntriesSnapshot.docs.map((docSnapshot) => deleteDoc(docSnapshot.ref)));
  await Promise.all(
    normalizedEntries.map((entry) =>
      setDoc(doc(db, DOCTOR_AVAILABILITY_COLLECTION, entry.id), {
        doctorId: entry.doctorId,
        entryType: entry.entryType,
        dayOfWeek: entry.dayOfWeek,
        date: entry.date,
        startTime: entry.startTime,
        endTime: entry.endTime,
        breaks: entry.breaks,
        enabled: entry.enabled,
        availability: entry.availability || (entry.entryType === "exception" ? "custom" : "open"),
        updatedAt: new Date().toISOString(),
      })),
  );

  return normalizedEntries;
}
