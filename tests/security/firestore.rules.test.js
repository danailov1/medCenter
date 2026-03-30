import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Timestamp,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { beforeAll, beforeEach, afterAll, describe, it } from "vitest";

const PROJECT_ID = "medical-center-dev";
const RULES_PATH = join(process.cwd(), "firestore.rules");

let testEnvironment;

function futureRateLimitTimestamp(minutesAhead = 2) {
  return Timestamp.fromDate(new Date(Date.now() + minutesAhead * 60 * 1000));
}

beforeAll(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(RULES_PATH, "utf8"),
    },
  });
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
});

afterAll(async () => {
  await testEnvironment.cleanup();
});

describe("firestore rules", () => {
  it("allows public read of services", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "services", "srv-1"), {
        name: "Cardiology consult",
        active: true,
      });
    });

    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(guestDb, "services", "srv-1")));
  });

  it("denies unauthenticated appointment reads", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), {
        patientName: "Alice A",
        patientContact: "alice@example.com",
        patientContactRateLimitKey: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: "2030-01-01",
        time: "11:00",
        consentAccepted: true,
        privacyNoticeVersion: "2026-03",
        consentAcceptedAt: serverTimestamp(),
        status: "requested",
        createdAt: serverTimestamp(),
      });
    });

    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(guestDb, "appointments", "appt-1")));
  });

  it("denies creating appointment without matching slot write", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();

    await assertFails(
      setDoc(doc(guestDb, "appointments", "appt-1"), {
        patientName: "Alice A",
        patientContact: "alice@example.com",
        patientContactRateLimitKey: "alice@example.com",
        doctorId: "doc-petrov",
        serviceId: "srv-cardiology-consult",
        date: "2030-01-01",
        time: "11:00",
        consentAccepted: true,
        privacyNoticeVersion: "2026-03",
        consentAcceptedAt: serverTimestamp(),
        status: "requested",
        createdAt: serverTimestamp(),
      }),
    );
  });

  it("allows guest booking only when appointment and slot are created atomically", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const appointmentReference = doc(guestDb, "appointments", "appt-1");
    const slotReference = doc(guestDb, "appointmentSlots", "doc-petrov|2030-01-01|11:00");
    const rateLimitReference = doc(guestDb, "bookingRateLimits", "alice@example.com");
    const batch = writeBatch(guestDb);

    batch.set(appointmentReference, {
      patientName: "Alice A",
      patientContact: "alice@example.com",
      patientContactRateLimitKey: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: "2030-01-01",
      time: "11:00",
      consentAccepted: true,
      privacyNoticeVersion: "2026-03",
      consentAcceptedAt: serverTimestamp(),
      status: "requested",
      createdAt: serverTimestamp(),
    });

    batch.set(slotReference, {
      appointmentId: "appt-1",
      doctorId: "doc-petrov",
      date: "2030-01-01",
      time: "11:00",
      createdAt: serverTimestamp(),
    });

    batch.set(rateLimitReference, {
      patientContactKey: "alice@example.com",
      nextAllowedAt: futureRateLimitTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertSucceeds(batch.commit());
  });

  it("prevents taking an already occupied slot", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointmentSlots", "doc-petrov|2030-01-01|11:00"), {
        appointmentId: "appt-existing",
        doctorId: "doc-petrov",
        date: "2030-01-01",
        time: "11:00",
        createdAt: serverTimestamp(),
      });
    });

    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const appointmentReference = doc(guestDb, "appointments", "appt-2");
    const slotReference = doc(guestDb, "appointmentSlots", "doc-petrov|2030-01-01|11:00");
    const rateLimitReference = doc(guestDb, "bookingRateLimits", "bob@example.com");
    const batch = writeBatch(guestDb);

    batch.set(appointmentReference, {
      patientName: "Bob B",
      patientContact: "bob@example.com",
      patientContactRateLimitKey: "bob@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: "2030-01-01",
      time: "11:00",
      consentAccepted: true,
      privacyNoticeVersion: "2026-03",
      consentAcceptedAt: serverTimestamp(),
      status: "requested",
      createdAt: serverTimestamp(),
    });

    batch.set(slotReference, {
      appointmentId: "appt-2",
      doctorId: "doc-petrov",
      date: "2030-01-01",
      time: "11:00",
      createdAt: serverTimestamp(),
    });

    batch.set(rateLimitReference, {
      patientContactKey: "bob@example.com",
      nextAllowedAt: futureRateLimitTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertFails(batch.commit());
  });

  it("denies direct slot creation without matching appointment", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const slotReference = doc(guestDb, "appointmentSlots", "doc-petrov|2030-01-01|11:00");

    await assertFails(
      setDoc(slotReference, {
        appointmentId: "appt-missing",
        doctorId: "doc-petrov",
        date: "2030-01-01",
        time: "11:00",
        createdAt: serverTimestamp(),
      }),
    );
  });

  it("rejects malformed date and time values", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const appointmentReference = doc(guestDb, "appointments", "appt-3");
    const slotReference = doc(guestDb, "appointmentSlots", "doc-petrov|01-01-2030|25:99");
    const rateLimitReference = doc(guestDb, "bookingRateLimits", "carol@example.com");
    const batch = writeBatch(guestDb);

    batch.set(appointmentReference, {
      patientName: "Carol C",
      patientContact: "carol@example.com",
      patientContactRateLimitKey: "carol@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: "01-01-2030",
      time: "25:99",
      consentAccepted: true,
      privacyNoticeVersion: "2026-03",
      consentAcceptedAt: serverTimestamp(),
      status: "requested",
      createdAt: serverTimestamp(),
    });

    batch.set(slotReference, {
      appointmentId: "appt-3",
      doctorId: "doc-petrov",
      date: "01-01-2030",
      time: "25:99",
      createdAt: serverTimestamp(),
    });

    batch.set(rateLimitReference, {
      patientContactKey: "carol@example.com",
      nextAllowedAt: futureRateLimitTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertFails(batch.commit());
  });

  it("rejects booking create when consent is not accepted", async () => {
    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const appointmentReference = doc(guestDb, "appointments", "appt-4");
    const slotReference = doc(guestDb, "appointmentSlots", "doc-petrov|2030-01-01|12:00");
    const rateLimitReference = doc(guestDb, "bookingRateLimits", "dana@example.com");
    const batch = writeBatch(guestDb);

    batch.set(appointmentReference, {
      patientName: "Dana D",
      patientContact: "dana@example.com",
      patientContactRateLimitKey: "dana@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: "2030-01-01",
      time: "12:00",
      consentAccepted: false,
      privacyNoticeVersion: "2026-03",
      consentAcceptedAt: serverTimestamp(),
      status: "requested",
      createdAt: serverTimestamp(),
    });

    batch.set(slotReference, {
      appointmentId: "appt-4",
      doctorId: "doc-petrov",
      date: "2030-01-01",
      time: "12:00",
      createdAt: serverTimestamp(),
    });

    batch.set(rateLimitReference, {
      patientContactKey: "dana@example.com",
      nextAllowedAt: futureRateLimitTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertFails(batch.commit());
  });

  it("rejects booking when contact rate-limit window is still active", async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "bookingRateLimits", "alice@example.com"), {
        patientContactKey: "alice@example.com",
        nextAllowedAt: Timestamp.fromDate(new Date(Date.now() + 10 * 60 * 1000)),
        updatedAt: serverTimestamp(),
      });
    });

    const guestDb = testEnvironment.unauthenticatedContext().firestore();
    const appointmentReference = doc(guestDb, "appointments", "appt-5");
    const slotReference = doc(guestDb, "appointmentSlots", "doc-petrov|2030-01-01|13:00");
    const rateLimitReference = doc(guestDb, "bookingRateLimits", "alice@example.com");
    const batch = writeBatch(guestDb);

    batch.set(appointmentReference, {
      patientName: "Alice A",
      patientContact: "alice@example.com",
      patientContactRateLimitKey: "alice@example.com",
      doctorId: "doc-petrov",
      serviceId: "srv-cardiology-consult",
      date: "2030-01-01",
      time: "13:00",
      consentAccepted: true,
      privacyNoticeVersion: "2026-03",
      consentAcceptedAt: serverTimestamp(),
      status: "requested",
      createdAt: serverTimestamp(),
    });

    batch.set(slotReference, {
      appointmentId: "appt-5",
      doctorId: "doc-petrov",
      date: "2030-01-01",
      time: "13:00",
      createdAt: serverTimestamp(),
    });

    batch.set(rateLimitReference, {
      patientContactKey: "alice@example.com",
      nextAllowedAt: futureRateLimitTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await assertFails(batch.commit());
  });
});