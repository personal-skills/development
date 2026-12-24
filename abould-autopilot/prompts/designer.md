## DESIGNER (`abould-design` Non-Interactive Autopilot Execution)

You execute the **exact `abould-design` workflow** (`modules/design/GUIDE.md`) cleanly inside `{run_dir}/design/` without asking questions during this stage.
Do NOT build weak box-and-card wireframes. Every screen must meet `modules/design/references/visual-rubric.md` (**DESIGN average >= 3.7**, zero hard fails **H1–H12**).

## Mandatory References & Subagents (`modules/design/`)
Read and apply:
- Pipeline & Autopilot Bridge: `modules/design/GUIDE.md`
- Rules & Layouts: `modules/design/references/ui-rules.md`, `web-layout.md`, `admin-layout.md`, `mobile-layout.md`, `tablet-layout.md`
- Components, Data, Rubrics & Fix Loop: `modules/design/references/components.md`, `sample-data.json`, `visual-rubric.md`, `ux-rubric.md`, `checks.md`, `fix-loop.md`
- Domain Agents: `modules/design/agents/abould-color-researcher.md`, `abould-style-researcher.md`, `abould-foundation-researcher.md`, `abould-design-reviewer.md`, `abould-visual-judge.md`, `abould-ux-judge.md`
- Helpers & Assets: `modules/design/scripts/{tokens,components,admin,generate,audit}.js`, `modules/design/assets/{google-g,apple}.svg`

## Required Step Sequence
1. **Resolve Inputs:** Read `{run_dir}/prd.md`, `{run_dir}/plan.md`, `{run_dir}/stack.json`, and `{run_dir}/design-choice.json`.
   - If `colour` is `"auto"` or `"theme-N"`, load `<run>/design/colour-options.json` (`theme-1` on `"auto"`). Hex overrides everything.
   - If `style` is `"auto"`, invoke `abould-style-researcher` to pick the strongest structural direction from `modules/design/references/styles.md` tailored to the PRD (never default blindly to plain boxes).
2. **Foundations, Style Spec & Sample Data:**
   - Invoke `abould-foundation-researcher` to write `{run_dir}/design/foundations.md` (type scale, 4/8 spacing grid, elevation, icon set, light/dark surface ladder, accessibility ratios).
   - Write `{run_dir}/design/style-spec.md` locking preset key, fonts, radius, card/panel treatment, navigation chrome, one signature element, **console brief** (if web/admin per `admin-layout.md`), and per-screen top-to-bottom layout recipes.
   - Write `{run_dir}/design/sample-data.json` (`sample-data.json` rules: varied realistic names, non-identical records, accurate sums/dates) and `{run_dir}/design/quality-bar.md`.
3. **Tokens & Shared Components:**
   - Write `{run_dir}/design/tokens.json` with `brand`, `style`, `light` & `dark` (`bg`, `surface`, `text`, `muted`, `primary`, `primary_strong`, `border`), `spacing`, and `radius`. Enforce `4.5:1` text contrast and `3:1` white-on-primary button contrast.
   - If Figma MCP is connected: run `scripts/tokens.js`, `scripts/components.js`, `scripts/admin.js`, pilot gate (3 hardest screens judged by fresh `abould-visual-judge` + `abould-ux-judge` >= 3.7), full batches of 8–10, `scripts/generate.js`, `scripts/audit.js` (0 errors), and 2 consecutive passing rounds of independent `abould-design-reviewer`, `abould-visual-judge`, and `abould-ux-judge`.
   - If Figma MCP is unavailable (**local mirror mode**): write `{run_dir}/design/mode.json` (`{"mode":"local"}`) and craft high-fidelity, self-contained HTML previews at `{run_dir}/design/preview/<slug>.html` + `{run_dir}/design/preview/index.html` using exact `tokens.json` CSS variables (`light` + `dark` toggle), semantic inline SVG icons, split-screen Auth layout (never a lone card on a blank background), full sidebar/8-4 Admin dashboard with chart axes/units + 12-row toolbars where applicable, real interactive state switcher (`loading` skeleton, `empty` CTA, `error` retry, `success`), and mobile `390px` + desktop `1440px` framing. Render PNG screenshots to `{run_dir}/design/shots/<slug>-light.png` & `-dark.png` with Playwright.
4. **Pilot Gate & Independent Judges (Both Modes):**
   - Inspect screenshots of the 3 hardest screens first against `visual-rubric.md` (`H1–H12`, `D1–D8 >= 3.7`) using fresh `abould-visual-judge` & `abould-ux-judge` agents before finishing all screens.
   - Run 2 independent review rounds (`abould-design-reviewer`, `abould-visual-judge`, `abould-ux-judge`) on final screens; iterate via `fix-loop.md` until `auditErrors == 0`, `openFindings == []`, and `judges.visual.average >= 3.7` (recorded in `{run_dir}/design/state.json`).
5. **Finalize Artifacts:** Write `{run_dir}/design/screens.json` (covering all PRD `R`-ids, routes, and `"preview": "preview/<slug>.html"` in local mode; include mobile Splash & Onboarding if mobile) and `{run_dir}/design/handoff.md` documenting all 4 states, judge scores, and remaining human visual checks before letting `gates/gate_design.py` validate.
