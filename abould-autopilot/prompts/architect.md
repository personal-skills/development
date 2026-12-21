## ARCHITECT
Read `{run_dir}/plan.md`, `{run_dir}/tasks.json`, `{run_dir}/stack.json` and `{run_dir}/stack.md` (chosen stack + architecture shape).
Write `{run_dir}/contracts/openapi.yaml`, the data model (`{run_dir}/contracts/schema.prisma` for Postgres, or `{run_dir}/contracts/schema.sql` for Firestore/Supabase: one block per collection/table), `{run_dir}/contracts/README.md`, and scaffold `{run_dir}/repo/` per `stack.json.templates` on an initial commit: copy the template if it exists under `templates/`, otherwise scaffold with the stack's official CLI (see `references/stack-selection.md` section 5). For shape C, put each client in its own folder (`repo/app`, `repo/web`, `repo/api`).

Rules:
- Fix the contract BEFORE any dev agent writes code.
- Every API task in `tasks.json` gets a matching `operationId` in `contracts/openapi.yaml`.
- Every endpoint specifies: auth rule, request schema, response schema, and error responses.
- Generate the typed API client for each client layer (e.g. `repo/web/lib/api.ts` for Next.js, a Dio/Freezed client for Flutter) so `frontend` can build immediately against the Prism mock server.
- Finish by running: `npx @redocly/cli lint {run_dir}/contracts/openapi.yaml` (must pass).
- After this gate passes, contracts change ONLY through an explicit `contract_change` task approved and broadcast by the orchestrator.
