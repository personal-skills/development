# Design System & Quality Contract (Powered 1:1 by `abould-design`)

Abould Autopilot does **not** use a separate simplified UI style. All visual architecture, typography, layout recipes, accessibility, dark/light theming, and independent judge bars come directly from the bundled **`abould-design`** module (`modules/design/GUIDE.md` + `modules/design/references/*`).

## 1. Precedence (Highest First)
1. **Owner's chat/ask pick (`design-choice.json`)** or explicit project config (`brand.*`, `brand_colour`, `design_dir`): locked brand hue + chosen style direction from the 20-style catalogue (`modules/design/references/styles.md`). If `style` is `"auto"`, `abould-style-researcher` chooses the strongest structural fit for the PRD and records the rationale in `design/style-spec.md`.
2. **Owner's `design_style_file`:** Overrides defaults below where explicitly specified.
3. **`abould-design` Full Module (`modules/design/`):** Mandatory baseline for every screen, component, state, and review.

## 2. Mandatory `abould-design` Reference Set (No Shortcuts)
- **Workflow:** `modules/design/GUIDE.md` (Steps 1–14 adapted cleanly via the Autopilot Bridge).
- **UI Rules:** `modules/design/references/ui-rules.md` — single font family (optional display heading font in `style-spec.md`), 4/8 spacing grid, consistent radius per component, 10% max accent rule, semantic status colours only for status (paired with icon/label), 44x44px minimum touch targets, `4.5:1` normal text contrast (`3:1` >= 24px / bold >= 16px+ buttons; derive `primary_strong` for links & small text), and `4` full-shell states (`loading`, `empty`, `error`, `success`).
- **Platform Layout Recipes (NEVER stretch mobile UIs to desktop or use lone centered cards):**
  - **Web / Website (`modules/design/references/web-layout.md`):** 1440x900 desktop + 390px mobile responsive; 12-col grid (max 1200px, gutter 24); split hero/auth composition; varied section compositions; never stack 3 identical grids.
  - **Admin / Signed-In Web Console (`modules/design/references/admin-layout.md`):** 248–280px sidebar + top bar + page header with primary action; Overview stacks **Needs Attention** -> **3–5 KPIs with period/comparison** -> **8-col chart + 4-col activity/top list** (never "four equal cards and nothing else"); Lists use toolbar + dense 12-row tables with pagination & quiet row actions (`<= 30%` column gap); Auth uses **two equal halves** (photo/brand panel + centred form card), never a lone card on a blank background.
  - **Mobile (`modules/design/references/mobile-layout.md`):** 390x844; Splash + max-3-step skippable Onboarding before Auth (unless PRD forbids); fixed Sign up / Log in order (fields -> primary CTA -> `"or"` divider -> official SVG Google/Apple buttons -> switch link).
  - **Tablet (`modules/design/references/tablet-layout.md`):** Master-detail split & adaptive rails.
- **Components & Sample Data:** `modules/design/references/components.md` & `modules/design/references/sample-data.json` — realistic unique records, consistent totals/dates, zero placeholder `"Lorem"` or duplicated cards.

## 3. Passing Bar (`3.7 / 5.0` Visual Judge + Zero Hard Fails `H1–H12`)
Every screen and implemented frontend route is evaluated against `modules/design/references/visual-rubric.md` and `modules/design/references/ux-rubric.md`:
- **Zero Hard Fails (`H1–H12`):** No clipped/overlapping text (`H1`), illegible contrast (`H2`), >40% dead content panels (`H3`), >30% empty horizontal gaps in rows/tables (`H4`), false/contradictory sample math (`H5`), unlabelled decorative charts (`H6`), broken affordances (`H7`), missing breadcrumbs/back on sub-pages (`H8`), competing/missing primary CTAs (`H9`), plain unstyled boxes-and-text (`H10`), copy-pasted identical templates across different screens (`H11`), or dead signed-in home pages without next actions (`H12`).
- **Passing Threshold:** DESIGN average `>= 3.7` (no dimension below `3`), DEFECTS = PASS, UX = PASS, `auditErrors == 0`. Fix iteratively following `modules/design/references/fix-loop.md` rather than lowering the bar.

## 4. What Gates Verify
- `gates/gate_design.py`: validates `tokens.json` (`light` + `dark` + `primary_strong` + `spacing` + `radius` + WCAG AA contrast + `--single-palette`), `style-spec.md`, `foundations.md`, `screens.json`, `handoff.md` (`loading`/`empty`/`error`/`success`), mobile Splash+Onboarding, non-trivial styled HTML previews (when not Figma), and `design/state.json` `visual.average >= 3.7` & `auditErrors == 0` when judge telemetry is present.
- `gates/check_uimatch.py`: compares rendered screenshots of built app routes (`390px` & `1280px`) against design previews and fails `< 3.7` unless a matching `F-UI-*` bug is raised for `frontend`.
