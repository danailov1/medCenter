import { deleteApp, initializeApp } from "firebase/app";
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  inMemoryPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { appEnvironment } from "../../config/environment.js";
import { getFirebaseAuth } from "../../firebase/client.js";
import { t } from "../../i18n/index.js";
import { fetchDoctors, saveDoctorProfile } from "../doctors/repository.js";
import {
  fetchClinicConfig,
  fetchRoleAuditLogs,
  fetchUserRecord,
  listStaffRecords,
  recordRoleAuditLog,
  saveClinicConfig,
  saveUserRecord,
} from "./repository.js";

const listeners = new Set();

let authState = createPublicAuthState();
let firebaseSubscriptionInitialized = false;

function createPublicAuthState(feedbackMessage = "") {
  return {
    status: "anonymous",
    isAuthenticated: false,
    role: "public",
    uid: "",
    doctorId: "",
    displayName: t("common.visitor"),
    fullName: "",
    email: "",
    phone: "",
    patientContact: "",
    profileStatus: "",
    feedbackMessage,
  };
}

function createLoadingAuthState() {
  return {
    ...createPublicAuthState(),
    status: "loading",
    feedbackMessage: "",
  };
}

function normalizeString(value) {
  return String(value || "").trim();
}

function validateEmail(email) {
  return /\S+@\S+\.\S+/.test(normalizeString(email));
}

function validatePassword(password) {
  return normalizeString(password).length >= 6;
}

function normalizeRole(role) {
  const normalized = normalizeString(role).toLowerCase();
  if (normalized === "staff") {
    return "doctor";
  }

  if (normalized === "admin") {
    return "super_admin";
  }

  if (["public", "patient", "doctor", "super_admin"].includes(normalized)) {
    return normalized;
  }

  return "public";
}

