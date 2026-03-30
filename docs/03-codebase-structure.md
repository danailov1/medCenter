# Codebase Structure (Top-Level First)

## 1. Structure policy

The project should keep major concerns at top level and avoid deep nesting unless needed.

Recommended initial structure:

```text
/
  docs/
  public/
    index.html
    assets/
  src/
    app/
    features/
    services/
    firebase/
    ui/
    styles/
    utils/
    config/
  tests/
    unit/
    integration/
    e2e/
  scripts/
  firebase.json
  firestore.rules
  firestore.indexes.json
  .firebaserc
  package.json
  README.md
```

## 2. Folder responsibilities

- `docs/`
  - project standards and decision documentation.
- `public/`
  - static entry files and non-processed assets.
- `src/app/`
  - app bootstrap and route/page initialization.
- `src/features/`
  - feature modules (`appointments`, `doctors`, `search`, etc.).
- `src/services/`
  - shared application services/use cases.
- `src/firebase/`
  - Firebase initialization and adapter modules.
- `src/ui/`
  - reusable UI primitives and component behavior.
- `src/styles/`
  - global tokens, component styles, utilities.
- `src/utils/`
  - pure helpers with no domain ownership.
- `src/config/`
  - environment-aware app config.
- `tests/`
  - all automated tests (top-level, separate by test type).
- `scripts/`
  - local automation scripts.

## 3. Feature folder template

Each feature in `src/features/<feature-name>/` should contain:

- `index.js` (public API)
- `controller.js` (UI orchestration)
- `service.js` (feature logic)
- `repository.js` (data access mapping)
- `validators.js` (input checks)
- `view.js` (DOM rendering helpers, if needed)

## 4. CSS structure

In `src/styles/`, organize as:

- `tokens.css` (color, spacing, typography tokens)
- `base.css` (reset/base elements)
- `layout.css` (grid, containers, spacing helpers)
- `components/*.css` (component-specific styles)
- `pages/*.css` (page-level overrides)

## 5. Import rules

- Use absolute-from-src or clearly relative imports consistently.
- Avoid circular dependencies.
- Features should import shared modules, not each other directly unless explicitly needed.

## 6. File naming rules

- Use lowercase kebab-case for files: `appointment-service.js`.
- Keep style file names aligned with component names.
- Keep test file names mirrored with source file names.

## 7. Test location rules

- Unit tests mirror source structure under `tests/unit/`.
- Integration tests under `tests/integration/` by workflow.
- End-to-end scenarios under `tests/e2e/`.

## 8. Growth rules

When new complexity appears:
- split by feature first
- split by layer second
- avoid creating a generic `misc/` folder

## 9. Structure compliance checks

A pull request should be rejected if it:
- introduces unclear folder ownership
- adds Firebase SDK calls in random UI files
- adds tests outside `tests/`
- introduces deep nesting without rationale
