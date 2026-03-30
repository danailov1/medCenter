const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyCSAdtybmmZmCYk7HKWE_wt_YqQxN3prW8",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "medcencter.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "medcencter",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "medcencter.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "161005164454",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:161005164454:web:b5aec53b8c2fab672c6167",
};

const hasFirebaseConfig = Boolean(
  firebaseConfig.apiKey
    && firebaseConfig.authDomain
    && firebaseConfig.projectId
    && firebaseConfig.appId,
);

const explicitFirebaseToggle = String(import.meta.env.VITE_USE_FIREBASE || "").toLowerCase();
const isTestRuntime = import.meta.env.MODE === "test" || Boolean(import.meta.env.VITEST);
const useFirebase = explicitFirebaseToggle
  ? explicitFirebaseToggle === "true"
  : (isTestRuntime ? false : hasFirebaseConfig);

export const appEnvironment = {
  useFirebase,
  firebaseConfig,
};
