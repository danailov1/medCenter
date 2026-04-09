import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const PROJECT_ID = "medical-center-dev";
const RULES_PATH = join(process.cwd(), "firestore.rules");

let testEnvironment;

function createUserRecord({
  uid,
  role,
  status = "active",
  email,
  fullName,
  doctorId = "",
}) {
  const timestamp = new Date("2026-03-31T08:00:00.000Z").toISOString();
  return {
    uid,
    role,
    status,
    email,
    fullName,
    phone: "",
    doctorId,
    consentToReminders: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastLoginAt: timestamp,
  };
}

async function seedUser(user) {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", user.uid), user);
  });
}

async function seedPublicContent() {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "services", "srv-1"), {
      id: "srv-1",
      name: "Cardiology Consultation",
      category: "Cardiology",
      durationMinutes: 30,
      description: "Clinical assessment and follow-up.",
      active: true,
      updatedAt: "2026-03-31T08:00:00.000Z",
    });
    await setDoc(doc(context.firestore(), "doctorProfiles", "doc-petrov"), {
      doctorId: "doc-petrov",
      uid: "doctor-1",
      fullName: "Dr. Ivan Petrov",
      specialties: ["Cardiology"],
      bio: "Cardiology specialist.",
      active: true,
      dailyCapacity: 12,
      updatedAt: "2026-03-31T08:00:00.000Z",
    });
  });
}

async function seedAppointmentWithSlot({
  appointmentId,
  patientUid,
  patientName,
  patientContact,
  doctorId,
  serviceId,
  date,
  time,
  status = "requested",
  proposedDate = "",
  proposedTime = "",
  proposedByRole = "",
}) {
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "appointments", appointmentId), {
      patientUid,
      patientName,
      patientContact,
      doctorId,
      serviceId,
      date,
      time,
      status,
      ...(proposedDate && proposedTime
        ? {
          proposedDate,
          proposedTime,
          proposedByRole,
          proposedAt: serverTimestamp(),
        }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(context.firestore(), "appointmentSlots", `${doctorId}|${date}|${time}`), {
      appointmentId,
      doctorId,
      date,
      time,
      createdAt: serverTimestamp(),
    });

    if (proposedDate && proposedTime) {
      await setDoc(doc(context.firestore(), "appointmentSlots", `${doctorId}|${proposedDate}|${proposedTime}`), {
        appointmentId,
        doctorId,
        date: proposedDate,
        time: proposedTime,
        createdAt: serverTimestamp(),
      });
    }
  });
}

beforeAll(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(RULES_PATH, "utf8"),
    },
  });
});

function futureTimestamp(minutesAhead = 2) {
  return Timestamp.fromDate(new Date(Date.now() + minutesAhead * 60 * 1000));
}

beforeEach(async () => {
  await testEnvironment.clearFirestore();
  await seedPublicContent();
});

afterAll(async () => {
  if (testEnvironment) {
    await testEnvironment.cleanup();
  }
});

