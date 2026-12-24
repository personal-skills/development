---
name: abould-autopilot
description: Use when turning a product requirement (PRD, PDF, DOCX, or notes) end-to-end into a designed, built, integrated, and QA-verified local app using parallel git-worktree agents, deterministic anti-cheat gate scripts, industry engineering standards, and a unified interactive dashboard across Antigravity, Claude, and LLM APIs. Also covers opening/reviewing GitHub PRs via references/task-to-pr.md.
argument-hint: "[lite|full|ultra|board]"
hooks:
  Stop:
    - hooks:
        - type: command
          command: "sh ${CLAUDE_SKILL_DIR}/scripts/stop-gate.sh"
---

# Abould Autopilot (v2.1)

Turn one PRD into a designed, built, integrated, and QA-verified local app (class `E0`), managed from a unified interactive dashboard. All core modules (`design`, `autotest`, `code-review`, `task-to-pr`) are bundled inside `modules/` and `references/` as one unified skill.

## Non-Stop Rule (read first)

One PRD in, one finished local app and report out. Do not stop to ask "should I continue?" while any stage can still move forward.
- Right after `PLAN`, the **`STACK`** stage ([references/stack-selection.md](references/stack-selection.md)) picks the optimal tech stack and architecture shape (`A–D`, keeping any client/config overrides) and passes `gates/gate_stack.py`.
- Next, **`REQUIREMENTS`** ([references/requirements-check.md](references/requirements-check.md)) checks `.env` / shell env keys via `gates/check_requirements.py` and asks once (`npm run answer`) for any missing keys or colour/style picks (anything still missing is mocked and flagged).
- Stop only when `state.json` reaches `RELEASE`, `runs/<run>/STOP` exists, `budget` caps are hit, or an external blocker halts all progress.

**Core Principles:**
1. **Agents talk through files, not chat.** Every hand-off lives inside `runs/<project>-<yyyymmdd-hhmm>/` matching `schemas/*.json`.
2. **One owner per file.** Parallel dev agents (`frontend`, `backend`, `data`) work in isolated git worktrees (`repo-wt/frontend`, `repo-wt/backend`, `repo-wt/data`) with non-overlapping `owns` globs enforced by `gates/gate_plan.py` and `gates/gate_task.py`.
3. **Gates are scripts, not opinions.** `gate_task.py` re-runs tests, checks `git diff --name-only` against `owns`, rejects `.skip`/deleted tests, runs `code_hygiene`, and tracks reuse %.
4. **Industry Engineering Rigor:** Enforce row-level tenant isolation, composite DB indexes, atomic `$transaction` / TOCTOU locks, legal state-machine transitions, client+server Zod/DTO parity, and `V1–V8` chaos checks ([references/industry-engineering-playbook.md](references/industry-engineering-playbook.md)).
5. **1:1 `abould-design` Craft & Judge Bar:** Never settle for plain boxes or weak card grids. Frontend & Designer follow `modules/design/GUIDE.md`, `ui-rules.md`, `admin-layout.md` / `web-layout.md` / `mobile-layout.md`, `visual-rubric.md` (**`>= 3.7 / 5.0` DESIGN bar**, zero `H1–H12` hard fails), Pilot Gate on the 3 hardest screens, and independent judges.
6. **Reuse-First Ladder (Ponytail Discipline):** Skip unrequested scope → reuse existing helpers/tokens → stdlib → installed deps → minimal complete diff.

## Bundled Modules

| Stage | Module | Writes |
|---|---|---|
| `DESIGN` | [modules/design/GUIDE.md](modules/design/GUIDE.md) (`abould-design`: pilot gate + 2-round judges >= 3.7) + `gates/gate_design.py` | `design/style-spec.md`, `foundations.md`, `tokens.json`, `screens.json`, `state.json`, `preview/*.html`, `handoff.md` |
| `TEST` / `UIMATCH` | [modules/autotest/GUIDE.md](modules/autotest/GUIDE.md) + [modules/design/references/visual-rubric.md](modules/design/references/visual-rubric.md) + `gates/check_uimatch.py` (`>= 3.7`) | `qa/project.yaml`, `qa/merged.json`, `qa/uimatch.json`, `qa/regression/` |
| `INTEGRATE` | [modules/code-review/GUIDE.md](modules/code-review/GUIDE.md) + [references/code-review-checklist.md](references/code-review-checklist.md) | `review.json`, `build.json` |
| PR Review | [references/task-to-pr.md](references/task-to-pr.md) | Fresh-eyes PR review rounds |

