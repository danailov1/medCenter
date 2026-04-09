import { appEnvironment } from "../config/environment.js";
import { initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
} from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

let firebaseClient = null;
let firestoreEmulatorConnected = false;
let authEmulatorConnected = false;
const AUTH_PERSISTENCE_LAYERS = [
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
];

function readEnvValue(name) {
  const value = import.meta.env[name];
  return typeof value === "string" ? value.trim() : "";
}

function readEmulatorPort() {
  const rawValue = readEnvValue("VITE_FIREBASE_EMULATOR_PORT");
  const parsed = Number.parseInt(rawValue, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 8080;
}

function readAuthEmulatorPort() {
  const rawValue = readEnvValue("VITE_FIREBASE_AUTH_EMULATOR_PORT");
  const parsed = Number.parseInt(rawValue, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 9099;
}

function connectFirestoreToEmulatorIfConfigured(db) {
  const host = readEnvValue("VITE_FIREBASE_EMULATOR_HOST");
  if (!host || firestoreEmulatorConnected) {
    return;
  }

  connectFirestoreEmulator(db, host, readEmulatorPort());
  firestoreEmulatorConnected = true;
}

function connectAuthToEmulatorIfConfigured(auth) {
  const host = readEnvValue("VITE_FIREBASE_AUTH_EMULATOR_HOST");
  if (!host || authEmulatorConnected) {
    return;
  }

  connectAuthEmulator(auth, `http://${host}:${readAuthEmulatorPort()}`, {
    disableWarnings: true,
  });
  authEmulatorConnected = true;
}

function createFirebaseClient() {
  const app = initializeApp(appEnvironment.firebaseConfig);
  const auth = initializeAuth(app, {
    persistence: AUTH_PERSISTENCE_LAYERS,
  });
  const db = getFirestore(app);
  connectAuthToEmulatorIfConfigured(auth);
  connectFirestoreToEmulatorIfConfigured(db);

  return { app, auth, db };
}

export function getFirebaseClient() {
  if (!appEnvironment.useFirebase) {
    return null;
  }

  if (!firebaseClient) {
    firebaseClient = createFirebaseClient();
  }

  return firebaseClient;
}

export function getFirestoreDb() {
  const client = getFirebaseClient();
  return client?.db || null;
}

export function getFirebaseAuth() {
  const client = getFirebaseClient();
  return client?.auth || null;
}
