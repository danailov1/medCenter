# Clean Code Standards

## 1. General principles

- Write code for the next developer, not only for current speed.
- Prefer clarity over cleverness.
- Keep functions small and purpose-specific.
- Eliminate dead code immediately.

## 2. Naming conventions

- Use descriptive names that reveal intent.
- Avoid abbreviations unless they are domain standard.
- Boolean names should read as predicates:
  - `isValid`
  - `hasPermission`
  - `canBook`
- Function names should describe action and context:
  - `createAppointment`
  - `fetchDoctorSchedule`

## 3. Function rules

- One function should do one thing.
- Maximum recommended function length: around 20-30 lines.
- Keep parameter count small (prefer max 3; use object arguments if needed).
- Avoid side effects unless the function clearly indicates mutation.

## 4. File-level rules

- One file should have one primary responsibility.
- Co-locate helper functions that are only used by the file.
- Export only what is needed by other modules.

## 5. Comments and documentation

- Prefer self-explanatory code first.
- Use comments only for:
  - non-obvious decisions
  - constraints from business or regulations
  - performance/security caveats
- Never leave commented-out code blocks.

## 6. Error handling

- Do not swallow errors silently.
- Throw or return structured errors with meaningful metadata.
- Use user-friendly messages in UI, technical details in logs.

## 7. Async code rules

- Use `async/await` consistently.
- Wrap async boundaries with `try/catch`.
- Avoid mixing callback, promise chains, and async/await styles in same module.

## 8. Validation

- Validate all user inputs before business execution.
- Keep validation rules centralized per feature.
- Return field-level errors for forms.

## 9. DRY and duplication control

- Duplicate once for speed only if needed; refactor on second repetition.
- Shared code must belong to a clear utility or service module.
- Do not create generic helpers too early.

## 10. Code review checklist

Before merge, reviewers must confirm:

1. naming clarity
2. small, cohesive functions
3. no unnecessary complexity
4. proper validation and error paths
5. no direct Firebase calls inside UI-only files
6. tests updated for changed behavior

## 11. JavaScript style baseline

- Use `const` by default, `let` when reassignment is needed.
- Avoid `var`.
- Prefer strict equality (`===`, `!==`).
- Use early returns to reduce nesting.
- Keep cyclomatic complexity low.

## 12. Clean code definition of done

A change is clean-code compliant when:
- naming is intent-revealing
- functions are focused
- validation and errors are explicit
- duplication is controlled
- reviewer can understand flow without guessing
