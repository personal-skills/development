# Abould Autopilot — Technical Specification (`docs/spec.md`)

## 1. Overview & Purpose
Abould Autopilot turns a single product requirement document (PRD) into a designed, built, integrated, and QA-verified local web application with minimal human intervention (at most two checkpoints: **Plan Approval** and **Release Approval**).

It reuses existing Abould capabilities rather than rebuilding them:
- **Design + Planning:** `abould-design` (Figma MCP, `abould-product-planner`, `abould-plan-verifier`)
- **QA + Regression:** `abould-autotest` (`qa_stopgate.py`, `merge_findings.py`, `gen_regression.py`, `qa_report_pdf.py`)
- **Code Review:** `abould-code-review` (12-area diff checklist)
- **Task Card Format:** `prompts/task_card.md` (`Goal / Read first / Do / Don't touch / Done when / Verify / Report back`)
- **Notifications:** terminal + `<run>/notifications.log` + optional webhook

This repository (`abould-autopilot`) provides the missing orchestration skill and runtime:
1. Claude/Agent Skill (`SKILL.md`, `agents/`, `references/`, `scripts/stop-gate.sh`, `install.sh`)
2. Node 22 + TypeScript State Machine Orchestrator (`src/`)
3. Deterministic Python Gate & Bug-Router Scripts (`gates/`)
4. JSON Schemas (`schemas/`) & Agent Prompt Skeletons (`prompts/`)
5. Next.js + Postgres + Prisma + Playwright Product Scaffold (`templates/next-postgres/`)
6. Real-Time SSE Live Telemetry Board (`board/`)

## 2. State Machine & Parallelism
States:
`INTAKE` -> `PLAN` -> `APPROVE` -> (`DESIGN` || `CONTRACT`) -> `BUILD` -> `INTEGRATE` -> `TEST` -> (`FIX` -> `INTEGRATE` -> `TEST`)* -> `RELEASE` (or `STOPPED` / `FAILED` on budget cap or `STOP` kill switch).

- **DESIGN || CONTRACT:** Once `plan.md` + `tasks.json` pass `gate_plan.py` and are approved, `abould-design` and `Architect` run in parallel (`Architect` does not wait for Figma; only `Frontend` tasks wait for `design/handoff.md`, `design/tokens.json`, and `design/screens.json`).
- **BUILD:** Three dev agents (`frontend`, `backend`, `data`) execute tasks in isolated git worktrees (`repo-wt/frontend`, `repo-wt/backend`, `repo-wt/data` on branches `wt/frontend`, `wt/backend`, `wt/data`) via a dependency-aware queue.
- **INTEGRATE:** Merges in deterministic order `wt/data` -> `wt/backend` -> `wt/frontend` into `integration`, swaps mock server for real API, runs unit + contract suites, runs 12-area code review, starts app with seed data, checks `/health` (`gate_build.py`).
- **TEST & FIX LOOP:** Runs `abould-autotest` (E0 local). Confirmed findings are routed by `route_bug.py` to `bugs/<id>.json` and converted into fix task cards with generated regression tests. Max 3 loops per bug, max 5 total loops.

## 3. Run Folder Contract (`runs/<project>-<yyyymmdd-hhmm>/`)
- `autopilot.yaml` — run configuration, presets, budget caps, notifications
- `state.json` — current stage, agent statuses, task statuses, bug counters, budget, `awaiting_human`
- `events.jsonl` — append-only event log powering SSE Live Board & Reporter
- `prd.md` — normalized PRD text with `R1..Rn` requirement IDs
- `plan.md`, `assumptions.md`, `tasks.json` — Planner outputs
- `design/` — `handoff.md`, `sample-data.json`, `tokens.json`, `screens.json`, `shots/`
- `contracts/` — `openapi.yaml`, `schema.prisma`, `README.md`
- `tasks/<task-id>/` — `card.md`, `report.json`, `gate.json`, `test.log`
- `review.json`, `build.json` — Integrator outputs
- `qa/` — `project.yaml` (E0), `cases.csv`, `merged.json`, `scope.txt`, `regression/`, `report.pdf`
- `bugs/<bug-id>.json` — routed findings
- `STOP` — optional kill-switch sentinel file checked every loop
- `repo/` & `repo-wt/{frontend,backend,data}` — product repository and isolated worktrees

## 4. Tech Stack & Runtime Modes
- **Orchestrator:** Node.js 22 + TypeScript (`src/`), supporting three execution backends:
  1. `sdk` (`@anthropic-ai/claude-agent-sdk` `query()` when installed & configured)
  2. `cli` (`claude -p` headless subprocess with `--allowedTools` and `--cwd`)
  3. `mock` (deterministic dry-run simulator for CI, tests, and stage rehearsal)
- **Gates:** Python 3.11+ standard library only (`gates/*.py`) — zero third-party Python dependencies required.
- **Live Board:** Lightweight Node/Next-compatible SSE server + clean Abould-branded telemetry UI (`board/`).
- **Product Template:** Next.js App Router + TypeScript + Prisma + PostgreSQL + Tailwind CSS + Playwright (`templates/next-postgres/`).
