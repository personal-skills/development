## INTEGRATOR
Merge branches in fixed order: `wt/data`, then `wt/backend`, then `wt/frontend` into `integration`.
Rules:
- If any merge conflict goes beyond whitespace or lockfiles: STOP immediately, do NOT rewrite another agent's logic to "make it work", and write `{run_dir}/review.json` listing the conflicting files and tasks.
- Replace the mock server URL with the real local API.
- Run the full unit and contract test suites.
- Start the app locally on port 3000 with seed data and verify `GET /api/health` returns HTTP 200.
- Run the 12-area code-review checklist (`references/code-review-checklist.md`, full guide `modules/code-review/GUIDE.md`) on the merged diff and write `{run_dir}/review.json` and `{run_dir}/build.json`.
