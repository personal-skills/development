#!/usr/bin/env python3
"""telemetry_summary.py - Aggregate live quality & cost telemetry for an autopilot run.

Reads runs/<run>/events.jsonl and runs/<run>/tasks/*/gate.json and prints:
- per-stage USD cost (when cost_usd is recorded on events)
- total retries / stuck events
- gate pass/fail counts and pass rate
"""

from __future__ import annotations

import argparse
import json
import os
import sys


def main() -> int:
    ap = argparse.ArgumentParser(description="Summarize run quality & cost telemetry")
    ap.add_argument("--run", required=True, help="Path to runs/<run>")
    args = ap.parse_args()

    run_dir = os.path.abspath(args.run)
    events_path = os.path.join(run_dir, "events.jsonl")
    stage_cost: dict[str, float] = {}
    retries = 0
    event_count = 0

    if os.path.isfile(events_path):
        with open(events_path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    ev = json.loads(line)
                except Exception:
                    continue
                event_count += 1
                stage = str(ev.get("stage") or ev.get("type") or "unknown")
                cost = ev.get("cost_usd")
                if isinstance(cost, (int, float)):
                    stage_cost[stage] = round(stage_cost.get(stage, 0.0) + float(cost), 4)
                if ev.get("type") in ("retry", "stuck", "gate_fail"):
                    retries += 1

    gate_pass = 0
    gate_fail = 0
    tasks_dir = os.path.join(run_dir, "tasks")
    if os.path.isdir(tasks_dir):
        for name in sorted(os.listdir(tasks_dir)):
            gp = os.path.join(tasks_dir, name, "gate.json")
            if not os.path.isfile(gp):
                continue
            try:
                with open(gp, encoding="utf-8") as fh:
                    g = json.load(fh)
                if g.get("pass") is True:
                    gate_pass += 1
                else:
                    gate_fail += 1
            except Exception:
                gate_fail += 1

    total_gates = gate_pass + gate_fail
    payload = {
        "run": run_dir,
        "events": event_count,
        "retries": retries,
        "cost_usd_total": round(sum(stage_cost.values()), 4),
        "cost_usd_by_stage": stage_cost,
        "gates": {
            "pass": gate_pass,
            "fail": gate_fail,
            "total": total_gates,
            "pass_rate": round(gate_pass / total_gates, 3) if total_gates else None,
        },
    }
    print(json.dumps(payload, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
