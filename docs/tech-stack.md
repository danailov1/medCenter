# Tech Stack

## Core Application

- JavaScript ES modules
- Vite 7 for local development and production builds
- Plain HTML + CSS, no React/Vue/Svelte runtime
- Firebase Web SDK for Auth and Firestore

## Backend Services

- Firebase Authentication
- Cloud Firestore
- Firebase Hosting for static deployment
- Firestore security rules in `firestore.rules`

## Tooling

- ESLint 9 for linting
- Vitest for unit and integration tests
- Playwright for browser, accessibility, and performance checks
- `@axe-core/playwright` for accessibility audits
- GitHub Actions for CI

## Admin and Ops Tooling

- `firebase-admin` for seed and retention scripts
- Firebase Emulator Suite for rules tests and emulator-backed e2e tests

## Key NPM Scripts

### Development

- `npm run dev`: local Vite server
- `npm run build`: production bundle into `dist/`
- `npm run preview`: preview built output
- `npm run lint`: ESLint across the repo

### Tests

- `npm run test:unit`: unit + integration tests under Vitest
- `npm run test:rules`: Firestore rules tests inside emulator execution
- `npm run test:e2e`: full Playwright flow against emulated Firebase
- `npm run test:e2e:firebase`: booking-focused Playwright suite
- `npm run test:a11y`: keyboard + axe checks
- `npm run test:perf`: homepage performance budget checks
- `npm run test:ci`: full CI gate

### Operations

- `npm run seed:content`: dry-run content seed summary
- `npm run seed:content:apply`: write seed content and auth users
- `npm run retention:cleanup`: dry-run retention summary
- `npm run retention:cleanup:apply`: delete expired data

## Environment Variables

### Frontend

- `VITE_USE_FIREBASE`
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_EMULATOR_HOST`
- `VITE_FIREBASE_EMULATOR_PORT`
- `VITE_FIREBASE_AUTH_EMULATOR_HOST`
- `VITE_FIREBASE_AUTH_EMULATOR_PORT`

### Admin Scripts

- `FIREBASE_SERVICE_ACCOUNT_JSON`
- `FIREBASE_SERVICE_ACCOUNT_PATH`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_SEED_DATA_PATH`
- `SEED_APPLY`
- `RETENTION_DRY_RUN`
- `RETENTION_DAYS`
- `RATE_LIMIT_RETENTION_DAYS`

## Technical Conventions

- Feature folders own their domain logic.
- Firestore repositories normalize records before returning them to the UI.
- Localization is first-class and supports English and Bulgarian.
- Auth persistence uses `inMemoryPersistence`, not `localStorage`.
- Tests prefer emulator-backed realism when behavior depends on Firebase rules or browser flows.
