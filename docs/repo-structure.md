# Repo Structure

```
.
├── docs/                      Project documentation
│   ├── README.md              Doc index
│   ├── architecture.md        App architecture and data flow
│   ├── repo-structure.md      This file
│   ├── tech-stack.md          Framework and tooling decisions
│   ├── database-structure.md  Firestore collections and indexes
│   ├── design-system/         Design tokens, components, patterns
│   ├── testing.md             Test strategy and coverage
│   └── operations.md          Retention, seed scripts, deployment
├── firebase/                  Seed data and project assets
├── scripts/                   Operational and test helper scripts
│   ├── appointments-retention-cleanup.mjs
│   ├── firebase-seed-content.mjs
│   ├── run-with-vite-server.mjs
│   └── lib/
├── .env.retention.local       Retention script env overrides
├── eslint.config.js           ESLint flat config
├── playwright.config.js       Default Playwright config
├── playwright.firebase.config.js  Firebase-mode Playwright config
├── src/
│   ├── app/                   SPA bootstrap and UI orchestration
│   │   ├── bootstrap.js       Entry point (142 lines)
│   │   ├── state.js           State, element refs, utilities
│   │   ├── theme.js           Theme persistence and toggle
│   │   ├── render/            DOM rendering functions
│   │   └── handlers/          Event handlers
│   ├── config/                Runtime environment flags
│   ├── features/              Domain modules
│   │   ├── appointments/      Booking, dashboards, state transitions
│   │   ├── auth/              Registration, login, session, staff mgmt
│   │   ├── doctors/           Profile reads/writes, availability
│   │   ├── services/          Service catalog and categories
│   │   └── search/            Public search across pages/services/doctors
│   ├── firebase/              Firebase client and transaction adapter
│   ├── i18n/                  Dictionary (EN/BG) and localization
│   ├── services/              Toast and telemetry
│   ├── styles/                Design tokens and CSS
│   │   ├── tokens.css         CSS custom properties
│   │   ├── base.css           Reset, body, skip-link, toasts
│   │   ├── layout.css         Container, section, grid systems
│   │   ├── components/        Navigation, cards, form styles
│   │   └── pages/             Page-specific styles (home.css)
│   └── utils/                 Date/slot utilities
├── tests/
│   ├── unit/                  Validators, search, localization
│   ├── integration/           Service flows with mocked Firebase
│   ├── security/              Firestore rule expectations
│   └── e2e/                   Playwright browser tests
├── index.html                 Full DOM shell for the SPA
├── vite.config.js
├── firebase.json
├── firestore.rules
└── firestore.indexes.json
```

## Key Source Files

| File | Lines | Purpose |
|------|-------|---------|
| `src/app/bootstrap.js` | 142 | Orchestration: init, events, auth/locale subscriptions |
| `src/app/state.js` | 191 | Global state, element refs, formatting utilities |
| `src/app/theme.js` | 42 | Theme persistence and toggle |
| `src/app/render/index.js` | 610 | All DOM rendering for public + portal pages |
| `src/app/handlers/index.js` | 498 | All form/button/action event handlers |
| `src/firebase/appointments-adapter.js` | 616 | Transactional appointment persistence |
| `src/features/appointments/service.js` | 894 | Appointment business logic |
| `src/features/auth/service.js` | 687 | Auth workflows and session management |
| `src/i18n/dictionary.js` | 1128 | EN + BG translations |
