# Production Gap Tracker (Remaining Work Only)

This tracker intentionally lists only items that are still open.
When an item is completed, remove it from this file.

## Critical Remaining

- [ ] Implement authentication (guest/patient/staff) with role-aware authorization paths.
- [ ] Add patient ownership model for appointment read/manage flows.
- [ ] Add staff/admin workflow for approving, canceling, and rescheduling appointments.

## Core Functional Remaining

- [ ] Build real availability engine from working-hours rules (including break windows and per-doctor schedule validation).
- [ ] Replace static catalog arrays with Firestore-backed repositories for services, doctors, and working hours.
- [ ] Add patient appointment history and self-service cancellation/reschedule flows.
- [ ] Upgrade search results with direct actionable navigation to exact content anchors/entities.

## Security and Compliance Remaining

- [ ] Define and implement appointment data retention/cleanup process.
- [ ] Define role assignment mechanism (custom claims or secure role docs) and enforce in rules.

## Testing and QA Remaining

- [ ] Add Firebase-mode integration tests for network failures and permission-denied behavior.
- [ ] Add end-to-end booking success/conflict scenarios against Firebase emulator data.
- [ ] Add automated accessibility checks (keyboard flow, focus visibility, contrast smoke checks).
- [ ] Add performance quality checks and budgets in CI.

## Operations Remaining

- [ ] Add analytics/telemetry events for booking success/failure and search usage.
- [ ] Add deterministic seeding/migration workflow for production content collections.
- [ ] Document backup/disaster-recovery operational runbook.