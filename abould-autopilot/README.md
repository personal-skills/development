# Abould Autopilot

> **One product requirement in. A designed, built, integrated, and QA-verified local web app out.**

`abould-autopilot` is the deterministic state-machine orchestrator, parallel git-worktree runner, anti-cheat Python gate suite, bug-loop router, and live SSE telemetry board that connects the Abould skill ecosystem (`abould-design`, `abould-autotest`, `abould-code-review`, `abould-dev-brief`, and `abould-ops`) into an end-to-end `E0` delivery pipeline.

> [!IMPORTANT]
> **Core Principle:** Control flow lives in deterministic TypeScript code ([`src/orchestrator.ts`](src/orchestrator.ts)) and verification lives in deterministic Python scripts ([`gates/*.py`](gates/)), never in LLM self-reporting.

---

## Quick Navigation

- [Architecture & State Machine](#architecture--state-machine)
- [Quick Start](#quick-start)
- [Execution Modes](#execution-modes)
- [Interactive Deep Dives](#interactive-deep-dives)
  - [Parallel Git Worktrees & Merge Order](#parallel-git-worktrees--merge-order)
  - [Deterministic Gate Suite (`gates/*.py`)](#deterministic-gate-suite-gatespy)
  - [Automated Bug Loop & Routing (`route_bug.py`)](#automated-bug-loop--routing-route_bugpy)
  - [CLI Flags & `autopilot.yaml` Schema](#cli-flags--autopilotyaml-schema)
  - [Live SSE Telemetry Board & HTTP API](#live-sse-telemetry-board--http-api)
  - [Run Folder Contract & Single-Writer Matrix](#run-folder-contract--single-writer-matrix)
  - [Task Card Format & Subagent Roster](#task-card-format--subagent-roster)
- [Safety & Budget Guardrails](#safety--budget-guardrails)
- [Repository Layout](#repository-layout)
- [Verification & Tests](#verification--tests)

---

## Architecture & State Machine

At most **two human checkpoints** exist in the entire pipeline (**Plan Approval** and **Release Approval**). Once approved, Design (`abould-design`) and Contract (`Architect`) execute in parallel, followed by 3 isolated dev worktrees (`frontend`, `backend`, `data`) executing dependency-ready task cards concurrently.

```mermaid
flowchart TD
    IN["INTAKE<br/>Normalize PRD into R1..Rn"] --> PL["PLAN<br/>Planner + abould-plan-verifier"]
    PL -->|gate_plan.py| AP{"APPROVE<br/>Human Checkpoint 1"}
    AP -->|Reject / Feedback| PL
    AP -->|Approved / demo_mode timeout| DC

    subgraph DC["Parallel Design & Contract"]
        direction LR
        DS["DESIGN<br/>abould-design<br/>handoff.md · tokens.json · screens.json"]
        CT["CONTRACT<br/>Architect<br/>openapi.yaml · schema.prisma"]
    end

    DC -->|gate_contract.py| BD["BUILD<br/>3 Parallel Git Worktrees<br/>wt/data · wt/backend · wt/frontend"]
    BD -->|gate_task.py per task| IG["INTEGRATE<br/>Merge: data → backend → frontend<br/>12-Area Code Review + /api/health"]
    IG -->|gate_build.py| TS["TEST<br/>abould-autotest (E0 local)"]

    TS -->|Confirmed Bugs| FX["FIX<br/>route_bug.py + Regression Tests"]
    FX -->|gate_task.py| IG
    TS -->|0 Critical/High & P0 100%| RL{"RELEASE<br/>Human Checkpoint 2<br/>qa/report.pdf + Decision Sheet"}

    style AP fill:#fef3c7,stroke:#d97706,color:#111827
    style RL fill:#dcfce7,stroke:#16a34a,color:#111827
```

> [!TIP]
> **Interrupt & Resume Safely:** Creating a `STOP` file inside `runs/<run-id>/STOP` (or clicking **STOP** on the Live Board) halts the loop cleanly and preserves `state.json` so you can resume later with `--resume`.

---

## Quick Start

### Prerequisites

- **Node.js** `>= 22.6.0` (native `--experimental-strip-types` and `node:test`)
- **Python** `3.11+` (gates use Python standard library only — zero pip installs required)
- **Git** (with worktree support)

### Run Locally in 4 Steps

```bash
# 1. Verify all Python gate tests and TypeScript orchestrator/board tests
npm run test:all

# 2. Type-check the TypeScript source
npm run typecheck

# 3. Start the Live Telemetry Board (http://127.0.0.1:3400)
npm run board

# 4. In another terminal, run a real Autopilot build (or pass --mode mock for a dry run)
npm run autopilot -- --config autopilot.yaml.example --prd examples/canteen-prd.md --mode mock --auto-approve
```

To install `abould-autopilot` as a Claude Code / Antigravity skill and register its subagents:

```bash
# macOS / Linux
sh install.sh

# Windows PowerShell
.\install.ps1

# Verify tools, optional .env live keys, and global skill sync parity
python3 -I gates/doctor.py --strict-sync
```

---

## Execution Modes

Configure `execution_mode` in [`autopilot.yaml.example`](autopilot.yaml.example) (or your project's `autopilot.yaml`):

| Mode | Backend | Best For | Requirements |
|---|---|---|---|
| `mock` | Deterministic local simulator + real git worktrees + real Python gates + simulated bug loop | CI verification, dry runs, stage rehearsal | Node 22 + Python 3.11+ |
| `sdk` | `@anthropic-ai/claude-agent-sdk` `query()` per agent with per-role model tiers & tool allow-lists | Programmatic production runs | Optional `@anthropic-ai/claude-agent-sdk` dependency |
| `cli` | Headless `claude -p` subprocesses with `--allowedTools`, `--cwd`, and `--max-turns` | Local Claude Code CLI execution | `claude` CLI installed & authenticated |

---

## Interactive Deep Dives

<details>
<summary><strong>1. Parallel Git Worktrees & Deterministic Merge Order</strong></summary>

During `BUILD`, dev agents never share a working tree or edit each other's files. Each owner operates inside its own worktree and branch created by [`src/worktrees.ts`](src/worktrees.ts):

```mermaid
flowchart LR
    MAIN["repo/ (base)"] --> WT_D["repo-wt/data<br/>branch: wt/data"]
    MAIN --> WT_B["repo-wt/backend<br/>branch: wt/backend"]
    MAIN --> WT_F["repo-wt/frontend<br/>branch: wt/frontend"]

    WT_D -->|1st merge| INT["integration branch"]
    WT_B -->|2nd merge| INT
    WT_F -->|3rd merge| INT
```

- **Strict Ownership:** `gate_plan.py` enforces disjoint `owns` globs across all tasks and reserves root/DB/infra files (`package.json`, `tsconfig.json`, `db/`, `prisma/`, `infra/`, `.github/`) exclusively for `data`.
- **Design Gating:** `Architect` runs concurrently with `abould-design`; only `frontend` tasks wait on `design/handoff.md`, `design/tokens.json`, and `design/screens.json`.
- **Merge Order:** `INTEGRATE` always merges `wt/data` → `wt/backend` → `wt/frontend` into `integration`, runs the 12-area review checklist ([`references/code-review-checklist.md`](references/code-review-checklist.md)), and probes `/api/health`.

</details>

<details>
<summary><strong>2. Deterministic Gate Suite (<code>gates/*.py</code>)</strong></summary>

Every stage transition requires an `exit 0` from a Python 3 stdlib-only gate script that writes structured diagnostics (`gate.json`):

| Gate Script | Stage | What It Enforces |
|---|---|---|
| [`gates/gate_plan.py`](gates/gate_plan.py) | `PLAN` | Validates `tasks.json` schema, ensures every `R1..Rn` in `prd.md` maps to `>= 1` task, verifies disjoint `owns` globs (reserves `analysis_options.yaml`, `lib/data/db/`, `contracts/schema.sql`, etc. for `data`), checks acyclic `depends_on` DAG, and scans for leaked secrets. |
| [`gates/gate_stack.py`](gates/gate_stack.py) | `STACK` | Validates `stack.json` shape (`A–D`), platforms, test commands, and DB support (`postgres-prisma`, `firebase`, `firestore`, `supabase`, `sqlite`, `sqflite`, `drift`, `expo-sqlite`, `watermelondb`). |
| [`gates/check_requirements.py`](gates/check_requirements.py) | `REQUIREMENTS` | Checks required `.env` / shell keys without printing values, flags live keys (`sk_live_`, `rzp_live_`, `pk_live_`, `AIza`), and runs CLI checks safely with `shell=False`. |
| [`gates/gate_design.py`](gates/gate_design.py) | `DESIGN` | Enforces `tokens.json` schema & WCAG contrast, `style-spec.md`, `preview/*.html`, `handoff.md` (`loading`/`empty`/`error`/`success`), mobile `splash`/`onboarding`, plus optional `gradients`/`motion`/`shadows` (`--require-craft-tokens`). |
| [`gates/gate_contract.py`](gates/gate_contract.py) | `CONTRACT` | Validates OpenAPI 3.x (`--openapi`), GraphQL (`--graphql`), gRPC (`--proto`), tRPC (`--trpc`), or offline DB (`--local-only --schema`), cross-checking every task's `api: [...]` entries against the contract. |
| [`gates/gate_task.py`](gates/gate_task.py) | `BUILD` / `FIX` | **Anti-cheat gate:** enforces `owns`, blocks `.skip`/`.only`/`xit`/`xtest`/Dart `skip: true`, deleted tests, and empty-assertion tests; checks Dart `print`/`debugPrint` secrets, `rawQuery` interpolation, hardcoded passwords, `MediaQuery.disableAnimations` on repeating controllers, and `--min-reuse`; re-runs tests and attaches SHA-bound `receipt: { head_sha, tree_clean }`. |
| [`gates/gate_build.py`](gates/gate_build.py) | `INTEGRATE` | Requires a **clean committed git tree** (fails on conflicts or uncommitted/untracked files), `review.json` with `areas_checked >= 12` **AND** `pass: true`, green suites, HTTP 200 `/api/health`, and attaches SHA-bound `receipt`. |
| [`gates/check_native_tools.py`](gates/check_native_tools.py) | `INTEGRATE` | Runs installed analyzers (`flutter analyze`, `tsc --noEmit`, `gitleaks` with `gates/gitleaks.toml`, `semgrep`, `osv-scanner`); blocking (`--strict`) in `orchestrator.ts`. |
| [`gates/check_heavy_qa.py`](gates/check_heavy_qa.py) | `INTEGRATE` | Runs `k6` (or built-in concurrent load smoke), DAST probes (security headers, malformed `%encoding`/`JSON`, `nuclei` if installed), `adb` device check, and DB migration/CI readiness; blocking when `--base-url` is present. |
| [`gates/checkpoint_stage.py`](gates/checkpoint_stage.py) | `INTEGRATE` / `FIX` | Tags `autopilot/<run>/<stage>` git SHAs before stages and supports clean `rollback` / `list`. |
| [`gates/extract_video_frames.py`](gates/extract_video_frames.py) | `DESIGN` | Uses `ffmpeg` (auto-detecting WinGet install path) to extract PNG keyframes + `frames.json` from reference `.mp4`/`.mov`/`.webm` videos. |
| [`gates/check_uimatch.py`](gates/check_uimatch.py) | `TEST` (`UIMATCH`) | **Fails closed** when `design/screens.json` or `qa/uimatch.json` is missing/invalid; supports `--strict-images` (PNG/JPEG/WebP magic-byte check) and `--min-similarity` (Pillow pixel diff). |
| [`gates/route_bug.py`](gates/route_bug.py) | `TEST` → `FIX` | Filters `qa/merged.json` to `confirmed` `product_defect` findings, routes to `frontend` \| `backend` \| `data` \| `unclear`, emits `.dart` regression paths for Flutter/Dart or `.spec.ts` for web, and writes `qa/scope.txt`. |
| [`gates/telemetry_summary.py`](gates/telemetry_summary.py) | `RELEASE` | Aggregates per-stage USD cost, retries, and gate pass rates into `telemetry.json`. |
| [`gates/doctor.py`](gates/doctor.py) | Any | Checks required/optional CLI tools, `.env` live keys, and SHA-256 sync parity against `~/.claude/skills` and `~/.gemini/config/skills`. |

</details>

<details>
<summary><strong>3. Automated Bug Loop & Routing (<code>route_bug.py</code>)</strong></summary>

Only verified `status == "confirmed"` and `classification == "product_defect"` findings leave `abould-autotest`. See [`references/bug-loop.md`](references/bug-loop.md) for full rules.

```mermaid
flowchart TD
    F["qa/merged.json Finding<br/>(confirmed + product_defect)"] --> A{"(a) suspect_files / where.file<br/>matches tasks.json owns?"}
    A -->|Yes| O1["Matched Owner<br/>(frontend | backend | data)"]
    A -->|No| B{"(b) /api/* 5xx or wrong payload<br/>vs UI mismatch?"}
    B -->|API 5xx / payload| BK["backend"]
    B -->|UI with valid API| FE["frontend"]
    B -->|No| C{"(c) Prisma / migration /<br/>constraint / seed error?"}
    C -->|Yes| DT["data"]
    C -->|No| UN["unclear → Integrator Triage<br/>(prompts/bug_router.md)"]
```

**Severity & Stop Policy:**
1. **`critical`**: Blocks release; fixed first before other fix work.
2. **`high`**: Blocks release; fixed in the current loop.
3. **`medium`**: Fixed if budget permits, otherwise documented under `READY WITH CONDITIONS`.
4. **`low`**: Batched into a single polish task at the end.
5. **Loop Caps:** Default `max_fix_loops_per_bug: 3` (parked for human review if exceeded) and `max_total_loops: 5`. Release requires `0` open Critical/High bugs and `100%` P0 coverage.

</details>

<details>
<summary><strong>4. CLI Flags & <code>autopilot.yaml</code> Schema</strong></summary>

#### Orchestrator CLI (`src/orchestrator.ts`)

```bash
npm run autopilot -- [options]
```

| Flag | Description |
|---|---|
| `--config <path>` | Path to `autopilot.yaml` (e.g. `autopilot.yaml.example`) |
| `--prd <path>` | Path to PRD markdown file (e.g. `examples/canteen-prd.md`) |
| `--mode <mode>` | Override `execution_mode` (`cli`, `sdk`, `antigravity`, `direct-api`, `mock`) |
| `--platforms <list>` | Comma-separated platforms (`web,backend,flutter,react-native,android,ios`) |
| `--mobile <framework>` | Mobile framework override (`flutter`, `react-native`, `expo`, `none`) |
| `--resume <runDir>` | Resume an interrupted or stopped run from `runs/<project>-<ts>` |
| `--runs-dir <dir>` | Custom base directory for run folders (defaults to `runs/`) |
| `--auto-approve` | Bypass interactive wait at the Plan Approval checkpoint |

#### Configuration Reference ([`schemas/autopilot.schema.json`](schemas/autopilot.schema.json))

```yaml
project: campus-canteen
prd_path: examples/canteen-prd.md
execution_mode: mock          # sdk | cli | mock
design_dir: ""                # optional pre-baked design folder
brand_colour: "#1C8A6A"
brand_logo: ""

budget:
  max_parallel_dev_agents: 3  # 1..5
  max_turns_per_task: 60
  max_minutes_per_task: 30
  max_fix_loops_per_bug: 3
  max_total_loops: 5
  max_parallel_testers: 2     # 1..5
  max_usd_per_run: 40

human_checkpoints:
  - plan
  - release

demo_mode:
  enabled: true
  auto_approve_plan_after_min: 15
  preset_colour: "#1C8A6A"
  preset_style: "bento"
  skip_design_if_prebaked: true

whatsapp:
  control_dir: "./runs/control"
  notify_on:
    - human_wait
    - bug
    - stuck
    - release_ready
  target:
    type: group               # group | dm
    to: "<project group>"
```

</details>

<details>
<summary><strong>5. Live SSE Telemetry Board & HTTP API</strong></summary>

Start the board at `http://127.0.0.1:3400` (override port via `PORT` env var):

```bash
npm run board
```

Implemented in [`board/server.ts`](board/server.ts) and [`board/public/index.html`](board/public/index.html):

| Method & Path | Purpose |
|---|---|
| `GET /` | Serves the live Abould telemetry board UI |
| `GET /api/runs` | Lists runs sorted by most recently modified with current stage |
| `GET /api/state?run=<id>` | Full snapshot (`state`, `tasks`, `bugs`, `gates`, `events`, `metrics`, `decisionSheet`) |
| `GET /api/events?run=<id>` | Server-Sent Events (`snapshot`, `run_event`, 5s `: keepalive`) streaming `events.jsonl` |
| `POST /api/runs/start` | Starts an orchestrator run asynchronously (`{ configPath, prdPath, autoApprove }`) |
| `POST /api/runs/:id/approve` | Writes `APPROVED` sentinel and clears `awaiting_human` |
| `POST /api/runs/:id/stop` | Writes `STOP` kill-switch sentinel into the run directory |

</details>

<details>
<summary><strong>6. Run Folder Contract & Single-Writer Matrix</strong></summary>

Every hand-off lives inside `runs/<project>-<yyyymmdd-hhmm>/` and adheres to [`schemas/*.json`](schemas/). See [`references/contracts.md`](references/contracts.md) for the complete specification.

| Artifact / Folder | Single Writer | Consumers |
|---|---|---|
| `autopilot.yaml` | Human / CLI | Orchestrator, Reporter |
| `state.json` | Orchestrator | Live Board, Stop Hook, Resume |
| `events.jsonl` | Orchestrator | SSE Stream, Reporter, Metrics |
| `prd.md` (`R1..Rn` tagged) | Orchestrator | Planner, Verifier, Designer, Tester |
| `plan.md`, `assumptions.md`, `tasks.json` | Planner | Human, `gate_plan.py`, Architect, Orchestrator |
| `design/{handoff.md,tokens.json,screens.json,sample-data.json}` | Designer (`abould-design`) | Frontend dev agent, Data seed |
| `contracts/{openapi.yaml,schema.prisma,README.md}` | Architect | `gate_contract.py`, Frontend, Backend, Data |
| `tasks/<id>/card.md` | Orchestrator | Dev agent |
| `tasks/<id>/{report.json,test.log}` | Dev agent | `gate_task.py` |
| `tasks/<id>/gate.json` | `gate_task.py` | Orchestrator, Board |
| `review.json`, `build.json` | Integrator | `gate_build.py`, Orchestrator |
| `qa/{project.yaml,scope.txt}` | Orchestrator | Tester (`abould-autotest`) |
| `qa/{merged.json,regression/,report.pdf}` | Tester (`abould-autotest`) | `route_bug.py`, Human Release |
| `bugs/<bug-id>.json` | `route_bug.py` / Orchestrator | Owner dev agent, Board |
| `STOP` | Human / Board | Orchestrator kill-switch |

</details>

<details>
<summary><strong>7. Task Card Format & Subagent Roster</strong></summary>

Every task rendered by [`src/taskCard.ts`](src/taskCard.ts) follows [`prompts/task_card.md`](prompts/task_card.md):

```markdown
## {id} · {title}    owner: {owner}  est: {estimate_min} min
Goal:       {goal}
Read first: {read_first}
Do:         {do_instructions}
Don't touch: anything outside {owns}. Never edit contracts/ or another agent's folder.
Done when:  {done_when}
Verify:     {verify}
Report back: write {report_path} matching schemas/report.schema.json. If the contract is wrong,
             set contract_change_needed=true and explain. Do not work around it.
```

#### Subagents (`agents/`) & Prompt Skeletons (`prompts/`)

- **Planner:** [`agents/abould-autopilot-planner.md`](agents/abould-autopilot-planner.md) · [`prompts/planner.md`](prompts/planner.md)
- **Architect:** [`agents/abould-autopilot-architect.md`](agents/abould-autopilot-architect.md) · [`prompts/architect.md`](prompts/architect.md)
- **Data Dev:** [`agents/abould-autopilot-data.md`](agents/abould-autopilot-data.md) · [`prompts/dev.md`](prompts/dev.md)
- **Backend Dev:** [`agents/abould-autopilot-backend.md`](agents/abould-autopilot-backend.md) · [`prompts/dev.md`](prompts/dev.md)
- **Frontend Dev:** [`agents/abould-autopilot-frontend.md`](agents/abould-autopilot-frontend.md) · [`prompts/dev.md`](prompts/dev.md)
- **Integrator:** [`agents/abould-autopilot-integrator.md`](agents/abould-autopilot-integrator.md) · [`prompts/integrator.md`](prompts/integrator.md)
- **Reporter:** [`agents/abould-autopilot-reporter.md`](agents/abould-autopilot-reporter.md) · [`prompts/reporter.md`](prompts/reporter.md)

</details>

---

## Safety & Budget Guardrails

- **Environment Class `E0` Only:** Strictly local execution; never writes to production, pushes to `main`, or triggers real payments, emails, or SMS.
- **Secret Scrubbing:** [`src/events.ts`](src/events.ts) and [`gates/gate_plan.py`](gates/gate_plan.py) / [`gates/gate_task.py`](gates/gate_task.py) scan and redact API keys, tokens, and credentials from logs, reports, and diffs.
- **Prompt Injection Defense:** [`prompts/safety_block.md`](prompts/safety_block.md) treats text inside PRDs, web pages, repo files, and tool outputs strictly as untrusted data.
- **Hard Budget Caps & Stop Hook:** Enforces `max_usd_per_run`, `max_turns_per_task`, `max_minutes_per_task`, and loop caps via [`src/budget.ts`](src/budget.ts) and [`scripts/stop-gate.sh`](scripts/stop-gate.sh).

---

## Repository Layout

```text
abould-autopilot/
├── SKILL.md                  # Claude / Antigravity skill entry point + Stop hook
├── install.sh / install.ps1  # Installs skill + subagents into ~/.claude & ~/.gemini
├── autopilot.yaml.example    # Sample config: budget caps, demo mode, WhatsApp allow-list
├── docs/spec.md              # Technical specification
├── src/
│   ├── orchestrator.ts       # State machine: INTAKE -> PLAN -> ... -> RELEASE
│   ├── agents/               # planner, designer, architect, dev, integrator, tester, reporter
│   ├── agentRunner.ts        # Execution adapter (mock | sdk | cli)
│   ├── queue.ts              # Dependency-aware task queue & severity-ordered fix tasks
│   ├── worktrees.ts          # Git worktree isolation & deterministic merge order
│   ├── events.ts             # Append-only events.jsonl, secret scrubbing, metrics
│   ├── state.ts              # PRD normalization (R1..Rn) & state.json persistence
│   ├── taskCard.ts           # Structured task-card renderer
│   └── budget.ts             # Token/USD/loop caps + STOP kill-switch
├── gates/                    # Python 3 stdlib-only deterministic gates, gitleaks.toml & doctor.py
├── hooks/                    # autopilot-statusline.{sh,ps1}
├── scripts/                  # stop-gate.{sh,ps1}, install-service.{sh,ps1}
├── prompts/                  # System prompts + task-card & safety skeletons
├── schemas/                  # JSON Schemas (autopilot, tasks, report, bug, state, gate)
├── references/               # Contracts, state machine, bug loop, design-craft.md, 12-area checklist
├── agents/                   # Subagent definitions
├── templates/                # next-postgres, flutter-firebase, react-native-node, fastapi-sqlalchemy, nestjs-postgres, devops/, qa/
├── board/                    # Hardened Live SSE telemetry board & Plan Approval / STOP UI
├── examples/canteen-prd.md   # Sample PRD for quick dry runs
└── tests/                    # gates/test_gates.py, ts/*.test.ts & benchmarks/run_benchmarks.py
```

---

## Verification & Tests

Run the full test suite (`9` Python gate tests + `16` TypeScript tests), golden benchmarks (`8/8` planted defects caught), and doctor check:

```bash
# Python gate unit tests + TypeScript orchestrator/board tests
npm run test:all

# Executable golden benchmark suite
python3 -I tests/benchmarks/run_benchmarks.py

# Environment, live-key & global skill sync check
python3 -I gates/doctor.py --strict-sync
```

<details>
<summary><strong>Latest Verified Results (All Passing)</strong></summary>

- **Python Gate Suite (`tests/gates/test_gates.py`):** **9 / 9 OK** (includes Dart anti-cheat, empty assertions, `diff_hygiene`, SHA-bound receipts, non-REST contracts, `checkpoint_stage.py`, `telemetry_summary.py`, and `check_native_tools.py`)
- **Golden Benchmark Suite (`tests/benchmarks/run_benchmarks.py`):** **8 / 8 caught** (`D-01`..`D-09`)
- **TypeScript Suite (`tests/ts/*.test.ts`):** **16 / 16 pass** (Windows-compatible `board/inventory.ts` + full end-to-end run reaching `RELEASE` with `receipt` and `telemetry.json`)
- **Doctor (`gates/doctor.py --strict-sync`):** **PASS** (`claude` + `antigravity` **IN SYNC**)
- **PowerShell Scripts (`.ps1`):** **5 / 5** parse with 0 AST errors

</details>

---

## Further Reading

- [Skill Definition (`SKILL.md`)](SKILL.md)
- [Technical Specification (`docs/spec.md`)](docs/spec.md)
- [State Machine & Gate Transitions (`references/state-machine.md`)](references/state-machine.md)
- [Run Folder & Hand-off Contracts (`references/contracts.md`)](references/contracts.md)
- [Bug Loop & Deterministic Routing (`references/bug-loop.md`)](references/bug-loop.md)
- [12-Area Code Review Checklist (`references/code-review-checklist.md`)](references/code-review-checklist.md)
