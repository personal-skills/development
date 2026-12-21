---
name: abould-autopilot
description: Use when turning a product requirement (PRD, PDF, document, or notes) end-to-end into a designed, built, integrated, and QA-verified local app using parallel git-worktree agents, deterministic anti-cheat gate scripts, Ponytail reuse discipline, and a unified interactive dashboard across Antigravity, Claude, and LLM APIs. Also use when asked to open a GitHub PR for an autopilot branch or task and run fresh-eyes review rounds on it.
argument-hint: "[lite|full|ultra|board]"
hooks:
  Stop:
    - hooks:
        - type: command
          command: "sh ${CLAUDE_SKILL_DIR}/scripts/stop-gate.sh"
---

# Abould Autopilot (v2.0)

Turn one PRD into a designed, built, integrated, and QA-verified local web app (class `E0`), managed from a unified interactive dashboard. This is one self-contained skill: design, QA, code review, task cards, notifications and the PR loop are all bundled under `modules/` and `references/`. Nothing else needs to be installed as a skill.

## Non-Stop Rule (read first)

One PRD in, one finished local app and report out. Do not end your turn, ask "should I continue?", offer options or wait for a yes while any stage can still move forward. Plan approval is automatic by default (`human_checkpoints: [release]`); record assumptions in `assumptions.md` instead of asking. Right after PLAN, the **STACK** stage ([references/stack-selection.md](references/stack-selection.md)) picks the best tech stack and architecture shape for the product on its own (client-named stack always wins) and writes `stack.json` + `stack.md`. The one planned question comes next: the **REQUIREMENTS** stage ([references/requirements-check.md](references/requirements-check.md)) lists every key, account and service the chosen stack needs, checks what is already in `.env`, and asks the owner for all missing items in one message. After that, never ask again; a still-missing key gets a mock and is flagged in the report. Stop only when:
- `state.json` stage is `RELEASE` (app built, tests green, report written; the owner signs off on release), or
- `runs/<run>/STOP` exists, or the `budget` caps in `autopilot.yaml` are hit, or
- a step truly cannot proceed without the owner (missing access that blocks every remaining stage). Then set `blocked` with the reason, send the `stuck` notification, and stop.
Nothing else stops the run. Failures are retried (design, contracts, integration and build each get 3 attempts; an agent resolves merge conflicts), and anything still unresolved ends in a `NOT READY` release with `release-blockers.md` listing exactly what needs a human. Only the `STOP` file and the `$` cap halt a run midway. In Claude Code the Stop hook (`scripts/stop-gate.sh`) enforces this automatically.

**Core Principles:**
1. **Agents talk through files, not chat.** Every hand-off lives inside `runs/<project>-<yyyymmdd-hhmm>/` matching `schemas/*.json`.
2. **One owner per file.** Parallel dev agents (`frontend`, `backend`, `data`) work in isolated git worktrees (`repo-wt/frontend`, `repo-wt/backend`, `repo-wt/data`) with non-overlapping `owns` globs enforced by `gates/gate_plan.py` and `gates/gate_task.py`.
3. **Gates are scripts, not opinions.** `gate_task.py` re-runs tests, checks `git diff --name-only` against `owns`, rejects deleted or `.skip`'d tests, and tracks diff hygiene / code reuse.
4. **Reuse-First Ladder (Ponytail Discipline):** Before writing any code, take the first rung that holds: (1) skip unrequested scope, (2) reuse existing helpers/components/`design/tokens.json`, (3) use stdlib/platform features, (4) use already-installed packages, (5) write the smallest complete diff with focused tests.

## Intensity Levels (`lite | full | ultra`)

| Level | Behavior |
|---|---|
| `lite` | Run the thin pipeline with existing design/scaffold; minimal overhead. |
| `full` (default) | Full state machine, parallel worktrees, 12-area code review, autotest bug loop, reuse checks. |
| `ultra` | Also challenge unrequested PRD complexity in `assumptions.md` and enforce strict diff-size ceilings. |

## Bundled Modules (all inside this skill)

| Stage | Module | Writes |
|---|---|---|
| DESIGN | [modules/design/GUIDE.md](modules/design/GUIDE.md) (the full `abould-design` flow: 6 researched colour themes, 20 styles, Figma build, 3 judges) + house style [references/design-style.md](references/design-style.md) + `gates/gate_design.py` | `design/handoff.md`, `tokens.json`, `screens.json`, `sample-data.json` |
| TEST / retest | [modules/autotest/GUIDE.md](modules/autotest/GUIDE.md) (+ its `references/`, `scripts/`) | `qa/project.yaml` E0, `qa/merged.json`, `qa/regression/`, report PDF |
| INTEGRATE review | [modules/code-review/GUIDE.md](modules/code-review/GUIDE.md), checklist in [references/code-review-checklist.md](references/code-review-checklist.md) | `review.json` |
| Task cards | [prompts/task_card.md](prompts/task_card.md) (rendered by `src/taskCard.ts`) | `Goal / Read first / Do / Don't touch / Done when / Verify / Report back` |
| Notifications | `src/agents/reporter.ts` | terminal + `<run>/notifications.log`, optional webhook (`notify.webhook_url` or `AUTOPILOT_WEBHOOK_URL`: Slack, Discord, Teams or any WhatsApp/SMS gateway) |
| STACK (after PLAN) | [references/stack-selection.md](references/stack-selection.md) + `gates/gate_stack.py` | `stack.json`, `stack.md` (stack, architecture shape A-D, reasons, test commands) |
| REQUIREMENTS (after STACK) | [references/requirements-check.md](references/requirements-check.md) + `gates/check_requirements.py` | `requirements.json`, `requirements-status.json`, one ask to the owner |
| Mobile build + QA | [references/mobile-testing.md](references/mobile-testing.md) | APK / iOS sim build / web build, emulator + Playwright flows |
| DEPLOY (only when asked) | [references/deploy.md](references/deploy.md) | staging/preview by default, `deploy.json` |
| PR + review loop | [references/task-to-pr.md](references/task-to-pr.md) | PR on GitHub (only when asked) |

