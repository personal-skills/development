# Run Folder & Hand-off Contracts

Every run writes into `runs/<project>-<yyyymmdd-hhmm>/`. Each file has **one writer**:

| File / Folder | Writer | Consumers |
|---|---|---|
| `autopilot.yaml` | Human / CLI | Orchestrator, Reporter |
| `state.json` | Orchestrator only | Board, Stop Hook, Resume |
| `events.jsonl` | Orchestrator only | Live Board SSE, Reporter, Metrics |
| `prd.md` | Orchestrator (`R1..Rn` tagged) | Planner, Verifier, Designer, Tester |
| `plan.md`, `assumptions.md`, `tasks.json` | Planner | Human, `gate_plan.py`, Architect, Orchestrator |
| `design/handoff.md`, `tokens.json`, `screens.json`, `sample-data.json`, `shots/` | Designer (`modules/design`) | Frontend dev agent, Data/infra seed |
| `contracts/openapi.yaml`, `schema.prisma`, `README.md` | Architect | `gate_contract.py`, Frontend, Backend, Data |
| `tasks/<id>/card.md` | Orchestrator | Dev agent |
| `tasks/<id>/report.json`, `test.log` | Dev agent | `gate_task.py` |
| `tasks/<id>/gate.json` | `gate_task.py` | Orchestrator, Board |
| `review.json`, `build.json` | Integrator | `gate_build.py`, Orchestrator |
| `qa/project.yaml`, `qa/scope.txt` | Orchestrator | Tester (`modules/autotest`) |
| `qa/merged.json`, `qa/results/*.json`, `qa/regression/`, `qa/report.pdf` | Tester (`modules/autotest`) | `route_bug.py`, Human Release |
| `bugs/<bug-id>.json` | `route_bug.py` / Orchestrator | Dev agent (fix task), Board |
| `STOP` | Human / Board | Orchestrator kill-switch |
