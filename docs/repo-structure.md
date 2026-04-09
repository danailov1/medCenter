# Repo Structure

## High-Level Layout

```text
.
|-- docs/                  Current project documentation
|-- firebase/              Seed data and Firebase project assets
|-- scripts/               Operational and local test helper scripts
|-- src/
|   |-- app/               SPA bootstrap and UI orchestration
|   |-- config/            Runtime environment flags
|   |-- features/          Domain modules
|   |-- firebase/          Firebase client and transaction adapter
|   |-- i18n/              Dictionary and localization helpers
|   |-- services/          Cross-cutting browser services
|   |-- styles/            Design tokens and CSS
|   `-- utils/             Shared utility functions
|-- tests/
|   |-- e2e/               Playwright browser suites
|   |-- integration/       Vitest integration tests
|   |-- security/          Firestore security-rule tests
|   `-- unit/              Fast isolated tests
|-- .github/workflows/     CI workflow
|-- firebase.json          Hosting + emulator config
|-- firestore.rules        Firestore access-control rules
|-- index.html             Full DOM shell for the SPA
|-- package.json           Scripts and dependencies
|-- playwright.config.js   Default browser test config
`-- vite.config.js         Vite config
```

## Source Tree Notes

### `src/app/`

- `bootstrap.js` is the entrypoint loaded directly from `index.html`.
- It wires every major user interaction and owns the shared in-memory state object.

### `src/features/`

Feature layout is intentionally consistent:

- `appointments/`: booking, dashboards, appointment state transitions
- `auth/`: registration, login, session sync, staff management, clinic config
- `doctors/`: profile reads/writes and availability templates
- `services/`: service catalog and categories
- `search/`: public search across pages, services, and doctors

### `src/firebase/`

- `client.js`: initializes Firebase app, Auth, Firestore, and optional emulator connections
- `appointments-adapter.js`: transaction-heavy appointment persistence and update logic

### `scripts/`

- `firebase-seed-content.mjs`: seed workflow entrypoint
- `appointments-retention-cleanup.mjs`: retention cleanup entrypoint
- `run-with-vite-server.mjs`: starts Vite, waits for readiness, then runs browser tests
- `scripts/lib/`: reusable seed helpers

### `tests/`

- `unit/`: validators, search behavior, localization helpers, service logic
- `integration/`: service-layer flows with mocked Firebase boundaries
- `security/`: Firestore rule expectations
- `e2e/`: browser flows, accessibility, and performance budgets

## Files Worth Knowing

- `firebase/seed-data/default.json`: seed source of truth for clinic config, users, doctors, services, and availability
- `firestore.rules`: role enforcement and document shape validation
- `README.md`: contributor-facing quick start
- `docs/database-structure.md`: collection reference
