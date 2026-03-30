# Architecture Guidelines

## 1. Architecture goals

- Keep the system simple, testable, and secure.
- Separate concerns clearly: UI, application logic, and data/infrastructure.
- Support easy maintenance and future growth (new pages, new appointment flows, extra admin tools).

## 2. High-level architecture

Use a layered architecture in a static web app:

1. Presentation layer
   - HTML templates and reusable UI sections.
   - CSS styling following Material Design 2 principles.
   - No business logic in markup.

2. Application layer
   - JavaScript modules for domain use cases.
   - Handles user interactions, validation, and orchestration.

3. Data layer
   - Firebase SDK wrappers (Auth, Firestore, Storage if needed).
   - Isolated API module so Firebase calls are not spread everywhere.

4. Cross-cutting layer
   - Logging, error mapping, configuration, and utilities.

## 3. Module boundaries

- UI modules can call application services.
- Application services can call repositories/adapters.
- Repositories/adapters can call Firebase SDK.
- UI must not call Firebase SDK directly.

## 4. Core feature modules

Define feature modules early:

- `services`
  - Medical service catalog pages and filtering.
- `doctors`
  - Doctor profiles, specialties, and schedules.
- `appointments`
  - Search available slots, create booking, update/cancel booking.
- `search`
  - Search entrypoint and result presentation.
- `auth` (if enabled)
  - Patient sign-in and profile metadata.

Each feature should include:
- UI handlers
- validators
- service/use-case logic
- repository adapter functions

## 5. Data flow pattern

Follow predictable flow:

1. UI event (click/submit/input)
2. Input validation
3. Use-case execution
4. Repository interaction
5. Result mapping
6. UI state update

Always map backend errors into user-safe messages.

## 6. State management strategy

- Use local component/page state first.
- Use small shared state modules only for truly shared app-level state:
  - auth session
  - active language
  - temporary appointment filters
- Avoid global mutable state for all features.

## 7. Configuration and environments

- Keep environment-specific values in a single config module.
- Have at least:
  - local/dev configuration
  - production configuration
- Never hardcode secrets in code.
- Firebase web config is public metadata, but API keys should still be restricted by origin and service rules.

## 8. Error handling and resilience

- Centralize async error handling wrappers.
- Categorize errors:
  - validation errors
  - auth/permission errors
  - network errors
  - unknown errors
- Show clear user message and provide retry path where possible.
- Log detailed technical context to console/logger, not to end users.

## 9. Performance architecture rules

- Keep initial JS payload small.
- Split features by page/route.
- Defer non-critical scripts.
- Optimize Firestore reads:
  - fetch only needed fields
  - paginate large lists
  - avoid duplicated queries in one interaction

## 10. Security architecture baseline

- Security Rules are the primary server-side protection in Firebase.
- Validate all input both in client and in rules/cloud logic.
- Restrict write operations by role and ownership.
- Never trust client-provided role flags without verification.

## 11. Decision records

Keep architecture decision records in `docs/adr/` if architecture choices become non-trivial.
Each ADR should include:
- context
- decision
- alternatives considered
- consequences

## 12. Definition of done for architecture compliance

A feature is architecture-compliant when:
- it follows layer boundaries
- it has validation and error mapping
- it does not duplicate Firebase access logic across unrelated files
- it has at least one test path documented in testing docs
