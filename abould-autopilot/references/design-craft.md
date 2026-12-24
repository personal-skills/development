# Advanced Design Craft, Motion, 3D & Accessibility Guide

Use this reference during `DESIGN` and `UIMATCH` to push output beyond basic clean UI into production-grade craft.

## 1. Figma MCP + Real Screenshots (Required for Production UI)
- Always prefer **Figma MCP** (`use_figma`, `get_design_context`, `get_screenshot`) over local HTML previews when connected.
- When given a **reference video (`.mp4`/`.mov`/`.webm`)**, extract PNG keyframes **before** designing or coding:
  `python3 -I gates/extract_video_frames.py --video <ref.mp4> --out runs/<run>/design/reference --fps 1 --max-frames 12`
  Inspect the extracted frames with image reading tools and follow the **Video-Reference Fidelity Checklist** below:
  - **Surface texture:** Preserve film grain / noise / frosted glass textures — never flatten atmospheric backgrounds into plain smooth gradients.
  - **Edge aura & cavity masks:** Match where light wraps edges (top, left, right, bottom) vs where dark cavities sit (never fade the whole bottom flat to black if edges stay lit).
  - **Icon & logo parity:** Match exact icon meanings (e.g., bell vs gear, pause `||` vs target, paperclip vs `+`) and draw custom geometric logo marks instead of plain text initials.
  - **3D lighting & rim strokes:** Match exact highlight position, shadow crescent angle, and crisp rim border on spheres/orbs/cards.
  - **Motion-reveal style:** Match blur-to-sharp transitions (`ImageFiltered` / CSS `filter: blur()`), spring overshoot, and timing curves — not plain opacity fades.
  - **Color sampling:** Sample stops directly from extracted PNG frames rather than guessing hex values from memory.
- Capture **real screenshots** from the running build (Playwright / emulator / simulator) for `qa/uimatch.json`.
- Run `gates/check_uimatch.py --run runs/<run> --strict-images [--min-similarity 0.65]` on non-mock runs so empty/placeholder files and wildly mismatched screens fail closed.

## 2. Bespoke Brand Visuals & Illustrations
- Use `figma_figma` `generate_vector_illustration` for flat/editorial vector artwork and brand spot illustrations (empty states, onboarding, hero sections).
- Use `generate_image` (or `image-generator` subagent) for photographic or painterly hero visuals; never leave broken `placeholder.png` links or generic emoji substitutes.
- Keep illustration palettes anchored to `design/tokens.json` (`primary`, `muted`, `surface`, `bg`).

## 3. Custom 3D Transforms & Procedural Shaders
- For depth, tilt cards, isometric previews, or parallax heroes, load the `figma-3d-transforms` skill before applying transforms.
- For subtle procedural gradients, glassmorphism noise, or ambient hero fills, load the `figma-shaders` skill and call `create_shader` / `update_shader`.
- Always provide a flat CSS/color fallback for low-power devices and reduced-motion preferences.

## 4. Motion Choreography
- Load `figma-implement-motion` when porting Figma animations into code.
- Standard timing defaults: micro-interactions `120–180ms`, drawers/modals `220–300ms`, page transitions `250–350ms` using ease-out / spring curves.
- Respect `prefers-reduced-motion: reduce` (web) and `MediaQuery.disableAnimations` (Flutter) — disable parallax and non-essential transitions when set.
- **Flutter widget animations:** prefer implicit widgets (`AnimatedContainer`, `AnimatedOpacity`, `AnimatedSwitcher`, `TweenAnimationBuilder`) and `Hero`/`PageRouteBuilder`; always call `dispose()` on every `AnimationController`; animate GPU-friendly `Transform`/`Opacity` rather than triggering layout rebuilds; in `flutter test`, use `pump(Duration(...))` for looping/shimmer animations (never `pumpAndSettle()` on infinite animations).
- **Web animations:** animate compositor-only properties (`transform`, `opacity`) instead of `top`/`left`/`width`/`height` to avoid layout thrashing; wrap Framer Motion/CSS animations with `prefers-reduced-motion` support and clean up timers/`requestAnimationFrame`/listeners on unmount; avoid blocking Playwright E2E checks with infinite decorative animations or missing reduced-motion handling.
- **Layout-matched loading skeletons:** shimmer placeholders must mirror the exact structure of the real designed screen (matching card heights, grid/list columns, avatar circles, text line widths/counts, padding, and `design/tokens.json` border radii) — never generic or random placeholder bars/boxes, so zero layout shift (CLS) occurs when real data loads. Use small inline spinners only inside disabled submit/action buttons.

## 5. Screen-Reader & Real-User Accessibility Checklist
Before passing `UIMATCH`, verify:
- **Web:** semantic HTML (`button`, `nav`, `main`, `label`), `aria-label` on icon-only controls, visible `:focus-visible` rings, keyboard-only Tab/Escape/Enter flow through modals and forms.
- **Flutter / Mobile:** `Semantics` labels on icon buttons & custom gestures, minimum `44x44pt` / `48x48dp` tap targets, dynamic text scaling (`1.0x–1.5x`) without overflow, screen-reader spot check (TalkBack / VoiceOver) on login, primary CRUD, and error states.
- **Contrast:** normal text ≥ `4.5:1`, large text & UI borders ≥ `3.0:1` across **both** light and dark modes (enforced by `gates/gate_design.py`).
