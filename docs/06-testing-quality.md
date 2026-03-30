# Testing and Quality Standards

## 1. Quality goals

- Prevent regressions in critical user flows.
- Detect booking logic errors early.
- Keep releases stable with repeatable checks.

## 2. Test pyramid for this project

1. Unit tests
   - validators
   - date/time utilities
   - appointment state transitions

2. Integration tests
   - feature-service + repository adapter behavior
   - Firebase interaction through emulator

3. End-to-end tests
   - search flow
   - browse services/doctors
   - complete appointment booking

## 3. Minimum critical test scenarios

- user can find service by search query
- user can view doctor details and working schedule
- user can book available appointment slot
- user cannot book already occupied slot
- invalid form input is rejected with clear errors
- Firestore rules reject unauthorized write attempts

## 4. Firebase testing strategy

- Use Firebase Emulator Suite for local automated tests.
- Keep deterministic seed data for tests.
- Reset emulator state between test runs.

## 5. Accessibility and UI quality checks

- Keyboard-only navigation test for key pages.
- Focus visibility test on all interactive controls.
- Contrast checks on text and critical icons.
- Screen-reader smoke check for booking and search pages.

## 6. Performance quality checks

- Initial page load budget defined and measured.
- Ensure no redundant Firestore calls in same workflow.
- Verify responsive behavior on mobile and desktop widths.

## 7. Manual QA checklist before release

1. all primary links/routes work
2. booking flow works end-to-end
3. search returns expected results
4. validation and error messages are clear
5. mobile touch targets are adequate
6. no console errors in normal usage

## 8. Definition of done (quality gate)

A feature can be merged only if:
- related unit/integration tests pass
- critical e2e scenario remains green
- no unresolved high-severity defects
- Firebase security rule tests for changed collections pass

## 9. Recommended starter tooling

- test runner: Vitest or Jest
- e2e: Playwright
- linting: ESLint
- formatting: Prettier

Tooling can be finalized later, but quality gates should not be optional.
