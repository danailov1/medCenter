import { getAuth } from "firebase-admin/auth";

function buildUserFirestoreRecord(user, seedVersion, generatedAt) {
  return {
    uid: user.uid,
    role: user.role,
    status: user.status,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    doctorId: user.doctorId,
    consentToReminders: user.consentToReminders,
    createdAt: user.createdAt || generatedAt,
    updatedAt: generatedAt,
    lastLoginAt: user.lastLoginAt || "",
    seedVersion,
    seedUpdatedAt: generatedAt,
  };
}

function buildServiceFirestoreRecord(service, seedVersion, generatedAt) {
  return {
    ...service,
    seedVersion,
    seedUpdatedAt: generatedAt,
    updatedAt: generatedAt,
  };
}

function buildDoctorProfileFirestoreRecord(profile, seedVersion, generatedAt) {
  return {
    doctorId: profile.doctorId,
    uid: profile.uid,
    fullName: profile.fullName,
    specialties: profile.specialties,
    bio: profile.bio,
    photoUrl: profile.photoUrl,
    active: profile.active,
    dailyCapacity: profile.dailyCapacity,
    seedVersion,
    seedUpdatedAt: generatedAt,
    updatedAt: generatedAt,
  };
}

function buildDoctorAvailabilityFirestoreRecord(entry, seedVersion, generatedAt) {
  return {
    doctorId: entry.doctorId,
    entryType: entry.entryType,
    dayOfWeek: entry.dayOfWeek,
    date: entry.date,
    startTime: entry.startTime,
    endTime: entry.endTime,
    breaks: entry.breaks,
    enabled: entry.enabled,
    availability: entry.availability,
    seedVersion,
    seedUpdatedAt: generatedAt,
    updatedAt: generatedAt,
  };
}

function buildClinicConfigFirestoreRecord(clinicConfig, seedVersion, generatedAt) {
  return {
    ...clinicConfig,
    seedVersion,
    seedUpdatedAt: generatedAt,
    updatedAt: generatedAt,
  };
}

export async function upsertSeedAuthUsers(users) {
  const auth = getAuth();

  await Promise.all(users.map(async (user) => {
    const payload = {
      uid: user.uid,
      email: user.email,
      password: user.password,
      displayName: user.fullName,
      disabled: user.status !== "active",
    };

    try {
      await auth.updateUser(user.uid, payload);
    } catch (error) {
      if (error?.code === "auth/user-not-found") {
        await auth.createUser(payload);
        return;
      }

      throw error;
    }
  }));
}

export async function clearAllAuthUsers() {
  const auth = getAuth();
  let nextPageToken = undefined;

  do {
    const page = await auth.listUsers(1000, nextPageToken);
    const userUids = page.users.map((user) => user.uid);
    if (userUids.length) {
      await auth.deleteUsers(userUids);
    }

    nextPageToken = page.pageToken;
  } while (nextPageToken);
}

export async function clearCollection(db, collectionName) {
  const snapshot = await db.collection(collectionName).get();
  if (snapshot.empty) {
    return;
  }

  const batch = db.batch();
  snapshot.docs.forEach((docSnapshot) => {
    batch.delete(docSnapshot.ref);
  });
  await batch.commit();
}

export async function applySeedToFirestore(db, seedData, options = {}) {
  const merge = options.merge !== false;
  const batch = db.batch();

  seedData.users.forEach((user) => {
    batch.set(
      db.collection("users").doc(user.uid),
      buildUserFirestoreRecord(user, seedData.seedVersion, seedData.generatedAt),
      { merge },
    );
  });

  seedData.services.forEach((service) => {
    batch.set(
      db.collection("services").doc(service.id),
      buildServiceFirestoreRecord(service, seedData.seedVersion, seedData.generatedAt),
      { merge },
    );
  });

  seedData.doctorProfiles.forEach((profile) => {
    batch.set(
      db.collection("doctorProfiles").doc(profile.doctorId),
      buildDoctorProfileFirestoreRecord(profile, seedData.seedVersion, seedData.generatedAt),
      { merge },
    );
  });

  seedData.doctorAvailability.forEach((entry) => {
    batch.set(
      db.collection("doctorAvailability").doc(entry.id),
      buildDoctorAvailabilityFirestoreRecord(entry, seedData.seedVersion, seedData.generatedAt),
      { merge },
    );
  });

  batch.set(
    db.collection("clinicConfig").doc(seedData.clinicConfig.id),
    buildClinicConfigFirestoreRecord(seedData.clinicConfig, seedData.seedVersion, seedData.generatedAt),
    { merge },
  );

  await batch.commit();
}