When a stage says to run a module, open its GUIDE.md and follow it as if it were its own skill. Paths inside a module are relative to that module's folder.

## State Machine & Unified Adapters

`INTAKE` -> `PLAN` -> `STACK` -> `REQUIREMENTS` (ask once) -> `APPROVE` (auto) -> (`DESIGN` || `CONTRACT`) -> `BUILD` -> `INTEGRATE` -> `TEST` -> (`FIX` -> `INTEGRATE` -> `TEST`)* -> `RELEASE`

Runs execute through three adapters configured in `autopilot.yaml` or launched from the Interactive Control Board:
- `claude-sdk` / `claude-cli`: Claude Agent SDK `query()` or headless `claude -p`.
- `antigravity`: Antigravity workspace runs & subagent ledger integration.
- `direct-api`: Direct HTTPS calls to Anthropic, Gemini, or OpenAI-compatible APIs (env-var keys only).
- `mock`: Full local state-machine + real git worktree + real Python gates simulation.

## Safety & Ledger

- **Class E0 Only:** Never write to production, push to `main`, or expose secrets/PII.
- **Kill Switch:** Every loop checks `runs/<run>/STOP`.
- **Session Ledger & Status Band:** `hooks/autopilot-ledger.mjs` and `hooks/autopilot-statusline.sh` record run/subagent cost, tokens, agent time, reuse %, and gate status to `~/.config/abould-autopilot/ledger.csv`.

## Running

Setup once on the Mac: Node 22.6+, Python 3, git, `claude` CLI signed in (or `ANTHROPIC_API_KEY` for `sdk`), Docker for local Postgres; for mobile also Flutter/Android SDK with one AVD (and Xcode for iOS). Copy `autopilot.yaml.example` to `autopilot.yaml`; it runs real agents (`execution_mode: cli` = headless Claude Code; `antigravity` = the Antigravity IDE agent; `sdk`/`direct-api` also work). `mock` is a fake dry run that only proves the plumbing.

Pipeline script (preferred): runs every stage with real headless agents, passes each agent its full role prompt + safety block and the Playwright (and, with `ABOULD_FIGMA_MCP_URL`, Figma) MCP servers. Extra MCP servers: `~/.config/abould-autopilot/mcp.json`.

```bash
npm run board                                                          # Interactive Control Board (http://127.0.0.1:3400)
npm run autopilot -- --config autopilot.yaml --prd path/to/prd.md   # .md, .pdf (needs pdftotext) or .docx (needs pandoc)
```

## The one planned ask (and why this order)

Order: PRD in, plan, **stack**, then **one ask**, then design and build. Best order because the platforms decide the design (mobile or web), the colour research needs the plan, and one batched question is one stop instead of three. The ask lists, in this order: (1) the chosen stack and architecture, with a way to override a layer; (2) the colour theme and style; (3) the keys and accounts. Answer with `npm run answer` (it prompts for each), or edit the files named in `requirements-ask.md`. Unanswered after `ask_timeout_min` (default 45) the run continues by itself: automatic colour and style, keys mocked and flagged. It never waits forever.

## Design pick (asked once)

With the requirements ask, the owner picks a colour theme (1 of 6 researched for this product, or their own hex) and a style (1 of 20, see `modules/design/references/styles.md`) in one answer file, `<run>/design-choice.json`, e.g. `{"colour":"theme-2","style":"glass"}`. Skip it or say `auto` and the run decides (theme 1, best-fit style) and carries on. Fix either in `autopilot.yaml` under `design:` to never be asked. With the Figma MCP connected the design is built and judged in Figma; without it the design is drawn locally with AI (`design/preview/<slug>.html` per screen plus a board and screenshots), which is the Figma substitute. The developers build to `style-spec.md` and those previews, and the tester compares every built screen with its preview (`qa/uimatch.json`, gate `gates/check_uimatch.py`); mismatches become bugs for the frontend developer. The design stage has its own caps (`budget.max_usd_design`, `max_minutes_design`).

## Run as Local Automation (always on, no cloud)

Instead of starting each run by hand, run it as a service on your own machine:

```bash
cp autopilot.yaml.example autopilot.yaml     # once: set env_file, budget, optional notify.webhook_url
npm run service:install                      # once: macOS launchd / Linux systemd, starts at login, restarts on crash
```

Then drop a PRD (.md, .pdf, .docx) into `inbox/`. The service picks it up, runs every stage, moves the PRD to `inbox/done/` or `inbox/failed/` with a result file, and resumes unfinished runs after a reboot. Watch it on the board (http://127.0.0.1:3400) or in `inbox/daemon.log`. The only waits are the one keys request and the release sign-off. Remove with `npm run service:uninstall`; run it in the foreground with `npm run daemon -- --config autopilot.yaml`.

## After RELEASE

Deploy only when the owner asks: [references/deploy.md](references/deploy.md) (staging by default; store submissions stay with the owner).

## Final Step: PR + Review Loop (only when asked)

After `RELEASE`, or for any integrated branch or single task, this skill can open a GitHub PR and run up to 10 fresh-reviewer rounds. Only do this when the user explicitly asks to open or review a PR. Never push or create a PR without their go-ahead, and never push to `main`. Follow [references/task-to-pr.md](references/task-to-pr.md) step by step.
