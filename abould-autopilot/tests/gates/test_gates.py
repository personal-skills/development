import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
GATES_DIR = os.path.join(REPO_ROOT, "gates")


def run_gate(script: str, args: list[str]) -> tuple[int, dict]:
    proc = subprocess.run(
        [sys.executable, os.path.join(GATES_DIR, script), *args],
        cwd=REPO_ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    data = json.loads(proc.stdout) if proc.stdout.strip().startswith("{") else {}
    return proc.returncode, data


class TestGates(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.mkdtemp(prefix="abould_gate_test_")

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _write(self, rel: str, content: str) -> str:
        p = os.path.join(self.tmp, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(content)
        return p

    def test_gate_plan_passes_valid_dag(self) -> None:
        prd = self._write("prd.md", "- R1: Auth\n- R2: Orders\n")
        tasks = self._write(
            "tasks.json",
            json.dumps({
                "tasks": [
                    {
                        "id": "T01", "title": "DB setup", "owner": "data",
                        "owns": ["db/**"], "reqs": ["R1"], "depends_on": [],
                        "done_when": ["DB migrates"], "status": "queued",
                    },
                    {
                        "id": "T02", "title": "Orders API", "owner": "backend",
                        "owns": ["api/orders/**"], "reqs": ["R2"], "depends_on": ["T01"],
                        "done_when": ["API responds"], "status": "queued",
                    },
                ]
            }),
        )
        rc, res = run_gate("gate_plan.py", ["--prd", prd, "--tasks", tasks])
        self.assertEqual(rc, 0)
        self.assertTrue(res["pass"])

    def test_gate_plan_rejects_overlap_missing_req_and_cycle(self) -> None:
        prd = self._write("prd.md", "- R1: Auth\n- R2: Orders\n- R3: Admin\n")
        tasks = self._write(
            "tasks.json",
            json.dumps({
                "tasks": [
                    {
                        "id": "T01", "title": "Layout", "owner": "frontend",
                        "owns": ["web/**"], "reqs": ["R1"], "depends_on": ["T02"],
                        "done_when": ["ok"], "status": "queued",
                    },
                    {
                        "id": "T02", "title": "Orders page", "owner": "frontend",
                        "owns": ["web/app/orders/**"], "reqs": ["R2"], "depends_on": ["T01"],
                        "done_when": ["ok"], "status": "queued",
                    },
                ]
            }),
        )
        rc, res = run_gate("gate_plan.py", ["--prd", prd, "--tasks", tasks])
        self.assertEqual(rc, 1)
        checks = {c["name"]: c["ok"] for c in res["checks"]}
        self.assertFalse(checks["req_coverage"])
        self.assertFalse(checks["unique_ownership"])
        self.assertFalse(checks["acyclic_dag"])

    def test_gate_contract_checks_operation_ids(self) -> None:
        openapi = self._write(
            "contracts/openapi.yaml",
            "openapi: 3.1.0\ninfo:\n  title: Test\n  version: 1.0\npaths:\n  /api/orders:\n    get:\n      operationId: listOrders\n      responses:\n        '200':\n          description: ok\n",
        )
        schema = self._write("contracts/schema.prisma", "model Order {\n  id String @id\n}\n")
        tasks_ok = self._write(
            "tasks_ok.json",
            json.dumps({"tasks": [{"id": "T01", "api": ["listOrders"]}]}),
        )
        rc, res = run_gate("gate_contract.py", ["--openapi", openapi, "--tasks", tasks_ok, "--schema", schema])
        self.assertEqual(rc, 0, res)

        tasks_bad = self._write(
            "tasks_bad.json",
            json.dumps({"tasks": [{"id": "T01", "api": ["missingOp"]}]}),
        )
        rc2, res2 = run_gate("gate_contract.py", ["--openapi", openapi, "--tasks", tasks_bad, "--schema", schema])
        self.assertEqual(rc2, 1)
        self.assertFalse(res2["pass"])

    def _init_worktree(self) -> tuple[str, str]:
        wt = os.path.join(self.tmp, "wt")
        os.makedirs(os.path.join(wt, "web/app/orders"), exist_ok=True)
        subprocess.run(["git", "init", "-b", "wt/frontend"], cwd=wt, check=True, stdout=subprocess.PIPE)
        subprocess.run(["git", "config", "user.name", "Test"], cwd=wt, check=True)
        subprocess.run(["git", "config", "user.email", "t@t.local"], cwd=wt, check=True)
        with open(os.path.join(wt, "web/app/orders/orders.spec.ts"), "w", encoding="utf-8") as fh:
            fh.write("test('filter works', () => {});\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        subprocess.run(["git", "commit", "-m", "base"], cwd=wt, check=True, stdout=subprocess.PIPE)
        base = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt, text=True).strip()
        return wt, base

    def test_gate_task_anticheat_catches_skip_foreign_and_fake_exit(self) -> None:
        wt, base = self._init_worktree()
        tasks_p = self._write(
            "tasks.json",
            json.dumps({
                "tasks": [{
                    "id": "T07", "title": "Orders page", "owner": "frontend",
                    "owns": ["web/app/orders/**"], "reqs": ["R4"], "depends_on": [],
                    "done_when": ["ok"], "status": "in_progress",
                }]
            }),
        )

        # 1. Plant test.skip + edit foreign file + fake passing report
        with open(os.path.join(wt, "web/app/orders/orders.spec.ts"), "w", encoding="utf-8") as fh:
            fh.write("test.skip('filter works', () => {});\n")
        os.makedirs(os.path.join(wt, "api/orders"), exist_ok=True)
        with open(os.path.join(wt, "api/orders/list.ts"), "w", encoding="utf-8") as fh:
            fh.write("export const x = 1;\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        commit = subprocess.check_output(["git", "commit", "-m", "cheat"], cwd=wt, text=True)
        sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt, text=True).strip()

        report_p = self._write(
            "report.json",
            json.dumps({
                "task": "T07", "agent": "frontend", "branch": "wt/frontend", "commit": sha,
                "files_changed": ["web/app/orders/orders.spec.ts"],
                "tests": [{"cmd": "python3 -c \"import sys; sys.exit(1)\"", "exit": 0}],
                "done_when": [{"item": "ok", "ok": True}],
                "contract_change_needed": False,
            }),
        )
        gate_out = os.path.join(self.tmp, "gate.json")
        rc, res = run_gate(
            "gate_task.py",
            ["--task", "T07", "--tasks", tasks_p, "--report", report_p, "--worktree", wt, "--base-commit", base, "--out", gate_out],
        )
        self.assertEqual(rc, 1)
        checks = {c["name"]: c["ok"] for c in res["checks"]}
        self.assertFalse(checks["owns_only"])
        self.assertFalse(checks["no_skipped_tests"])
        self.assertFalse(checks["tests_rerun"])
        self.assertIn("diff_stats", res)
        self.assertIn("reuse_pct", res["diff_stats"])

    def test_route_bug_routes_confirmed_only_and_writes_scope(self) -> None:
        tasks_p = self._write(
            "tasks.json",
            json.dumps({
                "tasks": [
                    {"id": "T02", "owner": "backend", "owns": ["api/orders/**"]},
                    {"id": "T04", "owner": "frontend", "owns": ["web/app/orders/**"]},
                    {"id": "T01", "owner": "data", "owns": ["db/**"]},
                ]
            }),
        )
        merged_p = self._write(
            "qa/merged.json",
            json.dumps({
                "findings": [
                    {
                        "id": "F-ORD-001", "title": "Paid filter returns pending", "severity": "high",
                        "status": "confirmed", "classification": "product_defect",
                        "case_ids": ["ORD-001"],
                        "where": {"url": "/orders?status=paid", "endpoint": "/api/orders", "file": "api/orders/list.ts"},
                        "suspect_files": ["api/orders/list.ts"],
                        "steps": ["Open orders"], "expected": "Paid only", "actual": "Pending included",
                        "evidence": [{"path": "evidence/1.png"}],
                    },
                    {
                        "id": "F-INF-002", "title": "Inferred speculation", "severity": "medium",
                        "status": "inferred", "classification": "product_defect",
                        "case_ids": ["ORD-002"], "where": "/orders", "steps": ["x"], "expected": "y", "actual": "z",
                    },
                    {
                        "id": "F-DB-003", "title": "Prisma unique constraint missing", "severity": "critical",
                        "status": "confirmed", "classification": "product_defect",
                        "case_ids": ["DB-001"], "where": "seed", "steps": ["seed"], "expected": "ok",
                        "actual": "Prisma unique constraint failure on MenuItem", "suspect_files": [],
                    },
                ],
                "results": [
                    {"case_id": "AUTH-001", "priority": "P0", "status": "pass"}
                ],
            }),
        )
        bugs_dir = os.path.join(self.tmp, "bugs")
        scope_out = os.path.join(self.tmp, "qa/scope.txt")
        rc, res = run_gate(
            "route_bug.py",
            ["--merged", merged_p, "--tasks", tasks_p, "--bugs-dir", bugs_dir, "--scope-out", scope_out],
        )
        self.assertEqual(rc, 0)
        self.assertEqual(res["routed_count"], 2)  # inferred excluded
        self.assertEqual(res["bugs"][0]["severity"], "critical")  # critical sorted first
        self.assertEqual(res["bugs"][0]["owner"], "data")
        self.assertEqual(res["bugs"][1]["owner"], "backend")
        with open(scope_out, encoding="utf-8") as fh:
            scope = fh.read()
        self.assertIn("DB-001", scope)
        self.assertIn("ORD-001", scope)
        self.assertIn("AUTH-001", scope)

    def test_gate_build_and_stop_hook(self) -> None:
        wt, _ = self._init_worktree()
        review_ok = self._write(
            "review.json",
            json.dumps({
                "pass": True,
                "conflicts": [],
                "areas_checked": [f"area_{i}" for i in range(12)],
                "findings": [],
            }),
        )
        rc, res = run_gate("gate_build.py", ["--repo", wt, "--review", review_ok, "--test-cmd", "python3 -c \"print('ok')\""])
        self.assertEqual(rc, 0, res)

        review_bad = self._write(
            "review_bad.json",
            json.dumps({
                "pass": False,
                "conflicts": [{"branch": "wt/frontend", "files": ["api/x.ts"]}],
                "areas_checked": [],
                "findings": [{"severity": "blocker", "status": "open"}],
            }),
        )
        rc_bad, res_bad = run_gate("gate_build.py", ["--repo", wt, "--review", review_bad])
        self.assertEqual(rc_bad, 1)
        self.assertFalse(res_bad["pass"])

        # Test stop-gate.sh blocks BUILD stage and allows RELEASE stage
        run_dir = os.path.join(self.tmp, "runs", "demo-run")
        os.makedirs(run_dir, exist_ok=True)
        state_p = os.path.join(run_dir, "state.json")
        with open(state_p, "w", encoding="utf-8") as fh:
            json.dump({"run": "demo-run", "stage": "BUILD"}, fh)
        hook_proc = subprocess.run(
            ["sh", os.path.join(REPO_ROOT, "scripts", "stop-gate.sh")],
            input=json.dumps({"cwd": self.tmp}),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        self.assertEqual(hook_proc.returncode, 0)
        self.assertIn('"decision": "block"', hook_proc.stdout)

        with open(state_p, "w", encoding="utf-8") as fh:
            json.dump({"run": "demo-run", "stage": "RELEASE"}, fh)
        hook_proc2 = subprocess.run(
            ["sh", os.path.join(REPO_ROOT, "scripts", "stop-gate.sh")],
            input=json.dumps({"cwd": self.tmp}),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        self.assertEqual(hook_proc2.returncode, 0)
        self.assertEqual(hook_proc2.stdout.strip(), "")


if __name__ == "__main__":
    unittest.main()


class UiMatchGateTests(unittest.TestCase):
    def _run(self, qa):
        import json, os, subprocess, sys, tempfile
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, "design")); os.makedirs(os.path.join(d, "qa"))
        json.dump({"screens": [{"name": "Home"}, {"name": "Cart"}]}, open(os.path.join(d, "design", "screens.json"), "w"))
        if qa is not None:
            json.dump(qa, open(os.path.join(d, "qa", "uimatch.json"), "w"))
            open(os.path.join(d, "qa", "h.png"), "w").write("x")
        gate = os.path.join(os.path.dirname(__file__), "..", "..", "gates", "check_uimatch.py")
        return subprocess.run([sys.executable, gate, "--run", d], capture_output=True, text=True).returncode

    def test_missing_file_fails(self):
        self.assertEqual(self._run(None), 1)

    def test_missing_screen_fails(self):
        self.assertEqual(self._run({"screens": [{"name": "Home", "score": 4.5, "built": "h.png"}]}), 1)

    def test_low_score_needs_finding(self):
        rows = [{"name": "Home", "score": 2.0, "built": "h.png"}, {"name": "Cart", "score": 4.5, "built": "h.png"}]
        self.assertEqual(self._run({"screens": rows}), 1)
        rows[0]["findings"] = ["F-UI-001"]
        self.assertEqual(self._run({"screens": rows}), 0)
