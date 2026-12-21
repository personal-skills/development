# Design style (the house style every DESIGN stage must follow)

This is the default look and behaviour for every product the autopilot designs. Precedence, highest first:
1. **Client-approved theme** for the project (`brand.*` in `autopilot.yaml`, the PRD, or `design_dir`). If the client approved a colour theme or style, keep it exactly; never add accents it does not contain. A "single palette" rule (for example blue and its shades only) means every colour in `tokens.json` is a shade of that hue plus neutrals.
2. **Owner's style file** (`design_style_file` in `autopilot.yaml`, a markdown or exported tokens file): overrides anything below it touches.
3. **This file** (Abould defaults).

## Default palette (used when no client theme is given)
| Token | Value |
|---|---|
| primary | `#1C8A6A` |
| secondary | `#DEA200` (use sparingly: highlights, badges, one accent per screen) |
| background | `#FEFEFE` |
| card / surface | `#FFFFFF` |
| text primary | `#121212` |
| text secondary | `#737373` |
Derive `border`, `muted`, `primary_hover`, `primary_container` and `primary_strong` from these. The brand primary on white is 4.3:1, so: filled buttons use the brand primary with white **bold 16px+** labels (3:1 is enough for large text), and links or small primary-coloured text use `primary_strong` (a darker shade, at least 4.5:1). Dark theme: keep the same hues, `background #0F1412`, `surface #171D1A`, text `#F2F5F4` / `#A3ADA9`.

## Principles
- **Clean, card-based, generous whitespace.** One primary action per screen, rounded cards (radius 10 to 14), light borders instead of heavy shadows.
- **Accessible by default.** Text contrast at least 4.5:1 (3:1 for large text and icons), touch targets at least 44x44, visible focus states, labels on every input, never colour alone to show state, support dynamic text size.
- **Responsive.** Mobile first. Web: single column under 640px, two columns 640 to 1024, sidebar layouts above 1024. Mobile apps: safe areas, one-hand reach for primary actions.
- **Every screen has four states:** loading (skeleton, not spinner-only), empty (message + action), error (what happened + retry), success.
- **Mobile apps** include splash and onboarding screens (3 steps maximum, skippable) before auth, unless the PRD says otherwise.
- **Developer-ready design system.** Tokens named by role (`color.primary`, `space.md`, `radius.lg`), not by value. A small shared component set (AppBar, Card, List item, Button primary/secondary/text, Input, Select, Toggle, Chip, Dialog, Bottom sheet, Toast, Empty state) reused on every screen. Consistent 4/8 spacing grid (4, 8, 16, 24, 32). Type scale with at most 6 sizes.
- **Maps and navigation products:** map-first layout, bottom sheet for details, clear route and ETA, large tap targets, offline/low-signal state.
- Icons from one set only. No decorative images that carry meaning without alt text.

## What the gate checks (`gates/gate_design.py`)
- `tokens.json` has `light` and `dark` themes with `bg, surface, text, muted, primary, border`, plus `spacing` and `radius`.
- Palette matches the brand (or the default palette above) and, when `single_palette` is set, every chromatic colour is a shade of the primary hue.
- Contrast AA for text on `bg` and `surface`, and for white-on-primary buttons.
- Every PRD requirement id appears in `screens.json`; every screen has a route and the four states in `handoff.md`.
- Mobile products have splash and onboarding screens.

Note: the owner's design pick (`design-choice.json`: colour theme + one of 20 styles) overrides the default palette and look above; the accessibility, four-state and token rules still apply.
