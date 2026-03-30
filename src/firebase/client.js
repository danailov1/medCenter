import { appEnvironment } from "../config/environment.js";
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

let firebaseClient = null;

function createFirebaseClient() {
  const app = initializeApp(appEnvironment.firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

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