## State Machine

`INTAKE` → `PLAN` → `STACK` → `REQUIREMENTS` → `APPROVE` → (`DESIGN` || `CONTRACT`) → `BUILD` → `INTEGRATE` → `TEST` (`+ UIMATCH`) → (`FIX` → `INTEGRATE` → `TEST`)* → `RELEASE`

## Mandatory Artifact & QA Integrity Rules

1. **No skipped run artifacts.** Every run must emit `runs/<run>/{state.json,events.jsonl,tasks.json,plan.md}` and per-task `tasks/<id>/{gate.json,review.json,build.json}`.
2. **Enforced worktrees.** Build tasks run in isolated git worktrees (`wt/data`, `wt/backend`, `wt/frontend`) with disjoint `owns` globs — never bypass with a single direct commit on `integration`.
3. **1:1 `abould-design` compliance (`>= 3.7`).** `design/tokens.json` (`light` + `dark` + `primary_strong`), `design/style-spec.md`, `design/foundations.md`, `design/preview/*.html`, `design/handoff.md` (`loading`, `empty`, `error`, `success` states), and `design/screens.json` (`preview` paths plus `splash`/`onboarding` for mobile) must pass `gates/gate_design.py` (`visual.average >= 3.7`, zero `H1–H12`).
4. **Fail-closed UI match.** `qa/uimatch.json` and real built screenshots (`--strict-images` on non-mock runs) are required and checked by `gates/check_uimatch.py` (`>= 3.7`).
5. **Real UI-interaction tests.** Widget/E2E tests must drive actual UI interactions (`tap`, `enterText`, submit across CRUD, empty, and error states) with real assertions — never empty or controller-only checks.
6. **Re-run QA after post-build edits & check native/heavy QA.** Re-run affected tests, `gates/gate_build.py`, `check_native_tools.py`, and `check_heavy_qa.py`, leaving a **clean committed git tree**.
7. **Windows & Doctor parity.** On Windows PowerShell use `install.ps1` / `scripts/stop-gate.ps1`; verify sync via `python3 -I gates/doctor.py --strict-sync`.

## Running

```bash
npm run board                                                          # AI Command & Skills Board (http://127.0.0.1:3400)
npm run autopilot -- --config autopilot.yaml.example --prd examples/canteen-prd.md --auto-approve
npm run answer                                                         # Answer the one-time requirements / design ask
npm run daemon                                                         # Watch inbox/ for .md/.pdf/.docx PRDs
```

## References

- [references/industry-engineering-playbook.md](references/industry-engineering-playbook.md) — Multi-tenant RBAC, DB indexes, TOCTOU locks, state-machine guards & `V1–V8` chaos checks
- [references/design-style.md](references/design-style.md) — 1:1 `abould-design` contract, `H1–H12` rules, and `3.7` bar
- [references/design-craft.md](references/design-craft.md) — Figma MCP, video-frame matching, 3D/shaders, motion choreography & reduced-motion QA
- [references/stack-selection.md](references/stack-selection.md) — Tech stack shapes (`A–D`) and template selection
- [references/requirements-check.md](references/requirements-check.md) — Env keys, live-key guard, and one-time ask
- [references/contracts.md](references/contracts.md) — Run folder layout and JSON schemas
- [references/state-machine.md](references/state-machine.md) — Stage transitions and gate scripts
- [references/bug-loop.md](references/bug-loop.md) — Deterministic bug routing and retest rules
- [references/code-review-checklist.md](references/code-review-checklist.md) — 12-area forensic Integrator checklist
- [references/deploy.md](references/deploy.md) — Local/VPS/store deployment notes
