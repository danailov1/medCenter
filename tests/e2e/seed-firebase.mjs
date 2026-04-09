import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";
import process from "node:process";
import { applySeedToFirestore, clearAllAuthUsers, clearCollection, upsertSeedAuthUsers } from "../../scripts/lib/firebase-seed-apply.mjs";
import { loadFirebaseSeedData } from "../../scripts/lib/firebase-seed-data.mjs";

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "medical-center-dev";

function readEnv(name, fallback = "") {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : fallback;
}

function readServiceAccount() {
  const inline = readEnv("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (inline) {
    return JSON.parse(inline);
  }

  const path = readEnv("FIREBASE_SERVICE_ACCOUNT_PATH");
  if (path) {
    return JSON.parse(readFileSync(path, "utf8"));
  }

  return null;
}

function initializeAdminApp() {
  if (getApps().length > 0) {
    return getApps()[0];
  }

  const serviceAccount = readServiceAccount();
  if (serviceAccount) {
    return initializeApp({
      credential: cert(serviceAccount),
      projectId: PROJECT_ID,
    });
  }

  return initializeApp({ projectId: PROJECT_ID });
}

async function main() {
  process.env.FIRESTORE_EMULATOR_HOST = EMULATOR_HOST;
  process.env.FIREBASE_AUTH_EMULATOR_HOST = readEnv("FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099");
  initializeAdminApp();
  const db = getFirestore();
  const seedData = loadFirebaseSeedData();

  await clearCollection(db, "appointments");
  await clearCollection(db, "appointmentSlots");
  await clearCollection(db, "bookingRateLimits");
  await clearCollection(db, "users");
  await clearCollection(db, "services");
  await clearCollection(db, "doctorProfiles");
  await clearCollection(db, "doctorAvailability");
  await clearCollection(db, "clinicConfig");
  await clearCollection(db, "roleAuditLogs");

  await clearAllAuthUsers();
  await applySeedToFirestore(db, seedData, { merge: false });
  await upsertSeedAuthUsers(seedData.users);
  await getAuth().listUsers(1);
  console.log("[seed:e2e] seeded firestore emulator data");
}

main().catch((error) => {
  console.error("[seed:e2e] failed", error);
  process.exitCode = 1;
});
