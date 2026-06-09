# MediCore Center

**Clinical portal** — a role-based medical center SPA for patients, doctors, and administrators. Built with vanilla JavaScript, Firebase Auth, and Cloud Firestore.

---

## Quick start

```bash
npm install          # install dependencies
npm run dev          # start dev server at localhost:5173
npm run build        # production build → dist/
npm run lint         # eslint check
```

## Prerequisites

- **Node.js** >= 20
- **Firebase project** (optional for development — works with emulators)
- **Java JDK 17+** (required for Firebase emulators)

## Environment

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `VITE_USE_FIREBASE` | No | — | Set to `true` to connect real Firebase (else emulator) |
| `VITE_FIREBASE_PROJECT_ID` | No | `medical-center-dev` | Firebase project for emulator mode |
| `VITE_FIREBASE_EMULATOR_HOST` | No | `127.0.0.1` | Firestore emulator host |
| `VITE_FIREBASE_EMULATOR_PORT` | No | `8080` | Firestore emulator port |
| `VITE_FIREBASE_AUTH_EMULATOR_HOST` | No | `127.0.0.1` | Auth emulator host |
| `VITE_FIREBASE_AUTH_EMULATOR_PORT` | No | `9099` | Auth emulator port |

## Testing

```bash
npm run test:unit           # unit + integration (Vitest)
npm run test:rules          # Firestore rules
npm run test:e2e            # Playwright browser tests
npm run test:a11y           # Accessibility audit
npm run test:perf           # Performance budget
```

## Operations

```bash
npm run seed:content          # dry-run content seed
npm run seed:content:apply    # apply seed data
npm run retention:cleanup         # dry-run retention cleanup
npm run retention:cleanup:apply   # apply retention cleanup
```

## Documentation

| Doc | What it covers |
|-----|---------------|
| [Architecture](docs/architecture.md) | Module layout, data flow, role model, booking lifecycle |
| [Design System](docs/design-system/design-system.html) | Tokens, components, typography, patterns, quality rules |
| [Database](docs/database-structure.md) | Firestore collections, field shapes, indexes, security rules |
| [Testing](docs/testing.md) | Test strategy, layers, commands, code coverage |
| [Operations](docs/operations.md) | Dev setup, seeding, retention, CI, deployment |
| [Tech Stack](docs/tech-stack.md) | Framework decisions, dependencies, conventions |
| [Repo Structure](docs/repo-structure.md) | Directory tree, file purposes, codebase stats |

## Features

- **Public landing** — search doctors, browse services, view clinic hours
- **Patient portal** — register, book, reschedule, cancel, manage profile
- **Doctor portal** — manage availability, approve/reject requests, propose reschedules
- **Admin portal** — staff management, doctor profiles, service catalog, clinic config, audit logs
- **i18n** — English + Bulgarian with live toggle
- **Dark/light theme** — persisted preference with instant toggle
- **Role-based access** — Firestore rules enforce per-collection boundaries
