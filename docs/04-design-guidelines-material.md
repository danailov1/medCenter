# Design Guidelines (Material Design 2 Only)

## 1. Scope and version lock

- Design must follow Material Design 2 guidance (M2).
- Do not mix M3 tokens/components unless explicitly approved.
- All customizations must remain compatible with Material component behavior patterns.

## 2. Design principles to enforce

- Clarity: users must understand what they can do immediately.
- Hierarchy: visual order must match task importance.
- Consistency: same action, same location, same visual treatment.
- Accessibility: inclusive defaults, not optional add-ons.

## 3. Theming system

Create a Material theme with explicit tokens:

1. Color
   - primary
   - secondary
   - surface
   - background
   - error
   - on-primary/on-secondary/on-surface/on-background/on-error

2. Typography
   - display, heading, body, label scales
   - line-height rules per scale

3. Shape
   - corner families and radii for small/medium/large components

4. Elevation
   - layered depth levels for app bars, cards, dialogs, FAB, sheets

All tokens must live in CSS custom properties in `tokens.css`.

## 4. Layout and spacing

- Use an 8dp-equivalent spacing rhythm in CSS (8px grid baseline).
- Keep readable line length for content text.
- Use responsive layout breakpoints with fluid containers.
- Avoid arbitrary pixel values that do not map to system spacing.

## 5. Component usage rules

Use Material patterns for:
- top app bar
- bottom app bar (mobile only)
- cards
- text fields
- dialogs
- snackbars
- buttons and FAB

Do not create custom components where Material equivalents already solve the use case.

## 6. Bottom app bar rules (M2)

- Use on mobile screens only.
- Use when screen has 2 to 5 actions.
- Do not use if there is only one/no meaningful action.
- Do not place navigation back/up actions in the bottom app bar.
- If paired with top app bar, separate responsibilities clearly.

FAB patterns:
- centered FAB for home-like screen with prominent action
- end FAB for secondary screens with more actions
- no FAB layout when primary floating action is not needed

## 7. Navigation and information architecture

- Primary navigation must be obvious and stable.
- Search must stay in a predictable location.
- Critical tasks (book appointment) must be reachable within minimal steps.
- Use clear labels, not icon-only navigation for key flows.

## 8. Accessibility requirements (must pass)

- Contrast ratios:
  - normal text: at least 4.5:1
  - large text and essential graphics: at least 3:1
- Minimum touch target: 48x48 CSS px equivalent.
- Keyboard navigation for all interactive controls.
- Visible focus styles on all focusable elements.
- Semantic HTML landmarks and headings.
- ARIA labels only when native semantics are insufficient.
- Alt text for informative/functional imagery.
- Error states communicated by more than color alone.

## 9. Motion and feedback

- Motion should guide attention and preserve context.
- Avoid excessive or decorative-only animation.
- Any auto-moving content over 5 seconds must be pausable.
- Avoid flashing content that could trigger accessibility issues.

## 10. Forms and booking UX

- Labels always visible (not placeholder-only).
- Inline field-level validation messages.
- Confirmation state after successful booking.
- Provide recovery path on error (retry/change input/contact).

## 11. Medical-center design tone

- Professional, calm, and trustworthy visual tone.
- Use neutral surfaces and clear emphasis colors for actions.
- Prioritize legibility and cognitive ease over visual novelty.
- Imagery should support healthcare context and inclusivity.

## 12. Design review checklist

Before implementation of each page:

1. Is this layout aligned with M2 component behavior?
2. Are spacing and typography token-driven?
3. Are contrast and focus states validated?
4. Is appointment CTA always clear and reachable?
5. Is search visible and easy to use?
6. Are mobile and desktop behaviors both defined?
