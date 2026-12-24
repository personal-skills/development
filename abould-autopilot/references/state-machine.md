# State Machine & Gate Transitions

| Stage | Runs | Gate Script (`exit 0` = pass) | On Fail |
|---|---|---|---|
| `INTAKE` | Orchestrator | Normalizes PRD (`.md`/`.pdf`/`.docx`) into `R1..Rn`, writes `state.json` | Fails fast if PRD missing |
| `PLAN` | Planner + `abould-plan-verifier` | `gates/gate_plan.py` | Re-plan with gate feedback (max 3), then human |
| `STACK` | Stack selector (`src/agents/stack.ts`) | `gates/gate_stack.py` | Invalid or missing `stack.json` -> retry / human |
| `REQUIREMENTS` | Requirements lister (`src/agents/stack.ts`) | `gates/check_requirements.py` | Prompts/waits for missing required `.env` keys |
| `APPROVE` | Human checkpoint (`plan`) | `state.json` `awaiting_human == null` | Wait (or auto-approve in `demo_mode`) |
| `DESIGN_CONTRACT` | `abould-design` \|\| Architect | `design/state.json` + `gates/gate_design.py` + `gates/gate_contract.py` | Skill fixes itself; Architect retries |
| `BUILD` | 3 parallel dev agents (`wt/frontend`, `wt/backend`, `wt/data`) | `gates/gate_task.py` per task | Back to same agent with `gate.json` (max 3), then park |
| `INTEGRATE` | Integrator (`data -> backend -> frontend`) | `gates/gate_build.py` | Merge conflict -> Planner/human; failing test -> owner |
| `TEST` | `abould-autotest` (E0 local) | `qa_stopgate.py` DONE + `gates/check_uimatch.py` | Confirmed Critical/High/Medium bugs or UI mismatch -> `FIX` |
| `FIX` | Owner dev agents in parallel | `gates/gate_task.py` + bug regression test | Loop counter +1; after 3 loops on one bug -> human queue |
| `RELEASE` | Human approves report, decision sheet (& `release-blockers.md` if blockers exist) | 0 open Critical/High, P0 100% tested | Stay in `FIX` (never auto-release) |

## Structural Hardening & Vertical-Slice Decomposition

- **SHA-Bound Gate Receipts:** `gate_task.py` and `gate_build.py` embed `receipt: { head_sha, tree_clean }` inside `gate.json` so stale or post-edit gate results are detectable.
- **Stage Rollback Checkpoints:** Tag git `HEAD` before each stage with `python3 -I gates/checkpoint_stage.py tag --repo <repo> --run <run> --stage <stage>`, and roll back cleanly with `rollback` on failed merges/fixes.
- **Native Static & Security Checks:** Run `python3 -I gates/check_native_tools.py --repo <repo> [--strict]` (uses `gates/gitleaks.toml` for default/demo password detection, `flutter analyze`, `tsc --noEmit`, `semgrep`, `osv-scanner` when installed).
- **Heavy-App QA Gate (Load, DAST, Device, DB/CI):** Run `python3 -I gates/check_heavy_qa.py --repo <repo> --base-url <url> [--strict]` (runs `k6` or built-in concurrent load smoke, malformed-input/encoding/security-header DAST probes + `nuclei` when installed, `adb` device check, and DB migration / CI readiness check).
- **Vertical-Slice Decomposition:** For large PRDs (`> 20` screens or `> 15` tasks), split `PLAN` into independent milestone slices (`slice-1-auth`, `slice-2-core-crud`, etc.), each with its own budget ceiling, `INTEGRATE` check, and `RELEASE` gate.
- **Live Quality & Cost Telemetry:** Summarize per-stage USD cost, retries, and gate pass rates with `python3 -I gates/telemetry_summary.py --run runs/<run>`.
- **Golden Benchmark Suite:** Reference PRDs with planted defects live in `tests/benchmarks/golden_prds.json`.
