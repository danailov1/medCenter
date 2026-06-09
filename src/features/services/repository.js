import { collection, getDocs, query, setDoc, where, doc } from "firebase/firestore";
import { getFirestoreDb } from "../../firebase/client.js";
import { normalizeTranslations } from "../../i18n/content.js";
import { normalizeString } from "../../utils/normalize.js";

const SERVICES_COLLECTION = "services";
const SERVICE_TRANSLATION_SCHEMA = {
  name: "string",
  category: "string",
  description: "string",
};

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
  return getFirestoreDb();
}

async function fetchServicesFromFirestore(category) {
  const db = ensureFirestoreDb();
  if (!db) return [];
  const ref = collection(db, SERVICES_COLLECTION);
  const q = category && category !== "all"
    ? query(ref, where("active", "==", true), where("category", "==", category))
    : query(ref, where("active", "==", true));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapServiceRecord(d.data(), d.id));
}

export async function fetchServices(category) {
  return fetchServicesFromFirestore(category);
}

export async function fetchAllServices() {
  const db = ensureFirestoreDb();
  if (!db) return [];
  const snapshot = await getDocs(collection(db, SERVICES_COLLECTION));
  return snapshot.docs.map((d) => mapServiceRecord(d.data(), d.id));
}

export async function fetchServiceCategories() {
  const services = await fetchServices("all");
  return ["all", ...new Set(services.map((s) => s.category).filter(Boolean))];
}

export async function saveService(serviceInput) {
  const db = ensureFirestoreDb();
  if (!db) return null;
  const normalized = mapServiceRecord(serviceInput, serviceInput?.id);
  if (!normalized.id || !normalized.name || !normalized.category) throw new Error("Service requires id, name, and category.");
  await setDoc(doc(db, SERVICES_COLLECTION, normalized.id), { ...normalized, updatedAt: new Date().toISOString() }, { merge: true });
  return normalized;
}
