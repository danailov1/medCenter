import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { normalizeTranslations } from "../../src/i18n/content.js";

const DEFAULT_SEED_DATA_PATH = "firebase/seed-data/default.json";
const DEFAULT_CLINIC_CONFIG_DOC_ID = "default";
const SERVICE_TRANSLATION_SCHEMA = {
  name: "string",
  category: "string",
  description: "string",
};
const DOCTOR_TRANSLATION_SCHEMA = {
  fullName: "string",
  specialties: "list",
  bio: "string",
};
const CLINIC_CONFIG_TRANSLATION_SCHEMA = {
  clinicName: "string",
  receptionHoursLabel: "string",
  averageResponseTime: "string",
};

function readEnv(name, fallback = "") {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : fallback;
}

function resolveSeedDataPath() {
  const configuredPath = readEnv("FIREBASE_SEED_DATA_PATH", DEFAULT_SEED_DATA_PATH);
  return resolve(process.cwd(), configuredPath);
}

function readSeedFile() {
  const seedPath = resolveSeedDataPath();
  const raw = JSON.parse(readFileSync(seedPath, "utf8"));
  return { seedPath, raw };
}

function normalizeString(value) {
  return String(value || "").trim();
}

function normalizeBoolean(value) {
  return value === true;
}

function normalizeNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeStringList(value) {
  return Array.isArray(value)
    ? value.map((item) => normalizeString(item)).filter(Boolean)
    : [];
}

function normalizeUserRecord(user, generatedAt) {
  return {
    uid: normalizeString(user.uid),
    role: normalizeString(user.role),
    status: normalizeString(user.status) || "active",
    email: normalizeString(user.email).toLowerCase(),
    password: normalizeString(user.password),
    fullName: normalizeString(user.fullName),
    phone: normalizeString(user.phone),
    doctorId: normalizeString(user.doctorId),
    consentToReminders: normalizeBoolean(user.consentToReminders),
    createdAt: normalizeString(user.createdAt) || generatedAt,
    updatedAt: generatedAt,
    lastLoginAt: normalizeString(user.lastLoginAt),
  };
}

function normalizeServiceRecord(service) {
  return {
    id: normalizeString(service.id),
    name: normalizeString(service.name),
    category: normalizeString(service.category),
    durationMinutes: normalizeNumber(service.durationMinutes, 0),
    description: normalizeString(service.description),
    active: service.active !== false,
    translations: normalizeTranslations(service.translations, SERVICE_TRANSLATION_SCHEMA),
  };
}

function normalizeDoctorProfileRecord(profile) {
  return {
    doctorId: normalizeString(profile.doctorId || profile.id),
    uid: normalizeString(profile.uid),
    fullName: normalizeString(profile.fullName),
    specialties: normalizeStringList(profile.specialties),
    bio: normalizeString(profile.bio),
    photoUrl: normalizeString(profile.photoUrl),
    active: profile.active !== false,
    dailyCapacity: normalizeNumber(profile.dailyCapacity, 12),
    translations: normalizeTranslations(profile.translations, DOCTOR_TRANSLATION_SCHEMA),
  };
}

function normalizeDoctorAvailabilityRecord(entry) {
  const doctorId = normalizeString(entry.doctorId);
  const entryType = normalizeString(entry.entryType || "weekly") || "weekly";
  const dayOfWeek = normalizeString(entry.dayOfWeek);
  const date = normalizeString(entry.date);
  const id = normalizeString(entry.id || `${doctorId}--${entryType}--${dayOfWeek || date}`);

  return {
    id,
    doctorId,
    entryType,
    dayOfWeek,
    date,
    startTime: normalizeString(entry.startTime),
    endTime: normalizeString(entry.endTime),
    breaks: normalizeStringList(entry.breaks),
    enabled: entry.enabled !== false,
    availability: normalizeString(entry.availability || (entryType === "exception" ? "custom" : "open")) || "open",
  };
}

function normalizeClinicConfigRecord(config) {
  return {
    id: DEFAULT_CLINIC_CONFIG_DOC_ID,
    clinicName: normalizeString(config?.clinicName),
    urgentLine: normalizeString(config?.urgentLine),
    receptionHoursLabel: normalizeString(config?.receptionHoursLabel),
    guestBookingEnabled: normalizeBoolean(config?.guestBookingEnabled),
    bookingLeadHours: normalizeNumber(config?.bookingLeadHours, 0),
    cancellationWindowHours: normalizeNumber(config?.cancellationWindowHours, 0),
    averageResponseTime: normalizeString(config?.averageResponseTime),
    translations: normalizeTranslations(config?.translations, CLINIC_CONFIG_TRANSLATION_SCHEMA),
  };
}

function assertRequired(record, fieldNames, label) {
  fieldNames.forEach((fieldName) => {
    if (!normalizeString(record[fieldName])) {
      throw new Error(`Seed ${label} is missing required field "${fieldName}".`);
    }
  });
}

export function loadFirebaseSeedData() {
  const { seedPath, raw } = readSeedFile();
  const generatedAt = new Date().toISOString();
  const users = Array.isArray(raw.users)
    ? raw.users.map((user) => normalizeUserRecord(user, generatedAt))
    : [];
  const usersByDoctorId = new Map(
    users
      .filter((user) => user.role === "doctor" && user.doctorId)
      .map((user) => [user.doctorId, user.uid]),
  );
  const services = Array.isArray(raw.services)
    ? raw.services.map(normalizeServiceRecord)
    : [];
  const doctorProfiles = Array.isArray(raw.doctorProfiles)
    ? raw.doctorProfiles.map((profile) => {
      const normalized = normalizeDoctorProfileRecord(profile);
      return {
        ...normalized,
        uid: normalized.uid || usersByDoctorId.get(normalized.doctorId) || "",
      };
    })
    : [];
  const doctorAvailability = Array.isArray(raw.doctorAvailability)
    ? raw.doctorAvailability.map(normalizeDoctorAvailabilityRecord)
    : [];
  const clinicConfig = normalizeClinicConfigRecord(raw.clinicConfig);
  const seedVersion = normalizeString(raw?.metadata?.seedVersion) || "firebase-seed";

  users.forEach((user) => assertRequired(user, ["uid", "role", "email", "password", "fullName"], "user"));
  services.forEach((service) => assertRequired(service, ["id", "name", "category"], "service"));
  doctorProfiles.forEach((profile) => assertRequired(profile, ["doctorId", "fullName"], "doctor profile"));
  doctorAvailability.forEach((entry) => assertRequired(entry, ["id", "doctorId", "entryType"], "doctor availability"));

  return {
    seedPath,
    seedVersion,
    generatedAt,
    users,
    services,
    doctorProfiles,
    doctorAvailability,
    clinicConfig,
  };
}
