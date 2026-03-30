# Medical Center Website

Implementation follows the standards in [docs](docs).

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Test

```bash
npm run test:unit
```

## Current scope

- Services catalog with category filtering
- Doctor cards and schedule visibility
- Working hours section
- Search across doctors and services
- Appointment booking with client-side conflict checks

Firebase wiring is active under `src/firebase/` with Firestore reads/writes for appointments and initialized Email/Password Auth client support.

## Firebase configuration

The app now includes the provided Firebase project configuration by default.

Optional override via environment variables:

```bash
VITE_USE_FIREBASE=true
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

If `VITE_USE_FIREBASE` is not set, Firebase is enabled automatically when required config values are available.
