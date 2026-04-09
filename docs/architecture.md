# Architecture

## Overview

MediCore Center is a client-rendered medical portal built as a single-page application. There is no custom Node API or framework server in the request path. The browser talks directly to Firebase Auth and Cloud Firestore, and operational scripts use the Firebase Admin SDK for out-of-band maintenance.

## Runtime Shape

```text
index.html
  -> src/app/bootstrap.js
     -> feature services
        -> feature repositories
           -> Firebase client / Firestore
```

The application has two UI shells:

- Public shell: landing page, search, doctor cards, service catalog, clinic hours, auth entry points.
- Portal shell: authenticated workspace that swaps between patient, doctor, and super admin views.

## Main Layers

### 1. Entry and UI Shell

- `index.html` defines the full DOM skeleton for the public sections and role-based portal sections.
- `src/styles/` contains global tokens, layout rules, and component/page CSS.
- `src/app/bootstrap.js` is the orchestration layer. It owns:
  - global UI state
  - DOM element lookup
  - event wiring
  - view switching
  - async data loading
  - toast/feedback flow
  - theme and locale synchronization

This file is currently the architectural hotspot of the repo. Most application coordination lives there.

### 2. Feature Modules

Each feature follows a lightweight service-oriented split under `src/features/`:

- `service.js`: business workflows and role-aware rules
- `repository.js`: Firestore access or feature-specific data retrieval
- `view.js`: HTML rendering helpers for DOM injection
- `validators.js`: input validation and derived availability logic
- `controller.js`: thin glue where needed

Current feature areas:

- `appointments`
- `auth`
- `doctors`
- `services`
- `search`

### 3. Cross-Cutting Modules

- `src/i18n/`: translation dictionary, locale state, localized content helpers
- `src/firebase/`: Firebase client bootstrap and appointment transaction adapter
- `src/services/telemetry.js`: browser-side event dispatch into `window.dataLayer`
- `src/services/toast.js`: toast notifications
- `src/utils/date-time.js`: date normalization, slot math, lead-time checks

### 4. Firebase Boundary

Firebase is the only runtime backend:

- Firebase Auth handles account creation, sign-in, sign-out, and current-user state.
- Firestore stores users, doctor profiles, availability, services, clinic config, appointments, slot locks, rate limits, and audit logs.
- Firestore security rules enforce role boundaries and write constraints.

Appointments use transactional Firestore writes through `src/firebase/appointments-adapter.js` to keep the appointment record, slot lock, and booking rate-limit record in sync.

### 5. Operations and Admin Path

The `scripts/` directory contains operational workflows that do not run inside the browser:

- content seeding
- Auth user upserts
- retention cleanup for canceled appointments and booking rate limits
- local test-server orchestration for Playwright

These scripts use `firebase-admin` and require service-account credentials when writing to non-emulator environments.

## Role Model

- `public`: can browse content and open auth flows
- `patient`: self-registers, manages profile, books, cancels, reschedules, accepts or declines proposed changes
- `doctor`: signs in with managed credentials, views own queue, manages availability, approves or rejects requests, proposes reschedules
- `super_admin`: manages staff access, doctor profiles, services, clinic policy, and role audit logs

## Booking Lifecycle

1. Patient signs in.
2. Booking form loads doctors, services, working hours, and clinic policy.
3. Validators confirm doctor availability, service duration fit, lead-time policy, consent, and anti-bot fields.
4. Firestore transaction creates:
   - `appointments/{id}`
   - `appointmentSlots/{doctorId|date|time}`
   - `bookingRateLimits/{patientUid}`
5. Doctors or super admins approve, reject, cancel, or propose a new slot.
6. Patients can accept or decline proposed reschedules.

## Architectural Constraints

- The app is intentionally framework-light, but `src/app/bootstrap.js` is large and tightly coupled to the DOM.
- There is no router; navigation relies on sections, anchors, and portal view toggling.
- Most rendering is string-based DOM injection, so UI regressions are best caught by Playwright coverage rather than type safety.
- Firebase rules are part of the architecture, not an afterthought. Write behavior depends on rule-compliant document shapes.
