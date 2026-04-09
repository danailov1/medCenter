# Testing

## Test Strategy

The repo uses layered tests because the app has three different risk areas:

- business logic and validation
- Firebase security and transactional behavior
- browser-level UX, accessibility, and performance

## Test Layers

### Unit Tests

Command:

```bash
npm run test:unit
```

Covers:

- appointment validation rules
- service-layer behavior with mocked repositories
- search behavior
- localization fallback behavior

Location:

- `tests/unit/`

### Integration Tests

Command:

```bash
npm run test:unit
```

Vitest runs both unit and integration suites through the same script.

Covers:

- appointment workflows with mocked Firebase boundaries
- auth and service interactions
- Firebase-mode failure handling at the service boundary

Location:

- `tests/integration/`

### Firestore Security Rules

Command:

```bash
npm run test:rules
```

Covers:

- public vs authenticated read access
- patient self-service restrictions
- doctor-scoped appointment and availability access
- super-admin-only operations
- booking write invariants across appointments, slot locks, and rate limits

Location:

- `tests/security/firestore.rules.test.js`

### End-to-End Browser Tests

Command:

```bash
npm run test:e2e
```

Covers:

- public landing page rendering
- locale switching
- search flows
- patient registration
- doctor and super-admin workspace entry
- booking flow against emulated Firebase

Location:

- `tests/e2e/`

### Accessibility Checks

Command:

```bash
npm run test:a11y
```

Covers:

- keyboard tab order smoke checks
- visible focus indicators
- axe WCAG 2A / 2AA audit

### Performance Checks

Command:

```bash
npm run test:perf
```

Current homepage budgets:

- DOMContentLoaded: `<= 2500ms`
- load event: `<= 4500ms`
- transfer size: `<= 900KB`
- resource count: `<= 80`

## Local Workflow

Fast feedback:

```bash
npm run lint
npm run test:unit
```

When touching rules, booking flows, auth, or browser interactions:

```bash
npm run test:rules
npm run test:e2e:firebase
```

Full gate:

```bash
npm run test:ci
```

## Test Infrastructure Notes

- Browser suites use the Firebase Emulator Suite.
- `tests/e2e/seed-firebase.mjs` resets emulator data and inserts deterministic seed content before browser tests.
- `scripts/run-with-vite-server.mjs` starts Vite, waits for readiness, runs Playwright, and tears the server down.
- Rules tests intentionally exercise the rule file rather than bypassing it with mocked authorization.

## What the Tests Do Not Give You

- There is no static type system to catch record-shape drift.
- UI rendering is DOM-string based, so visual regressions still need browser coverage.
- Admin scripts are lightly verified compared with the runtime UI, so changes there deserve manual review.
