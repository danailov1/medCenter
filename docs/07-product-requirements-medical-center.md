# Product Requirements: Medical Center Website

## 1. Assignment scope (practical part)

Build a website for a medical center where users can:
- view offered medical services
- view doctor team information
- view working hours
- book an appointment online
- search across relevant content

The design must match the healthcare theme and follow Material Design 2 guidelines.

## 2. Target users

- patients seeking information and appointment booking
- returning patients who need quick scheduling
- clinic staff (future admin workflows)

## 3. Core functional requirements

1. Services catalog
   - list all offered medical services
   - include category and brief description

2. Doctor team
   - list doctors with profile cards
   - include specialty and summary information

3. Working hours
   - display clinic hours and/or doctor-specific schedules

4. Online appointment booking
   - select doctor, service, date, and time
   - submit booking request
   - receive confirmation or clear error feedback

5. Search
   - search services, doctors, and key pages
   - fast and understandable result display

## 4. Non-functional requirements

- responsiveness: mobile-first behavior plus desktop support
- accessibility: keyboard, contrast, semantic markup
- reliability: booking flow should handle errors gracefully
- security: input validation and protected Firebase writes
- performance: avoid slow-loading pages and excessive network calls

## 5. UX requirements

- clear primary call to action for booking
- minimal steps for appointment completion
- predictable navigation and consistent labels
- understandable form validation and status messages

## 6. Data requirements

At minimum maintain:
- services data
- doctor data
- schedules/working hours
- appointments data

Optional future:
- patient accounts
- notifications/reminders
- multilingual content

## 7. Suggested milestone plan

1. Milestone 1: foundation
   - static pages for services, doctors, and hours
   - basic Material theme tokens

2. Milestone 2: search
   - keyword search across services/doctors
   - result page and empty-state handling

3. Milestone 3: booking
   - appointment form and Firebase write flow
   - conflict checks for occupied slots

4. Milestone 4: hardening
   - security rules
   - automated tests
   - accessibility and performance review

## 8. Acceptance criteria

Project is accepted when:
- all core functional requirements are implemented
- online booking works with conflict prevention
- search is operational and useful
- design follows Material 2 patterns and accessibility baseline
- codebase follows architecture and quality documents in `docs/`

## 9. Technology rationale

Selected stack:
- HTML/CSS/JavaScript for broad compatibility and transparent control
- Firebase for rapid backend setup (data store, hosting, security rules)

Rationale:
- fast delivery for educational practical project
- low infrastructure overhead
- enough flexibility for iterative feature growth
