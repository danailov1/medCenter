# Medical Center Website

MediCore Center is a Vite single-page application for a medical clinic. The runtime stack is plain JavaScript, Firebase Auth, and Cloud Firestore, with separate role experiences for patients, doctors, and super admins.

## Quick Start

```bash
npm install
npm run dev
```

Build and lint:

```bash
npm run build
npm run lint
```

Fast test pass:

```bash
npm run test:unit
```

## Documentation

- [Project docs index](docs/README.md)
- [Architecture](docs/architecture.md)
- [Tech stack](docs/tech-stack.md)
- [Repo structure](docs/repo-structure.md)
- [Database structure](docs/database-structure.md)
- [Testing](docs/testing.md)
- [Operations](docs/operations.md)

## Current Scope

- Public landing page with search, doctors, services, and clinic availability
- Patient registration and sign-in
- Patient portal for booking, rescheduling, canceling, and profile updates
- Doctor portal for queue handling and availability management
- Super admin portal for staff access, services, doctor profiles, clinic policy, and audit logs

## Testing Commands

```bash
npm run test:unit
npm run test:rules
npm run test:e2e
npm run test:e2e:firebase
npm run test:a11y
npm run test:perf
```

## Operational Scripts

Seed content:

```bash
npm run seed:content
npm run seed:content:apply
```

Retention cleanup:

```bash
npm run retention:cleanup
npm run retention:cleanup:apply
```

The detailed setup, required credentials, and environment variables are documented in [docs/operations.md](docs/operations.md).
