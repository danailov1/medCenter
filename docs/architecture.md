# Architecture

## Overview

Client-rendered medical SPA with no custom API layer. The browser talks directly to Firebase Auth and Cloud Firestore. Operational scripts use the Firebase Admin SDK for out-of-band maintenance.

## Runtime Shape

```
index.html
  -> src/app/bootstrap.js (orchestrator)
     -> src/app/render/ (DOM rendering)
     -> src/app/handlers/ (event handlers)
     -> feature services
        -> feature repositories
           -> Firebase client / Firestore
```

The application has two UI shells:

- **Public shell**: landing page, search, doctor cards, service catalog, clinic hours, auth entry points
- **Portal shell**: authenticated workspace — patient, doctor, and super admin views

## Module Layers

### 1. Application Core (`src/app/`)

| Module | Responsibility |
|--------|---------------|
| `bootstrap.js` | Orchestration: theme init, locale sync, auth subscription, event binding, initial data load |
| `state.js` | Global state object, DOM element references, utility/formatting helpers |
| `theme.js` | Theme persistence, toggle, and toggle-state rendering |
| `render/index.js` | All DOM rendering: public pages, portal shell, appointment cards, admin panels |
| `handlers/index.js` | All event handlers: form submits, appointment actions, admin CRUD |

### 2. Feature Modules (`src/features/`)

Each feature follows a consistent split:

- **`service.js`** — Business workflows and role-aware rules
- **`repository.js`** — Firestore access or feature-specific data retrieval
- **`view.js`** — HTML rendering helpers for DOM injection
- **`validators.js`** — Input validation and derived availability logic
- **`controller.js`** — Thin glue where needed

Feature areas: `appointments`, `auth`, `doctors`, `services`, `search`

### 3. Cross-Cutting Modules

- **`src/i18n/`** — Translation dictionary (EN/BG), locale state, localized content helpers
- **`src/firebase/`** — Firebase client bootstrap and appointment transaction adapter
- **`src/services/`** — Toast notifications and telemetry dispatch
- **`src/utils/`** — Date normalization, slot math, lead-time checks

### 4. Firebase Boundary

Firebase is the only runtime backend:

- **Auth** — Account creation, sign-in, sign-out, current-user state
- **Firestore** — Users, doctor profiles, availability, services, clinic config, appointments, slot locks, rate limits, audit logs
- **Security rules** — Role boundaries and write constraints enforced in `firestore.rules`

Appointments use transactional Firestore writes through `src/firebase/appointments-adapter.js` to keep appointment records, slot locks, and booking rate-limits in sync.

## Role Model

| Role | Capabilities |
|------|-------------|
| `public` | Browse content, open auth flows |
| `patient` | Self-register, manage profile, book/cancel/reschedule appointments |
| `doctor` | Managed credentials, own queue, availability mgmt, approve/reject/propose reschedule |
| `super_admin` | Staff access, doctor profiles, services, clinic policy, audit logs |

## Booking Lifecycle

1. Patient signs in
2. Booking form loads doctors, services, working hours, and clinic policy
3. Validators confirm availability, duration fit, lead-time policy, consent
4. Firestore transaction creates `appointments/{id}`, `appointmentSlots/{key}`, `bookingRateLimits/{uid}`
5. Doctor/admin approves, rejects, cancels, or proposes a new slot
6. Patient accepts or declines proposed reschedules

## Constraints

- Framework-light by design; no router (sections + anchors + view toggling)
- String-based DOM injection; UI regressions caught by Playwright E2E tests
- Firebase rules are first-class architecture — write behavior depends on rule-compliant document shapes
