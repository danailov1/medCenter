# Operations

## Local Development

### Install and Run

```bash
npm install
npm run dev
```

Vite serves the SPA on port `5173` by default.

### Firebase Frontend Configuration

The app reads Firebase settings from Vite env vars:

```bash
VITE_USE_FIREBASE=true
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_EMULATOR_HOST=
VITE_FIREBASE_EMULATOR_PORT=
VITE_FIREBASE_AUTH_EMULATOR_HOST=
VITE_FIREBASE_AUTH_EMULATOR_PORT=
```

If `VITE_USE_FIREBASE=false`, the Firebase client is disabled. In normal operation the app expects Firebase to be available.

## Emulator Workflow

Firebase emulator ports in `firebase.json`:

- Firestore: `8080`
- Auth: `9099`

The repo scripts already wrap emulator startup for rules and Playwright suites, so manual startup is usually unnecessary.

## Content Seeding

Seed source:

- `firebase/seed-data/default.json`

Dry run:

```bash
npm run seed:content
```

Apply:

```bash
npm run seed:content:apply
```

Required credentials for real Firebase writes:

- `FIREBASE_SERVICE_ACCOUNT_JSON` or
- `FIREBASE_SERVICE_ACCOUNT_PATH`

Optional:

- `FIREBASE_PROJECT_ID`
- `FIREBASE_SEED_DATA_PATH`

What the seed workflow writes:

- Firestore content collections
- Firebase Auth users for seeded accounts

## Retention Cleanup

Purpose:

- remove canceled appointments older than the retention window
- remove expired booking rate-limit documents
- remove slot locks linked to deleted canceled appointments

Dry run:

```bash
npm run retention:cleanup
```

Apply:

```bash
npm run retention:cleanup:apply
```

Optional tuning:

- `RETENTION_DAYS` default: `90`
- `RATE_LIMIT_RETENTION_DAYS` default: `7`
- `RETENTION_DRY_RUN=false` to apply deletions

## Deployment

Build:

```bash
npm run build
```

The Firebase Hosting config serves `dist/` and rewrites all requests to `index.html`, which is required because the app is a single-page application.

## CI

GitHub Actions workflow:

- installs dependencies
- installs Chromium for Playwright
- runs `npm run test:ci`

Full CI gate:

- lint
- unit/integration tests
- rules tests
- end-to-end tests
- Firebase booking suite
- accessibility suite
- performance suite

## Operational Risks

- Firestore rules are strict. Any schema change must be reflected in both code and `firestore.rules`.
- Appointment writes depend on transactional consistency between `appointments`, `appointmentSlots`, and `bookingRateLimits`.
- Seed data is effectively the baseline content source of truth for local and emulator-based workflows.
