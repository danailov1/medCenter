import { readFileSync } from "node:fs";
import process from "node:process";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { Timestamp, getFirestore } from "firebase-admin/firestore";

const APPOINTMENTS_COLLECTION = "appointments";
const APPOINTMENT_SLOTS_COLLECTION = "appointmentSlots";
const BOOKING_RATE_LIMITS_COLLECTION = "bookingRateLimits";

function readEnv(name, fallback = "") {
  const value = process.env[name];
  if (typeof value !== "string") {
    return fallback;
  }

  return value.trim();
}

function parsePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value || "").trim(), 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

function readServiceAccount() {
  const inline = readEnv("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (inline) {
    return JSON.parse(inline);
  }

  const path = readEnv("FIREBASE_SERVICE_ACCOUNT_PATH");
  if (path) {
    const raw = readFileSync(path, "utf8");
    return JSON.parse(raw);
  }

  throw new Error(
    "Missing service account. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_PATH.",
  );
}

function initializeAdminApp() {
  if (getApps().length > 0) {
    return getApps()[0];
  }

  const serviceAccount = readServiceAccount();
  return initializeApp({
    credential: cert(serviceAccount),
    projectId: readEnv("FIREBASE_PROJECT_ID") || serviceAccount.project_id,
  });
}

function isDryRunEnabled() {
  return readEnv("RETENTION_DRY_RUN", "true").toLowerCase() !== "false";
}

function buildCutoffTimestamp(retentionDays) {
  const nowMs = Date.now();
  const retentionWindowMs = retentionDays * 24 * 60 * 60 * 1000;
  return Timestamp.fromMillis(nowMs - retentionWindowMs);
}

async function collectExpiredCanceledAppointments(db, retentionDays) {
  const cutoff = buildCutoffTimestamp(retentionDays);
  const snapshot = await db
    .collection(APPOINTMENTS_COLLECTION)
    .where("canceledAt", "<=", cutoff)
    .get();

  return snapshot.docs.filter((docSnapshot) => String(docSnapshot.data()?.status || "") === "canceled");
}

async function collectExpiredBookingRateLimits(db, retentionDays) {
  const cutoff = buildCutoffTimestamp(retentionDays);
  const snapshot = await db
    .collection(BOOKING_RATE_LIMITS_COLLECTION)
    .where("nextAllowedAt", "<=", cutoff)
    .get();

  return snapshot.docs;
}

function chunkArray(items, chunkSize) {
  const chunks = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize));
  }

  return chunks;
}

async function deleteInBatches(db, docRefs, batchLimit = 400) {
  const batches = chunkArray(docRefs, batchLimit);
  for (const refs of batches) {
    const batch = db.batch();
    refs.forEach((ref) => {
      batch.delete(ref);
    });

    await batch.commit();
  }
}

async function runRetentionCleanup() {
  const retentionDays = parsePositiveInteger(readEnv("RETENTION_DAYS"), 90);
  const rateLimitRetentionDays = parsePositiveInteger(readEnv("RATE_LIMIT_RETENTION_DAYS"), 7);
  const dryRun = isDryRunEnabled();

  initializeAdminApp();
  const db = getFirestore();

  const expiredAppointments = await collectExpiredCanceledAppointments(db, retentionDays);
  const expiredRateLimits = await collectExpiredBookingRateLimits(db, rateLimitRetentionDays);

  const appointmentRefs = [];
  const slotRefs = [];

  expiredAppointments.forEach((docSnapshot) => {
    const data = docSnapshot.data();
    const doctorId = String(data.doctorId || "").trim();
    const date = String(data.date || "").trim();
    const time = String(data.time || "").trim();

    appointmentRefs.push(docSnapshot.ref);
    if (doctorId && date && time) {
      const slotId = `${doctorId}|${date}|${time}`;
      slotRefs.push(db.collection(APPOINTMENT_SLOTS_COLLECTION).doc(slotId));
    }
  });

  const rateLimitRefs = expiredRateLimits.map((docSnapshot) => docSnapshot.ref);

  const summary = {
    retentionDays,
    rateLimitRetentionDays,
    dryRun,
    appointmentsToDelete: appointmentRefs.length,
    slotsToDelete: slotRefs.length,
    rateLimitsToDelete: rateLimitRefs.length,
  };

  console.log("[retention] summary", summary);

  if (dryRun) {
    console.log("[retention] dry-run enabled; no documents were deleted.");
    return;
  }

  await deleteInBatches(db, appointmentRefs);
  await deleteInBatches(db, slotRefs);
  await deleteInBatches(db, rateLimitRefs);

  console.log("[retention] cleanup complete.");
}

runRetentionCleanup().catch((error) => {
  console.error("[retention] cleanup failed", error);
  process.exitCode = 1;
});
