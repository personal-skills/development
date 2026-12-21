# Bug Loop & Deterministic Routing

1. **Find & Verify:** `modules/autotest` writes verified findings to `qa/merged.json`. Only `status == "confirmed"` and `classification == "product_defect"` leave QA.
2. **Route to Owner (`gates/route_bug.py`):**
   - **(a) Suspect files:** Match `suspect_files` or `where.file` against `tasks.json` `owns` globs.
   - **(b) Network / Endpoint:** `/api/*` 5xx or wrong payload -> `backend`; UI wrong despite valid API response -> `frontend`.
   - **(c) Database / Seed:** Migration, Prisma schema, seed, or constraint error -> `data`.
   - **(d) Unclear:** Emit `owner: "unclear"` so Integrator triages with `prompts/bug_router.md` (5-min cap).
3. **Fix Task Card:** Goal = expected behaviour; Read first = finding, evidence, suspect files; Done when = regression test from `gen_regression.py` passes + existing suite passes.
4. **Severity Order:**
   - `critical`: Blocks release. Fix first; other fix work waits.
   - `high`: Blocks release. Fixed in current loop.
   - `medium`: Fixed if budget allows, else listed "with conditions".
   - `low`: Batched into one polish task at the end.
5. **Retest:** Integrator rebuilds; `modules/autotest` runs in `run_mode: retest` with `qa/scope.txt` containing fixed bug cases + P0 regression suite.
6. **Stop Rules:** Same bug fails 3 loops -> parked in human queue with evidence. Whole loop stops when 0 open confirmed Critical/High and P0 100% tested, or budget cap is reached.