function slugify(value) {
  return normalizeString(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function mapUserRecordToAuthState(userRecord, feedbackMessage = "") {
  if (!userRecord) {
    return createPublicAuthState(feedbackMessage);
  }

  const fullName = normalizeString(userRecord.fullName);
  const email = normalizeString(userRecord.email).toLowerCase();
  const phone = normalizeString(userRecord.phone);

  return {
    status: "authenticated",
    isAuthenticated: true,
    role: normalizeRole(userRecord.role || "patient"),
    uid: normalizeString(userRecord.uid),
    doctorId: normalizeString(userRecord.doctorId),
    displayName: fullName || email || "User",
    fullName,
    email,
    phone,
    patientContact: phone || email,
    profileStatus: normalizeString(userRecord.status || "active") || "active",
    feedbackMessage,
  };
}

function setAuthState(nextState) {
  authState = nextState;
  listeners.forEach((listener) => listener(getAuthState()));
}

function readAuthEnv(name, fallback = "") {
  const value = import.meta.env[name];
  return typeof value === "string" ? value.trim() : fallback;
}

function readAuthEmulatorPort() {
  const parsed = Number.parseInt(readAuthEnv("VITE_FIREBASE_AUTH_EMULATOR_PORT", "9099"), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 9099;
}

function connectManagedAuthToEmulatorIfConfigured(auth) {
  const host = readAuthEnv("VITE_FIREBASE_AUTH_EMULATOR_HOST");
  if (!host) {
    return;
  }

  connectAuthEmulator(auth, `http://${host}:${readAuthEmulatorPort()}`, {
    disableWarnings: true,
  });
}

function mapAuthErrorMessage(error, fallbackMessage) {
  const code = normalizeString(error?.code).toLowerCase();
  if (!code) {
    return fallbackMessage;
  }

  if (code.includes("email-already-in-use")) {
    return t("authService.emailExists");
  }

  if (code.includes("invalid-email")) {
    return t("authService.invalidEmail");
  }

  if (code.includes("weak-password")) {
    return t("authService.weakPassword");
  }

  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) {
    return t("authService.invalidCredentials");
  }

  if (code.includes("too-many-requests")) {
    return t("authService.tooManyRequests");
  }

  if (code.includes("network-request-failed")) {
    return t("authService.networkIssue");
  }

  return fallbackMessage;
}

async function persistLastLogin(userRecord) {
  if (!userRecord?.uid) {
    return;
  }

  try {
    await saveUserRecord(userRecord.uid, {
      ...userRecord,
      lastLoginAt: new Date().toISOString(),
    });
  } catch (error) {
    console.warn("Last-login sync failed", error);
  }
}

async function syncFirebaseUser(user) {
  if (!user) {
    setAuthState(createPublicAuthState());
    return;
  }

  const userRecord = await fetchUserRecord(user.uid);
  if (!userRecord) {
    const auth = getFirebaseAuth();
    setAuthState(createPublicAuthState(t("authService.accessProfileMissing")));
    if (auth) {
      await signOut(auth);
    }
    return;
  }

  if (normalizeString(userRecord.status) !== "active") {
    const auth = getFirebaseAuth();
    setAuthState(createPublicAuthState(t("authService.accountInactive")));
    if (auth) {
      await signOut(auth);
    }
    return;
  }

  setAuthState(mapUserRecordToAuthState(userRecord));
  await persistLastLogin(userRecord);
}

function ensureFirebaseSubscription() {
  if (!appEnvironment.useFirebase || firebaseSubscriptionInitialized) {
    return;
  }

  const auth = getFirebaseAuth();
  if (!auth) {
    return;
  }

  firebaseSubscriptionInitialized = true;
  setAuthState(createLoadingAuthState());

  onAuthStateChanged(auth, async (user) => {
    try {
      await syncFirebaseUser(user);
    } catch (error) {
      console.error("Failed to sync auth state", error);
      setAuthState(createPublicAuthState(t("authService.sessionVerifyFailed")));
    }
  });
}

async function createManagedFirebaseUser(email, password, fullName) {
  const isolatedAppName = `medicore-managed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const isolatedApp = initializeApp(appEnvironment.firebaseConfig, isolatedAppName);
  const isolatedAuth = initializeAuth(isolatedApp, {
    persistence: inMemoryPersistence,
  });
  connectManagedAuthToEmulatorIfConfigured(isolatedAuth);

  try {
    const credential = await createUserWithEmailAndPassword(isolatedAuth, email, password);
    if (fullName) {
      await updateProfile(credential.user, { displayName: fullName });
    }

    return credential.user.uid;
  } finally {
    try {
      await signOut(isolatedAuth);
    } catch {
      // Ignore cleanup errors from the isolated managed-account flow.
    }

    await deleteApp(isolatedApp);
  }
}

async function requireSuperAdmin() {
  const current = getAuthState();
  if (current.role !== "super_admin" || !current.isAuthenticated) {
    throw new Error(t("authService.superAdminOnly"));
  }

  return current;
}

export function getAuthState() {
  return {
    ...authState,
    role: normalizeRole(authState.role),
  };
}

export function subscribeAuthState(listener) {
  listeners.add(listener);
  ensureFirebaseSubscription();
  listener(getAuthState());

  return () => {
    listeners.delete(listener);
  };
}

export async function registerPatient({ fullName, email, password, phone }) {
  const normalizedFullName = normalizeString(fullName);
  const normalizedEmail = normalizeString(email).toLowerCase();
  const normalizedPhone = normalizeString(phone);
  const normalizedPassword = normalizeString(password);

  if (normalizedFullName.length < 2) {
    return {
      isSuccess: false,
      authState: getAuthState(),
      message: t("authService.enterFullName"),
    };
  }

  if (!validateEmail(normalizedEmail)) {
    return {
      isSuccess: false,
      authState: getAuthState(),
      message: t("authService.invalidEmail"),
    };
  }

  if (!validatePassword(normalizedPassword)) {
    return {
      isSuccess: false,
      authState: getAuthState(),
      message: t("authService.weakPassword"),
    };
  }

  try {
    const auth = getFirebaseAuth();
    if (!auth) {
      throw new Error("Firebase Auth is not initialized.");
    }

    const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, normalizedPassword);
    await updateProfile(credential.user, { displayName: normalizedFullName });
    await saveUserRecord(credential.user.uid, {
      uid: credential.user.uid,
      role: "patient",
      status: "active",
      email: normalizedEmail,
      fullName: normalizedFullName,
      phone: normalizedPhone,
      doctorId: "",
      consentToReminders: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    });

    const userRecord = await fetchUserRecord(credential.user.uid);
    const nextState = mapUserRecordToAuthState(userRecord, t("authService.registerPatientSuccess"));
    setAuthState(nextState);
    return {
      isSuccess: true,
      authState: nextState,
      message: t("authService.registerPatientSuccess"),
    };
  } catch (error) {
    console.error("Patient registration failed", error);
    return {
      isSuccess: false,
      authState: getAuthState(),
      message: mapAuthErrorMessage(error, t("authService.registerPatientFailed")),
    };
  }
}

export async function signInWithCredentials({ email, password }) {
  const normalizedEmail = normalizeString(email).toLowerCase();
  const normalizedPassword = normalizeString(password);

  if (!validateEmail(normalizedEmail) || !validatePassword(normalizedPassword)) {
    return {
      isSuccess: false,
      authState: getAuthState(),
      message: t("authService.validEmailAndPassword"),
    };
  }

  try {
    const auth = getFirebaseAuth();
    if (!auth) {
      return {
        isSuccess: false,
        authState: getAuthState(),
        message: t("authService.disabled"),
      };
    }

    const credential = await signInWithEmailAndPassword(auth, normalizedEmail, normalizedPassword);
    const userRecord = await fetchUserRecord(credential.user.uid);
    if (!userRecord || normalizeString(userRecord.status) !== "active") {
      await signOut(auth);
      return {
        isSuccess: false,
        authState: getAuthState(),
        message: t("authService.accountNotActive"),
      };
    }

    const nextState = mapUserRecordToAuthState(userRecord, t("authService.signInSuccess"));
    setAuthState(nextState);
    await persistLastLogin(userRecord);

    return {
      isSuccess: true,
      authState: nextState,
      message: t("authService.signInSuccess"),
    };
  } catch (error) {
    console.error("Credential sign-in failed", error);
    return {
      isSuccess: false,
      authState: getAuthState(),
      message: mapAuthErrorMessage(error, t("authService.invalidCredentials")),
    };
  }
}

export async function signOutCurrentUser() {
  try {
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth);
    }
  } catch (error) {
    console.error("Sign-out failed", error);
  } finally {
    setAuthState(createPublicAuthState(t("authService.signOutSuccess")));
  }

  return {
    isSuccess: true,
    authState: getAuthState(),
    message: t("authService.signOutSuccess"),
  };
}

export async function updateCurrentUserProfile({ fullName, phone, consentToReminders }) {
  const current = getAuthState();
  if (!current.isAuthenticated) {
    return {
      isSuccess: false,
      authState: current,
      message: t("authService.signInFirst"),
    };
  }

  const userRecord = await fetchUserRecord(current.uid);
  if (!userRecord) {
    return {
      isSuccess: false,
      authState: current,
      message: t("authService.profileMissing"),
    };
  }

  const normalizedFullName = normalizeString(fullName);
  if (normalizedFullName.length < 2) {
    return {
      isSuccess: false,
      authState: current,
      message: t("authService.validFullName"),
    };
  }

  const nextRecord = {
    ...userRecord,
    fullName: normalizedFullName,
    phone: normalizeString(phone),
    consentToReminders: consentToReminders === true,
    updatedAt: new Date().toISOString(),
  };

  try {
    await saveUserRecord(current.uid, nextRecord);
    const auth = getFirebaseAuth();
    if (auth?.currentUser) {
      await updateProfile(auth.currentUser, { displayName: normalizedFullName });
    }

    const nextState = mapUserRecordToAuthState(nextRecord, t("authService.profileUpdated"));
    setAuthState(nextState);
    return {
      isSuccess: true,
      authState: nextState,
      message: t("authService.profileUpdated"),
    };
  } catch (error) {
    console.error("Profile update failed", error);
    return {
      isSuccess: false,
      authState: current,
      message: t("authService.saveProfileFailed"),
    };
  }
}

export async function createDoctorStaffAccount({ fullName, email, password, specialties, bio }) {
  const current = await requireSuperAdmin();
  const normalizedFullName = normalizeString(fullName);
  const normalizedEmail = normalizeString(email).toLowerCase();
  const normalizedPassword = normalizeString(password);
  const normalizedSpecialties = Array.isArray(specialties)
    ? specialties.map((value) => normalizeString(value)).filter(Boolean)
    : normalizeString(specialties)
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
  const normalizedBio = normalizeString(bio);

  if (normalizedFullName.length < 2) {
    return {
      isSuccess: false,
      message: t("authService.doctorFullNameRequired"),
    };
  }

  if (!validateEmail(normalizedEmail)) {
    return {
      isSuccess: false,
      message: t("authService.validDoctorEmail"),
    };
  }

  if (!validatePassword(normalizedPassword)) {
    return {
      isSuccess: false,
      message: t("authService.doctorPasswordWeak"),
    };
  }

  const doctorId = `doc-${slugify(normalizedFullName) || Math.random().toString(36).slice(2, 6)}`;

  try {
    const uid = await createManagedFirebaseUser(normalizedEmail, normalizedPassword, normalizedFullName);

    await saveUserRecord(uid, {
      uid,
      role: "doctor",
      status: "active",
      email: normalizedEmail,
      fullName: normalizedFullName,
      phone: "",
      doctorId,
      consentToReminders: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    await saveDoctorProfile({
      doctorId,
      uid,
      fullName: normalizedFullName,
      specialties: normalizedSpecialties,
      bio: normalizedBio,
      active: true,
      dailyCapacity: 12,
    });

    await recordRoleAuditLog({
      actorUid: current.uid,
      actorRole: current.role,
      targetUid: uid,
      targetDoctorId: doctorId,
      action: "doctor_account_created",
      details: normalizedEmail,
    });

    return {
      isSuccess: true,
      message: t("authService.doctorAccountCreated"),
      user: {
        uid,
        role: "doctor",
        email: normalizedEmail,
        fullName: normalizedFullName,
        doctorId,
      },
    };
  } catch (error) {
    console.error("Doctor account creation failed", error);
    return {
      isSuccess: false,
      message: mapAuthErrorMessage(error, t("authService.doctorAccountCreateFailed")),
    };
  }
}

export async function updateStaffAccess(targetUid, updates) {
  const current = await requireSuperAdmin();
  const userRecord = await fetchUserRecord(targetUid);
  if (!userRecord) {
    return {
      isSuccess: false,
      message: t("authService.staffNotFound"),
    };
  }

  const nextStatus = normalizeString(updates?.status || userRecord.status || "active") || "active";
  const nextRole = normalizeRole(updates?.role || userRecord.role || "doctor");

  try {
    await saveUserRecord(targetUid, {
      ...userRecord,
      status: nextStatus,
      role: nextRole,
      updatedAt: new Date().toISOString(),
    });

    if (userRecord.doctorId) {
      const existingDoctorProfile = (await fetchDoctors({ includeInactive: true }))
        .find((doctor) => doctor.doctorId === userRecord.doctorId);
      await saveDoctorProfile({
        doctorId: userRecord.doctorId,
        uid: userRecord.uid,
        fullName: updates?.fullName || existingDoctorProfile?.fullName || userRecord.fullName,
        specialties: updates?.specialties || existingDoctorProfile?.specialties || [],
        bio: updates?.bio || existingDoctorProfile?.bio || "",
        active: nextStatus === "active" && nextRole === "doctor",
        dailyCapacity: Number(updates?.dailyCapacity || existingDoctorProfile?.dailyCapacity || 12),
      });
    }

    await recordRoleAuditLog({
      actorUid: current.uid,
      actorRole: current.role,
      targetUid,
      targetDoctorId: userRecord.doctorId,
      action: "staff_access_updated",
      details: `${nextRole}:${nextStatus}`,
    });

    return {
      isSuccess: true,
      message: t("authService.staffAccessUpdated"),
    };
  } catch (error) {
    console.error("Staff access update failed", error);
    return {
      isSuccess: false,
      message: t("authService.staffAccessUpdateFailed"),
    };
  }
}

export async function listStaffDirectory() {
  const [staffUsers] = await Promise.all([
    listStaffRecords(),
    requireSuperAdmin(),
  ]);

  return staffUsers;
}

export async function loadClinicConfiguration() {
  return fetchClinicConfig();
}

export async function saveClinicConfiguration(configInput) {
  await requireSuperAdmin();
  return saveClinicConfig(configInput);
}

export async function loadRoleAuditLogs(limitCount = 24) {
  await requireSuperAdmin();
  return fetchRoleAuditLogs(limitCount);
}

export function signInAsGuest() {
  const nextState = createPublicAuthState(t("authService.publicModeActive"));
  setAuthState(nextState);
  return {
    isSuccess: true,
    authState: nextState,
    message: nextState.feedbackMessage,
  };
}

export function signInAsPatient() {
  return {
    isSuccess: false,
    authState: getAuthState(),
    message: t("authService.legacyPatientRemoved"),
  };
}

export function signInAsStaff() {
  return {
    isSuccess: false,
    authState: getAuthState(),
    message: t("authService.legacyStaffRemoved"),
  };
}
