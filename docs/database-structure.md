# Database Structure

## Overview

The runtime database is Cloud Firestore. The browser reads and writes directly to Firestore through the Firebase Web SDK, and security rules enforce role-level access and document shape constraints.

Primary collections:

- `users`
- `doctorProfiles`
- `doctorAvailability`
- `services`
- `clinicConfig`
- `appointments`
- `appointmentSlots`
- `bookingRateLimits`
- `roleAuditLogs`

## Collection Reference

### `users/{uid}`

Purpose: identity, role, and profile record for every authenticated user.

Key fields:

- `uid`
- `role`: `patient`, `doctor`, `super_admin`
- `status`: `active`, `disabled`, `revoked`
- `email`
- `fullName`
- `phone`
- `doctorId`
- `consentToReminders`
- `createdAt`
- `updatedAt`
- `lastLoginAt`

Access summary:

- Patients can create and update only their own patient record.
- Super admins can create and update any valid user record.
- Only super admins can list all users.

### `doctorProfiles/{doctorId}`

Purpose: public doctor profile data and operational capacity metadata.

Key fields:

- `doctorId`
- `uid`
- `fullName`
- `specialties`
- `bio`
- `photoUrl`
- `active`
- `dailyCapacity`
- `translations`
- `updatedAt`

Access summary:

- Public read access.
- Only super admins can create or update.

### `doctorAvailability/{entryId}`

Purpose: recurring weekly schedule templates and date-specific overrides.

Key fields:

- `doctorId`
- `entryType`: `weekly` or `exception`
- `dayOfWeek`
- `date`
- `startTime`
- `endTime`
- `breaks`
- `enabled`
- `availability`: commonly `open`, `custom`, or `closed`
- `updatedAt`

ID convention:

- Weekly entries: `{doctorId}--weekly--{day}`
- Exception entries: `{doctorId}--exception--{date}`

Access summary:

- Public read access.
- Doctors can manage only their own availability.
- Super admins can manage all availability documents.

### `services/{serviceId}`

Purpose: bookable catalog.

Key fields:

- `id`
- `name`
- `category`
- `durationMinutes`
- `description`
- `active`
- `translations`
- `updatedAt`

Access summary:

- Public read access.
- Only super admins can create or update.

### `clinicConfig/default`

Purpose: clinic-wide policy and public copy configuration.

Key fields:

- `clinicName`
- `urgentLine`
- `receptionHoursLabel`
- `guestBookingEnabled`
- `bookingLeadHours`
- `cancellationWindowHours`
- `averageResponseTime`
- `translations`
- `updatedAt`

Access summary:

- Public read access.
- Only super admins can create or update.

### `appointments/{appointmentId}`

Purpose: patient booking requests and their lifecycle.

Key fields:

- `patientUid`
- `patientName`
- `patientContact`
- `doctorId`
- `serviceId`
- `date`
- `time`
- `status`
- `rejectionReason`
- `proposedDate`
- `proposedTime`
- `proposedByRole`
- `createdAt`
- `updatedAt`
- `approvedAt`
- `canceledAt`
- `rejectedAt`
- `proposedAt`

Observed statuses in the codebase:

- `requested`
- `approved`
- `rejected`
- `canceled`
- `pending_patient_confirmation`

Access summary:

- Patients can create their own appointments.
- Patients can read and manage only their own appointments, subject to policy windows.
- Doctors can read and manage appointments assigned to their `doctorId`.
- Super admins can read and manage all appointments.

### `appointmentSlots/{doctorId|date|time}`

Purpose: pessimistic slot lock to prevent double-booking.

Key fields:

- `appointmentId`
- `doctorId`
- `date`
- `time`
- `createdAt`

ID convention:

- `{doctorId}|{YYYY-MM-DD}|{HH:mm}`

Access summary:

- Created only when the related appointment exists in the same valid write flow.
- Read is limited to active users or users who can manage the linked appointment.
- Deleted when a slot is released during cancellation or reschedule logic.

### `bookingRateLimits/{patientUid}`

Purpose: short-lived throttle record for booking attempts.

Key fields:

- `patientUid`
- `nextAllowedAt`
- `updatedAt`

Access summary:

- Patients can create or update only their own rate-limit document.
- Patients can read only their own record.
- No public listing or deletion.

### `roleAuditLogs/{auditId}`

Purpose: super-admin audit trail for access and role changes.

Key fields:

- `actorUid`
- `actorRole`
- `targetUid`
- `targetDoctorId`
- `action`
- `details`
- `timestamp`

Access summary:

- Only super admins can read or create.
- Update and delete are disabled.

## Relationships

```text
users.uid ---------------------------> appointments.patientUid
users.doctorId ----------------------> doctorProfiles.doctorId
doctorProfiles.doctorId -------------> doctorAvailability.doctorId
doctorProfiles.doctorId -------------> appointments.doctorId
services.id -------------------------> appointments.serviceId
appointments.id ---------------------> appointmentSlots.appointmentId
users.uid ---------------------------> bookingRateLimits.patientUid
```

## Seed Source

Baseline content lives in `firebase/seed-data/default.json`.

The seed workflow populates:

- `users`
- `services`
- `doctorProfiles`
- `doctorAvailability`
- `clinicConfig/default`
- Firebase Auth users

## Rule-Driven Constraints Worth Knowing

- Booking writes are only valid when appointment, slot lock, and rate-limit updates are consistent.
- A patient cannot self-upgrade to doctor or super admin.
- Public catalog reads are intentionally open for `services`, `doctorProfiles`, `doctorAvailability`, and `clinicConfig`.
- The Firestore rules validate many field names and types, so schema drift will break writes quickly.
