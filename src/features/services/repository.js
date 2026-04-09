import { collection, getDocs, query, setDoc, where, doc } from "firebase/firestore";
import { getFirestoreDb } from "../../firebase/client.js";
import { normalizeTranslations } from "../../i18n/content.js";

const SERVICES_COLLECTION = "services";
const SERVICE_TRANSLATION_SCHEMA = {
  name: "string",
  category: "string",
  description: "string",
};

function normalizeString(value) {
  return String(value || "").trim();
}

function mapServiceRecord(service, fallbackId = "") {
  return {
    id: normalizeString(service.id || fallbackId),
    name: normalizeString(service.name),
    category: normalizeString(service.category),
    durationMinutes: Number(service.durationMinutes || 0),
    description: normalizeString(service.description),
    active: service.active !== false,
    translations: normalizeTranslations(service.translations, SERVICE_TRANSLATION_SCHEMA),
  };
}

function ensureFirestoreDb() {
  const db = getFirestoreDb();
  if (!db) {
    throw new Error("Firestore is not initialized.");
  }

  return db;
}

async function fetchServicesFromFirestore(category) {
  const servicesReference = collection(ensureFirestoreDb(), SERVICES_COLLECTION);
  const servicesQuery = category && category !== "all"
    ? query(servicesReference, where("active", "==", true), where("category", "==", category))
    : query(servicesReference, where("active", "==", true));

  const snapshot = await getDocs(servicesQuery);
  return snapshot.docs.map((docSnapshot) => mapServiceRecord(docSnapshot.data(), docSnapshot.id));
}

export async function fetchServices(category) {
  return fetchServicesFromFirestore(category);
}

export async function fetchAllServices() {
  const snapshot = await getDocs(collection(ensureFirestoreDb(), SERVICES_COLLECTION));
  return snapshot.docs.map((docSnapshot) => mapServiceRecord(docSnapshot.data(), docSnapshot.id));
}

export async function fetchServiceCategories() {
  const services = await fetchServices("all");
  const categories = new Set(services.map((item) => item.category).filter(Boolean));
  return ["all", ...categories];
}

export async function saveService(serviceInput) {
  const normalized = mapServiceRecord(serviceInput, serviceInput?.id);
  if (!normalized.id || !normalized.name || !normalized.category) {
    throw new Error("Service requires id, name, and category.");
  }

  await setDoc(doc(ensureFirestoreDb(), SERVICES_COLLECTION, normalized.id), {
    ...normalized,
    updatedAt: new Date().toISOString(),
  }, { merge: true });

  return normalized;
}
