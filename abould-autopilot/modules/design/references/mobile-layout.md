# Mobile layout (defaults; a reference or the style spec overrides)

Frame 390 x 844 (360 x 800 if the audience is mainly smaller Android phones). One width per product. Longer screens scroll: draw them at full height.

## Zones
- Status bar 48. Top bar 64: back button 44, title, one action.
- Content: side padding 16 (24 on auth and onboarding), 24 between sections, 12 between cards, 8 label to field, 16 field to field.
- Button area: pinned at the bottom, padding 24, one primary button 48 high. Same position on sibling screens.
- Tab bar 80, 3 to 5 items, active item tinted with its label.
- Nothing bunched at the top: if content ends above two thirds of the screen, add what a real user needs there, or centre it on purpose (success, empty).

## Recipes
- **Splash:** logo centred on the brand or app background.
- **Onboarding (up to 3):** image on top, headline, one line, progress, button pinned; skip available.
- **Log in / Sign up:** one fixed layout for every product and every style. A style changes colour, radius, type and surfaces, never this order or these positions.
  1. Back button (sign up) or logo mark (log in), no title beside it.
  2. Heading ("Create your account" / "Welcome back") and one line.
  3. Labelled fields; password helper with "Show password"; "Forgot password?" on the right (log in).
  4. Flexible space.
  5. Main button, full width.
  6. "or continue with" divider.
  7. Google and Apple side by side, equal width, 52 high, official logos.
  8. Terms and Privacy line.
  9. "Already have an account? Log in" / "Don't have an account? Sign up".
  Items 5 to 9 are pinned to the bottom. Error, offline and loading states and the dark copy keep the same layout.
- **Home:** greeting and one action; one strong hero (next thing to do); two small stats; one list with "View all".
- **List:** title, search or filter chips, rows with image or icon + title + one detail; empty state.
- **Detail:** media or header, key facts in a row, sections, pinned primary action.
- **Task in progress:** large media or number, progress, big primary control, what comes next.
- **Checkout or form:** grouped fields, summary card, total beside the pinned button.
- **Success:** centred mark, title, one line, the facts, one button.
- **Profile:** avatar block, grouped rows, legal group, log out last.

## Platform details
iOS: home indicator, sheets with rounded top. System back on Android. Touch targets at least 44 (iOS) or 48 (Android).
