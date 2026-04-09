import { readFileSync } from "node:fs";
import process from "node:process";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { loadFirebaseSeedData } from "./lib/firebase-seed-data.mjs";
import { applySeedToFirestore, upsertSeedAuthUsers } from "./lib/firebase-seed-apply.mjs";

const CONTENT_COLLECTIONS = ["users", "services", "doctorProfiles", "doctorAvailability", "clinicConfig", "auth"];

function readEnv(name, fallback = "") {
  const value = process.env[name];
  if (typeof value !== "string") {
    return fallback;
  }

  return value.trim();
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

  throw new Error("Missing service account. Set FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_PATH.");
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

function isApplyEnabled() {
  return readEnv("SEED_APPLY", "false").toLowerCase() === "true";
}

async function runSeedWorkflow() {
  const app = initializeAdminApp();
  const db = getFirestore(app);
  const apply = isApplyEnabled();
  const seedData = loadFirebaseSeedData();

  const summary = {
    apply,
    projectId: app.options.projectId || "",
    seedPath: seedData.seedPath,
    seedVersion: seedData.seedVersion,
    collections: CONTENT_COLLECTIONS,
    users: seedData.users.length,
    services: seedData.services.length,
    doctorProfiles: seedData.doctorProfiles.length,
    doctorAvailability: seedData.doctorAvailability.length,
  };

  console.log("[seed:content] summary", summary);

  if (!apply) {
    console.log("[seed:content] dry-run mode. Set SEED_APPLY=true to write documents.");
    return;
  }

  await applySeedToFirestore(db, seedData);
  await upsertSeedAuthUsers(seedData.users);
  console.log("[seed:content] seed apply completed.");
}

runSeedWorkflow().catch((error) => {
  console.error("[seed:content] workflow failed", error);
  process.exitCode = 1;
});
