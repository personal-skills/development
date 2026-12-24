#!/usr/bin/env python3
"""gate_plan.py - Validate Planner outputs before human approval or build.

Checks:
1. tasks.json structure and required fields
2. Every requirement ID (R1..Rn) in prd.md maps to >= 1 task
3. No two tasks own overlapping file globs; shared root/db/infra files belong to data
4. depends_on references valid tasks and forms an acyclic DAG
5. No secrets leaked into plan.md or tasks.json
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from _common import find_secrets, globs_overlap, load_json, normalize_rel, write_gate_json

VALID_OWNERS = {"frontend", "backend", "data"}
DATA_ONLY_PATTERNS = (
    "package.json",
    "package-lock.json",
    "pnpm-lock.yaml",
    "tsconfig.json",
    "analysis_options.yaml",
    "pubspec.yaml",
    "pubspec.lock",
    "firebase.json",
    "firestore.rules",
    "firestore.indexes.json",
    "storage.rules",
    "app.json",
    "eas.json",
    "db/",
    "lib/data/db/",
    "prisma/",
    "contracts/schema.sql",
    "contracts/schema.prisma",
    "infra/",
    "android/",
    "ios/",
    "functions/package.json",
    ".github/",
)


def extract_req_ids(prd_text: str) -> list[str]:
    seen: list[str] = []
    for match in re.findall(r"\bR\d+\b", prd_text):
        if match not in seen:
            seen.append(match)
    return seen


def detect_cycle(tasks_by_id: dict[str, dict]) -> list[str] | None:
    state: dict[str, int] = {}  # 0=unvisited, 1=visiting, 2=done
    stack: list[str] = []

    def dfs(node: str) -> list[str] | None:
        state[node] = 1
        stack.append(node)
        for dep in tasks_by_id[node].get("depends_on", []):
            if dep not in tasks_by_id:
                continue
            if state.get(dep, 0) == 1:
                idx = stack.index(dep)
                return stack[idx:] + [dep]
            if state.get(dep, 0) == 0:
                cyc = dfs(dep)
                if cyc:
                    return cyc
        stack.pop()
        state[node] = 2
        return None

    for tid in tasks_by_id:
        if state.get(tid, 0) == 0:
            cyc = dfs(tid)
            if cyc:
                return cyc
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate PRD coverage, ownership, and DAG for tasks.json")
    parser.add_argument("--prd", required=True, help="Path to run/prd.md")
    parser.add_argument("--tasks", required=True, help="Path to run/tasks.json")
    parser.add_argument("--plan", default="", help="Optional path to run/plan.md")
    parser.add_argument("--out", default="", help="Optional path to write gate.json")
    args = parser.parse_args()

    checks: list[dict] = []
    feedback_parts: list[str] = []

    if not os.path.isfile(args.prd) or not os.path.isfile(args.tasks):
        checks.append({"name": "inputs_exist", "ok": False, "detail": "prd.md or tasks.json missing"})
        payload = write_gate_json(args.out or None, "plan", "plan", False, checks, "Missing prd.md or tasks.json")
        print(json.dumps(payload, indent=2))
        return 1

    with open(args.prd, encoding="utf-8") as fh:
        prd_text = fh.read()
    try:
        tasks_doc = load_json(args.tasks)
    except Exception as exc:
        checks.append({"name": "tasks_json_valid", "ok": False, "detail": str(exc)})
        payload = write_gate_json(args.out or None, "plan", "plan", False, checks, f"Invalid tasks.json: {exc}")
        print(json.dumps(payload, indent=2))
        return 1

    tasks = tasks_doc.get("tasks") if isinstance(tasks_doc, dict) else None
    if not isinstance(tasks, list) or not tasks:
        checks.append({"name": "tasks_non_empty", "ok": False, "detail": "tasks array missing or empty"})
        payload = write_gate_json(args.out or None, "plan", "plan", False, checks, "tasks.json must contain a non-empty tasks array")
        print(json.dumps(payload, indent=2))
        return 1

    # 1. Schema / required fields & unique IDs
    schema_errors: list[str] = []
    tasks_by_id: dict[str, dict] = {}
    for idx, t in enumerate(tasks):
        if not isinstance(t, dict):
            schema_errors.append(f"tasks[{idx}] is not an object")
            continue
        tid = t.get("id")
        if not tid or not isinstance(tid, str):
            schema_errors.append(f"tasks[{idx}] missing string id")
            continue
        if tid in tasks_by_id:
            schema_errors.append(f"duplicate task id {tid}")
        tasks_by_id[tid] = t
        if t.get("owner") not in VALID_OWNERS:
            schema_errors.append(f"{tid}: invalid owner {t.get('owner')!r}")
        if not isinstance(t.get("owns"), list) or not t["owns"]:
            schema_errors.append(f"{tid}: owns must be a non-empty list")
        if not isinstance(t.get("done_when"), list) or not t["done_when"]:
            schema_errors.append(f"{tid}: done_when must be a non-empty list")
        if not isinstance(t.get("depends_on"), list):
            schema_errors.append(f"{tid}: depends_on must be a list")
        if not isinstance(t.get("reqs"), list):
            schema_errors.append(f"{tid}: reqs must be a list")

    checks.append({
        "name": "tasks_schema",
        "ok": not schema_errors,
        "detail": "; ".join(schema_errors[:5]) if schema_errors else f"{len(tasks)} tasks valid",
    })
    if schema_errors:
        feedback_parts.extend(schema_errors[:5])

    # 2. Requirement coverage
    req_ids = extract_req_ids(prd_text)
    covered: set[str] = set()
    for t in tasks:
        if isinstance(t, dict):
            for r in t.get("reqs", []) or []:
                covered.add(str(r))
    missing_reqs = [r for r in req_ids if r not in covered]
    checks.append({
        "name": "req_coverage",
        "ok": not missing_reqs,
        "detail": f"missing {missing_reqs}" if missing_reqs else f"all {len(req_ids)} requirements mapped",
    })
    if missing_reqs:
        feedback_parts.append(f"Requirements not mapped to any task: {', '.join(missing_reqs)}")

    # 3. Unique file ownership + shared root rules
    overlaps: list[str] = []
    root_violations: list[str] = []
    for i, t1 in enumerate(tasks):
        if not isinstance(t1, dict):
            continue
        owner1 = t1.get("owner")
        for g1 in t1.get("owns", []) or []:
            ng1 = normalize_rel(str(g1))
            if owner1 != "data" and any(ng1 == p or ng1.startswith(p) for p in DATA_ONLY_PATTERNS):
                root_violations.append(f"{t1.get('id')} ({owner1}) cannot own shared/data path {ng1}")
        for t2 in tasks[i + 1 :]:
            if not isinstance(t2, dict):
                continue
            for g1 in t1.get("owns", []) or []:
                for g2 in t2.get("owns", []) or []:
                    if globs_overlap(str(g1), str(g2)):
                        overlaps.append(f"{t1.get('id')} ({g1}) overlaps {t2.get('id')} ({g2})")

    ownership_ok = not overlaps and not root_violations
    checks.append({
        "name": "unique_ownership",
        "ok": ownership_ok,
        "detail": "; ".join((overlaps + root_violations)[:5]) if not ownership_ok else "disjoint ownership globs",
    })
    if not ownership_ok:
        feedback_parts.extend((overlaps + root_violations)[:5])

    # 4. Dependency DAG & valid depends_on IDs
    missing_deps: list[str] = []
    for tid, t in tasks_by_id.items():
        for dep in t.get("depends_on", []) or []:
            if dep not in tasks_by_id:
                missing_deps.append(f"{tid} depends_on unknown {dep}")
    cycle = detect_cycle(tasks_by_id)
    dag_ok = not missing_deps and cycle is None
    dag_detail = "acyclic DAG"
    if missing_deps:
        dag_detail = "; ".join(missing_deps[:5])
    elif cycle:
        dag_detail = "cycle detected: " + " -> ".join(cycle)
    checks.append({"name": "acyclic_dag", "ok": dag_ok, "detail": dag_detail})
    if not dag_ok:
        feedback_parts.append(dag_detail)

    # 5. No secrets
    secret_hits = find_secrets(json.dumps(tasks_doc))
    if args.plan and os.path.isfile(args.plan):
        with open(args.plan, encoding="utf-8") as fh:
            secret_hits.extend(find_secrets(fh.read()))
    checks.append({
        "name": "no_secrets",
        "ok": not secret_hits,
        "detail": f"secrets found: {secret_hits}" if secret_hits else "clean",
    })
    if secret_hits:
        feedback_parts.append(f"Remove secrets: {', '.join(secret_hits)}")

    passed = all(c["ok"] for c in checks)
    feedback = "Plan gate passed." if passed else " | ".join(feedback_parts)
    payload = write_gate_json(args.out or None, "plan", "plan", passed, checks, feedback, {"tasks": len(tasks)})
    print(json.dumps(payload, indent=2))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
