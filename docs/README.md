# Project Docs

This folder contains the current reference docs for the MediCore Center application.

## Start Here

- [Architecture](./architecture.md)
- [Tech Stack](./tech-stack.md)
- [Repo Structure](./repo-structure.md)
- [Database Structure](./database-structure.md)
- [Testing](./testing.md)
- [Operations](./operations.md)

## Runtime Summary

- Frontend: Vite-powered single-page application written in plain JavaScript modules.
- Backend: Firebase Auth + Cloud Firestore.
- Roles: `public`, `patient`, `doctor`, `super_admin`.
- Deployment target: Firebase Hosting with a static `dist/` build.

## Quick Commands

```bash
npm install
npm run dev
npm run build
npm run lint
npm run test:unit
```

Emulator-backed suites:

```bash
npm run test:rules
npm run test:e2e
npm run test:e2e:firebase
npm run test:a11y
npm run test:perf
```
