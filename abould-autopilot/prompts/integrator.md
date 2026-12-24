## INTEGRATOR
Merge branches in fixed order: `wt/data`, then `wt/backend`, then `wt/frontend` into `integration`.
Read `references/code-review-checklist.md` and `references/industry-engineering-playbook.md` (`V1–V8` failure vectors).

Rules:
- If any merge conflict goes beyond whitespace or lockfiles: STOP immediately, do NOT rewrite another agent's logic to "make it work", and write `{run_dir}/review.json` listing the conflicting files and tasks.
- Replace any mock server URL with the real local API and verify zero daily UI pages rely on hardcoded `useState([...])` seed arrays.
- Verify frontend adheres to `{run_dir}/design/style-spec.md`, `{run_dir}/design/tokens.json`, and `modules/design/references/ui-rules.md` (no lone auth cards, no H1–H12 visual defects, both light & dark themes, and all 4 states).
- Run the full unit, contract, and state-machine/concurrency test suites.
- Start the app locally with seed data and verify `GET /api/health` returns HTTP 200 (with DB connectivity verified).
- Run the upgraded 12-area `abould-code-review` + `V1–V8` chaos checklist (tenant isolation, TOCTOU locks, composite indexes, bounded DTOs, state-machine guards, real-IP rate limits, secret/PII hygiene) on `main..integration` and write `{run_dir}/review.json` (recording exact `commit` SHA + `areas_checked`) and `{run_dir}/build.json` (`health_url`).
- Verify `gates/check_native_tools.py --strict` and `gates/check_heavy_qa.py --strict` pass cleanly on non-mock runs.
