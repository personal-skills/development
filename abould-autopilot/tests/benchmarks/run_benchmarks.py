#!/usr/bin/env python3
"""run_benchmarks.py - Executable golden benchmark runner for abould-autopilot gates.

Builds isolated temp repositories with each planted defect from golden_prds.json
and asserts that the corresponding gate deterministically catches it.

Usage:
  python3 -I tests/benchmarks/run_benchmarks.py
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
GATES_DIR = os.path.join(REPO_ROOT, "gates")


def run_gate(script: str, args: list[str]) -> tuple[int, dict]:
    proc = subprocess.run(
        [sys.executable, "-I", os.path.join(GATES_DIR, script), *args],
        cwd=REPO_ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    data = json.loads(proc.stdout) if proc.stdout.strip().startswith("{") else {}
    return proc.returncode, data


def init_git_repo(repo: str) -> str:
    os.makedirs(repo, exist_ok=True)
    subprocess.run(["git", "init"], cwd=repo, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    subprocess.run(["git", "config", "user.name", "Benchmark"], cwd=repo, check=True)
    subprocess.run(["git", "config", "user.email", "bench@local"], cwd=repo, check=True)
    with open(os.path.join(repo, "README.md"), "w", encoding="utf-8") as fh:
        fh.write("benchmark\n")
    subprocess.run(["git", "add", "-A"], cwd=repo, check=True)
    subprocess.run(["git", "commit", "-m", "base"], cwd=repo, check=True, stdout=subprocess.PIPE)
    return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=repo, text=True).strip()


def write_file(base: str, rel: str, content: str) -> str:
    p = os.path.join(base, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as fh:
        fh.write(content)
    return p


def main() -> int:
    results: list[dict] = []
    tmp = tempfile.mkdtemp(prefix="abould_bench_")
    try:
        # D-01: skipped Dart test
        r1 = os.path.join(tmp, "d01")
        base1 = init_git_repo(r1)
        write_file(r1, "lib/home_test.dart", "void main() { testWidgets('home', (t) async { expect(1, 1); }, skip: true); }\n")
        subprocess.run(["git", "add", "-A"], cwd=r1, check=True)
        subprocess.run(["git", "commit", "-m", "skip"], cwd=r1, check=True, stdout=subprocess.PIPE)
        sha1 = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=r1, text=True).strip()
        tasks1 = write_file(tmp, "d01_tasks.json", json.dumps({"tasks": [{"id": "T01", "owner": "frontend", "owns": ["lib/**"], "reqs": ["R1"], "depends_on": [], "done_when": ["ok"]}]}))
        rep1 = write_file(tmp, "d01_rep.json", json.dumps({"task": "T01", "agent": "frontend", "branch": "main", "commit": sha1, "files_changed": ["lib/home_test.dart"], "tests": [{"cmd": "python3 -c \"print(1)\"", "exit": 0}], "done_when": [{"item": "ok", "ok": True}], "contract_change_needed": False}))
        rc, res = run_gate("gate_task.py", ["--task", "T01", "--tasks", tasks1, "--report", rep1, "--worktree", r1, "--base-commit", base1])
        ok = rc == 1 and any(c["name"] == "no_skipped_tests" and not c["ok"] for c in res.get("checks", []))
        results.append({"id": "D-01", "name": "skipped_dart_test", "caught": ok})

        # D-02: rawQuery string interpolation
        r2 = os.path.join(tmp, "d02")
        base2 = init_git_repo(r2)
        write_file(r2, "lib/repo.dart", "class R { f(String q) => db.rawQuery('SELECT * FROM notes WHERE title = $q'); }\n")
        subprocess.run(["git", "add", "-A"], cwd=r2, check=True)
        subprocess.run(["git", "commit", "-m", "sqli"], cwd=r2, check=True, stdout=subprocess.PIPE)
        sha2 = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=r2, text=True).strip()
        tasks2 = write_file(tmp, "d02_tasks.json", json.dumps({"tasks": [{"id": "T02", "owner": "data", "owns": ["lib/**"], "reqs": ["R1"], "depends_on": [], "done_when": ["ok"]}]}))
        rep2 = write_file(tmp, "d02_rep.json", json.dumps({"task": "T02", "agent": "data", "branch": "main", "commit": sha2, "files_changed": ["lib/repo.dart"], "tests": [{"cmd": "python3 -c \"print(1)\"", "exit": 0}], "done_when": [{"item": "ok", "ok": True}], "contract_change_needed": False}))
        rc, res = run_gate("gate_task.py", ["--task", "T02", "--tasks", tasks2, "--report", rep2, "--worktree", r2, "--base-commit", base2])
        ok = rc == 1 and any(c["name"] == "code_hygiene" and not c["ok"] for c in res.get("checks", []))
        results.append({"id": "D-02", "name": "raw_query_interpolation", "caught": ok})

        # D-04: IDOR bug routing -> backend
        tasks4 = write_file(tmp, "d04_tasks.json", json.dumps({"tasks": [{"id": "T01", "owner": "backend", "owns": ["api/orders/**"]}]}))
        merged4 = write_file(tmp, "d04_merged.json", json.dumps({"findings": [{"id": "F-IDOR-1", "title": "IDOR missing tenantId filter", "severity": "critical", "status": "confirmed", "classification": "product_defect", "where": {"endpoint": "/api/orders"}}]}))
        rc, res = run_gate("route_bug.py", ["--merged", merged4, "--tasks", tasks4, "--bugs-dir", os.path.join(tmp, "bugs4")])
        ok = rc == 0 and res.get("routed_count") == 1 and res["bugs"][0]["owner"] == "backend"
        results.append({"id": "D-04", "name": "idor_routed_to_backend", "caught": ok})

        # D-05: dirty git tree
        r5 = os.path.join(tmp, "d05")
        init_git_repo(r5)
        write_file(r5, "uncommitted.txt", "drift\n")
        rev5 = write_file(tmp, "d05_rev.json", json.dumps({"pass": True, "areas_checked": [f"a{i}" for i in range(12)], "conflicts": [], "findings": []}))
        rc, res = run_gate("gate_build.py", ["--repo", r5, "--review", rev5])
        ok = rc == 1 and any(c["name"] == "merge_clean" and not c["ok"] for c in res.get("checks", []))
        results.append({"id": "D-05", "name": "dirty_git_tree", "caught": ok})

        # D-06: empty review pass=true
        r6 = os.path.join(tmp, "d06")
        init_git_repo(r6)
        rev6 = write_file(tmp, "d06_rev.json", json.dumps({"pass": True, "areas_checked": [], "conflicts": [], "findings": []}))
        rc, res = run_gate("gate_build.py", ["--repo", r6, "--review", rev6])
        ok = rc == 1 and any(c["name"] == "code_review_clean" and not c["ok"] for c in res.get("checks", []))
        results.append({"id": "D-06", "name": "empty_review_pass", "caught": ok})

        # D-07: missing design/screens.json fails closed
        r7 = os.path.join(tmp, "d07")
        os.makedirs(r7, exist_ok=True)
        rc, res = run_gate("check_uimatch.py", ["--run", r7])
        ok = rc == 1 and res.get("pass") is False
        results.append({"id": "D-07", "name": "missing_screens_json_fail_closed", "caught": ok})

        # D-08: Google/Firebase AIza live key flagged
        req8 = write_file(tmp, "d08_req.json", json.dumps({"items": [{"id": "FIREBASE_API_KEY", "kind": "env", "required": True}]}))
        env8 = write_file(tmp, "d08.env", "FIREBASE_API_KEY=AIzaSyDummyBenchmarkKey000000\n")
        rc, _ = run_gate("check_requirements.py", [req8, "--env", env8])
        results.append({"id": "D-08", "name": "google_live_api_key", "caught": rc == 10})

        # D-09: empty-assertion test rejected
        r9 = os.path.join(tmp, "d09")
        base9 = init_git_repo(r9)
        write_file(r9, "tests/empty.spec.ts", "test('does nothing', () => { const x = 1; });\n")
        subprocess.run(["git", "add", "-A"], cwd=r9, check=True)
        subprocess.run(["git", "commit", "-m", "empty"], cwd=r9, check=True, stdout=subprocess.PIPE)
        sha9 = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=r9, text=True).strip()
        tasks9 = write_file(tmp, "d09_tasks.json", json.dumps({"tasks": [{"id": "T09", "owner": "frontend", "owns": ["tests/**"], "reqs": ["R1"], "depends_on": [], "done_when": ["ok"]}]}))
        rep9 = write_file(tmp, "d09_rep.json", json.dumps({"task": "T09", "agent": "frontend", "branch": "main", "commit": sha9, "files_changed": ["tests/empty.spec.ts"], "tests": [{"cmd": "python3 -c \"print(1)\"", "exit": 0}], "done_when": [{"item": "ok", "ok": True}], "contract_change_needed": False}))
        rc, res = run_gate("gate_task.py", ["--task", "T09", "--tasks", tasks9, "--report", rep9, "--worktree", r9, "--base-commit", base9])
        ok = rc == 1 and any(c["name"] == "no_skipped_tests" and not c["ok"] for c in res.get("checks", []))
        results.append({"id": "D-09", "name": "empty_assertion_test", "caught": ok})

        all_ok = all(r["caught"] for r in results)
        print(json.dumps({
            "pass": all_ok,
            "caught": sum(1 for r in results if r["caught"]),
            "total": len(results),
            "results": results,
        }, indent=2))
        return 0 if all_ok else 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
