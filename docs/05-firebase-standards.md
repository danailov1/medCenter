# Firebase Standards and Best Practices

## 1. Firebase services in scope

Use only services needed by requirements:
- Firebase Hosting (frontend deploy)
- Firestore (main data store)
- Firebase Auth (optional but recommended for patient identity)
- Cloud Functions (optional for trusted server-side logic)

## 2. Environment strategy

- Separate Firebase projects for `dev` and `prod`.
- Keep environment mapping in `.firebaserc`.
- Never run production tests against production user data.

## 3. Firestore data model (baseline)

Proposed collections:

- `services`
  - name, description, category, durationMinutes, active
- `doctors`
  - fullName, specialties[], bio, photoUrl, active
- `workingHours`
  - doctorId, dayOfWeek, startTime, endTime, breaks[]
- `appointments`
  - patientName, patientContact, doctorId, serviceId, date, time, status, createdAt
- `searchIndex` (optional denormalized helper)
  - type, title, tags, refId

Rules:
- store timestamps in UTC
- keep IDs stable and predictable
- avoid deeply nested arrays/maps for query-heavy fields

## 4. Query and indexing strategy

- Design queries first, then data shape.
- Add composite indexes for planned filters/sorts.
- Prefer pagination for large lists.
- Avoid N+1 query patterns by selective denormalization.

## 5. Security rules baseline

- Deny by default.
- Explicitly allow read/write with strict conditions.
- Validate required fields, types, and value constraints in rules.
- Appointment writes must validate:
  - allowed status transitions
  - allowed date/time format
  - ownership or authenticated role for updates/cancels

## 6. Auth and roles

Minimum role model:
- anonymous/guest: read public content, request appointment creation if allowed
- patient: manage own appointments
- admin/staff: manage doctors, schedules, services

Role assignment should be trusted (custom claims or secured role records), never from raw client input.

## 7. Booking consistency and conflict prevention

- Prevent double booking for same doctor/date/time.
- Use transaction/batched write where needed.
- Re-check availability at commit time, not only at UI selection time.

## 8. Cloud Functions usage

Use Functions for operations that must not rely on client trust:
- privileged writes
- notification pipelines
- appointment conflict enforcement if rules become too complex
- audit logging

## 9. Observability and operations

- Enable Firebase logs and monitor failed writes/rules denials.
- Track key events:
  - appointment created
  - appointment canceled
  - search used
  - booking errors

## 10. Cost and performance controls

- Keep read counts low via query design and caching.
- Use narrow document reads and targeted listeners.
- Avoid unbounded real-time listeners on large collections.

## 11. Privacy and compliance mindset

- Collect only necessary personal data.
- Define data retention policy for appointments.
- Avoid storing sensitive medical records unless compliance scope is explicitly planned.
- Show privacy notice for personal contact data collection.

## 12. Firebase definition of done

A feature is Firebase-ready when:
- data model is documented
- rules are implemented and tested
- indexes are created
- conflict handling is defined
- failure paths are user-visible and recoverable