describe("firestore rules", () => {
  it("allows public reads for services and doctor profiles", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();

    await assertSucceeds(getDoc(doc(guestDb, "services", "srv-1")));
    await assertSucceeds(getDoc(doc(guestDb, "doctorProfiles", "doc-petrov")));
  });

  it("allows a user to create their own patient record", async () => {
    const patientDb = testEnvironment.authenticatedContext("patient-1").firestore();

    await assertSucceeds(
      setDoc(doc(patientDb, "users", "patient-1"), createUserRecord({
        uid: "patient-1",
        role: "patient",
        email: "alice@example.com",
        fullName: "Alice A",
      })),
    );
  });

  it("prevents a patient from granting themselves doctor access", async () => {
    const patientDb = testEnvironment.authenticatedContext("patient-1").firestore();

    await assertFails(
      setDoc(doc(patientDb, "users", "patient-1"), createUserRecord({
        uid: "patient-1",
        role: "doctor",
        email: "alice@example.com",
        fullName: "Alice A",
        doctorId: "doc-self",
      })),
    );
  });

  it("allows authenticated patient booking only when appointment, slot, and rate limit are written together", async () => {
    await seedUser(createUserRecord({
      uid: "patient-1",
      role: "patient",
      email: "alice@example.com",
      fullName: "Alice A",
    }));

    const patientDb = testEnvironment.authenticatedContext("patient-1").firestore();
    const batch = writeBatch(patientDb);
    const appointmentReference = doc(patientDb, "appointments", "appt-1");
    const slotReference = doc(patientDb, "appointmentSlots", "doc-petrov|2030-01-02|11:00");
    const rateLimitReference = doc(patientDb, "bookingRateLimits", "patient-1");

    batch.set(appointmentReference, {
      patientUid: "patient-1",
      patientName: "Alice A",
      patientContact: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-1",
      date: "2030-01-02",
      time: "11:00",
      status: "requested",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(slotReference, {
      appointmentId: "appt-1",
      doctorId: "doc-petrov",
      date: "2030-01-02",
      time: "11:00",
      createdAt: serverTimestamp(),
    });
    batch.set(rateLimitReference, {
      patientUid: "patient-1",
      nextAllowedAt: futureTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertSucceeds(batch.commit());
  });

  it("prevents unauthenticated booking attempts", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();

    await assertFails(
      setDoc(doc(guestDb, "appointments", "appt-guest"), {
        patientUid: "guest",
        patientName: "Guest User",
        patientContact: "guest@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-1",
        date: "2030-01-02",
        time: "11:00",
        status: "requested",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("allows only the owning patient or assigned doctor to read an appointment", async () => {
    await seedUser(createUserRecord({
      uid: "patient-1",
      role: "patient",
      email: "alice@example.com",
      fullName: "Alice A",
    }));
    await seedUser(createUserRecord({
      uid: "patient-2",
      role: "patient",
      email: "bob@example.com",
      fullName: "Bob B",
    }));
    await seedUser(createUserRecord({
      uid: "doctor-1",
      role: "doctor",
      doctorId: "doc-petrov",
      email: "doctor@example.com",
      fullName: "Dr. Ivan Petrov",
    }));
    await seedAppointmentWithSlot({
      appointmentId: "appt-read",
      patientUid: "patient-1",
      patientName: "Alice A",
      patientContact: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-1",
      date: "2030-01-02",
      time: "11:00",
    });

    const ownerDb = testEnvironment.authenticatedContext("patient-1").firestore();
    const otherPatientDb = testEnvironment.authenticatedContext("patient-2").firestore();
    const doctorDb = testEnvironment.authenticatedContext("doctor-1").firestore();

    await assertSucceeds(getDoc(doc(ownerDb, "appointments", "appt-read")));
    await assertSucceeds(getDoc(doc(doctorDb, "appointments", "appt-read")));
    await assertFails(getDoc(doc(otherPatientDb, "appointments", "appt-read")));
  });

  it("allows the assigned doctor to approve an appointment", async () => {
    await seedUser(createUserRecord({
      uid: "patient-1",
      role: "patient",
      email: "alice@example.com",
      fullName: "Alice A",
    }));
    await seedUser(createUserRecord({
      uid: "doctor-1",
      role: "doctor",
      doctorId: "doc-petrov",
      email: "doctor@example.com",
      fullName: "Dr. Ivan Petrov",
    }));
    await seedAppointmentWithSlot({
      appointmentId: "appt-approve",
      patientUid: "patient-1",
      patientName: "Alice A",
      patientContact: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-1",
      date: "2030-01-02",
      time: "11:00",
    });

    const doctorDb = testEnvironment.authenticatedContext("doctor-1").firestore();
    const existing = await getDoc(doc(doctorDb, "appointments", "appt-approve"));

    await assertSucceeds(
      setDoc(doc(doctorDb, "appointments", "appt-approve"), {
        ...existing.data(),
        status: "approved",
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("allows the assigned doctor to propose a new time that waits for patient confirmation", async () => {
    await seedUser(createUserRecord({
      uid: "patient-1",
      role: "patient",
      email: "alice@example.com",
      fullName: "Alice A",
    }));
    await seedUser(createUserRecord({
      uid: "doctor-1",
      role: "doctor",
      doctorId: "doc-petrov",
      email: "doctor@example.com",
      fullName: "Dr. Ivan Petrov",
    }));
    await seedAppointmentWithSlot({
      appointmentId: "appt-proposal",
      patientUid: "patient-1",
      patientName: "Alice A",
      patientContact: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-1",
      date: "2030-01-02",
      time: "11:00",
    });

    const doctorDb = testEnvironment.authenticatedContext("doctor-1").firestore();
    const existing = await getDoc(doc(doctorDb, "appointments", "appt-proposal"));
    const batch = writeBatch(doctorDb);

    batch.set(doc(doctorDb, "appointmentSlots", "doc-petrov|2030-01-02|11:30"), {
      appointmentId: "appt-proposal",
      doctorId: "doc-petrov",
      date: "2030-01-02",
      time: "11:30",
      createdAt: serverTimestamp(),
    });
    batch.set(doc(doctorDb, "appointments", "appt-proposal"), {
      ...existing.data(),
      status: "pending_patient_confirmation",
      proposedDate: "2030-01-02",
      proposedTime: "11:30",
      proposedByRole: "doctor",
      proposedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertSucceeds(batch.commit());
  });

  it("allows a patient to update their own appointment and cancel it", async () => {
    await seedUser(createUserRecord({
      uid: "patient-1",
      role: "patient",
      email: "alice@example.com",
      fullName: "Alice A",
    }));
    await seedAppointmentWithSlot({
      appointmentId: "appt-cancel",
      patientUid: "patient-1",
      patientName: "Alice A",
      patientContact: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-1",
      date: "2030-01-03",
      time: "12:00",
    });

    const patientDb = testEnvironment.authenticatedContext("patient-1").firestore();
    const existing = await getDoc(doc(patientDb, "appointments", "appt-cancel"));

    await assertSucceeds(
      setDoc(doc(patientDb, "appointments", "appt-cancel"), {
        ...existing.data(),
        status: "canceled",
        canceledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("allows doctors to manage only their own availability", async () => {
    await seedUser(createUserRecord({
      uid: "doctor-1",
      role: "doctor",
      doctorId: "doc-petrov",
      email: "doctor@example.com",
      fullName: "Dr. Ivan Petrov",
    }));
    await seedUser(createUserRecord({
      uid: "doctor-2",
      role: "doctor",
      doctorId: "doc-other",
      email: "other@example.com",
      fullName: "Dr. Elena Georgieva",
    }));

    const assignedDoctorDb = testEnvironment.authenticatedContext("doctor-1").firestore();
    const otherDoctorDb = testEnvironment.authenticatedContext("doctor-2").firestore();

    const availabilityPayload = {
      doctorId: "doc-petrov",
      entryType: "weekly",
      dayOfWeek: "Mon",
      startTime: "09:00",
      endTime: "17:00",
      breaks: [],
      enabled: true,
      availability: "open",
      updatedAt: "2026-03-31T08:00:00.000Z",
    };

    await assertSucceeds(
      setDoc(doc(assignedDoctorDb, "doctorAvailability", "doc-petrov--weekly--Mon"), availabilityPayload),
    );

    await assertFails(
      setDoc(doc(otherDoctorDb, "doctorAvailability", "doc-petrov--weekly--Mon"), availabilityPayload),
    );
  });

  it("allows only super admin to list users, update clinic config, and write audit logs", async () => {
    await seedUser(createUserRecord({
      uid: "admin-1",
      role: "super_admin",
      email: "admin@example.com",
      fullName: "Super Admin",
    }));
    await seedUser(createUserRecord({
      uid: "patient-1",
      role: "patient",
      email: "alice@example.com",
      fullName: "Alice A",
    }));

    const adminDb = testEnvironment.authenticatedContext("admin-1").firestore();
    const patientDb = testEnvironment.authenticatedContext("patient-1").firestore();

    await assertSucceeds(getDocs(collection(adminDb, "users")));
    await assertFails(getDocs(collection(patientDb, "users")));

    await assertSucceeds(
      setDoc(doc(adminDb, "clinicConfig", "default"), {
        id: "default",
        clinicName: "MediCore Center",
        urgentLine: "+359 888 123 456",
        receptionHoursLabel: "Mon-Fri, 08:00-18:30",
        guestBookingEnabled: false,
        bookingLeadHours: 24,
        cancellationWindowHours: 12,
        averageResponseTime: "Same-day confirmation",
        updatedAt: "2026-03-31T08:00:00.000Z",
      }),
    );

    await assertSucceeds(
      setDoc(doc(adminDb, "roleAuditLogs", "audit-1"), {
        actorUid: "admin-1",
        actorRole: "super_admin",
        targetUid: "doctor-1",
        targetDoctorId: "doc-petrov",
        action: "doctor_account_created",
        details: "doctor@example.com",
        timestamp: "2026-03-31T08:00:00.000Z",
      }),
    );

    await assertFails(
      setDoc(doc(patientDb, "clinicConfig", "default"), {
        id: "default",
        clinicName: "Wrong",
        urgentLine: "",
        receptionHoursLabel: "",
        guestBookingEnabled: false,
        bookingLeadHours: 0,
        cancellationWindowHours: 0,
        averageResponseTime: "",
      }),
    );
  });
});
