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

        # Firestore rules and JSON document schema should also pass contract gate
        rules = self._write(
            "contracts/firestore.rules",
            "rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    match /orders/{id} { allow read: if true; }\n  }\n}\n",
        )
        rc3, res3 = run_gate("gate_contract.py", ["--openapi", openapi, "--tasks", tasks_ok, "--schema", rules])
        self.assertEqual(rc3, 0, res3)

        doc_schema = self._write(
            "contracts/schema.json",
            json.dumps({"collections": {"Order": {"fields": ["id", "status"]}}}),
        )
        rc4, res4 = run_gate("gate_contract.py", ["--openapi", openapi, "--tasks", tasks_ok, "--schema", doc_schema])
        self.assertEqual(rc4, 0, res4)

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
        self.assertTrue(checks["code_hygiene"])

        # 2. Verify code_hygiene catches unsafe eval / XSS / secret-logging patterns
        wt2, base2 = self._init_worktree()
        os.makedirs(os.path.join(wt2, "api/orders"), exist_ok=True)
        with open(os.path.join(wt2, "api/orders/list.ts"), "w", encoding="utf-8") as fh:
            fh.write("export function run(x: string) { return eval(x); }\n")
        subprocess.run(["git", "add", "-A"], cwd=wt2, check=True)
        subprocess.run(["git", "commit", "-m", "unsafe"], cwd=wt2, check=True, stdout=subprocess.PIPE)
        sha2 = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt2, text=True).strip()
        tasks_p2 = self._write(
            "tasks2.json",
            json.dumps({
                "tasks": [{
                    "id": "T08", "title": "Orders API", "owner": "backend",
                    "owns": ["api/orders/**"], "reqs": ["R4"], "depends_on": [],
                    "done_when": ["ok"], "status": "in_progress",
                }]
            }),
        )
        report_p2 = self._write(
            "report2.json",
            json.dumps({
                "task": "T08", "agent": "backend", "branch": "wt/backend", "commit": sha2,
                "files_changed": ["api/orders/list.ts"],
                "tests": [{"cmd": "python3 -c \"print('ok')\"", "exit": 0}],
                "done_when": [{"item": "ok", "ok": True}],
                "contract_change_needed": False,
            }),
        )
        rc_hyg, res_hyg = run_gate(
            "gate_task.py",
            ["--task", "T08", "--tasks", tasks_p2, "--report", report_p2, "--worktree", wt2, "--base-commit", base2],
        )
        self.assertEqual(rc_hyg, 1)
        checks_hyg = {c["name"]: c["ok"] for c in res_hyg["checks"]}
        self.assertFalse(checks_hyg["code_hygiene"])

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


class UiMatchAndStackGateTests(unittest.TestCase):
    def _run_uimatch(self, qa):
        d = tempfile.mkdtemp()
        try:
            os.makedirs(os.path.join(d, "design"))
            os.makedirs(os.path.join(d, "qa"))
            with open(os.path.join(d, "design", "screens.json"), "w", encoding="utf-8") as fh:
                json.dump({"screens": [{"name": "Home"}, {"name": "Cart"}]}, fh)
            if qa is not None:
                with open(os.path.join(d, "qa", "uimatch.json"), "w", encoding="utf-8") as fh:
                    json.dump(qa, fh)
                with open(os.path.join(d, "qa", "h.png"), "w", encoding="utf-8") as fh:
                    fh.write("x")
            gate = os.path.join(GATES_DIR, "check_uimatch.py")
            return subprocess.run([sys.executable, gate, "--run", d], capture_output=True, text=True).returncode
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_uimatch_missing_and_low_score(self):
        self.assertEqual(self._run_uimatch(None), 1)
        self.assertEqual(self._run_uimatch({"screens": [{"name": "Home", "score": 4.5, "built": "h.png"}]}), 1)
        rows = [{"name": "Home", "score": 2.0, "built": "h.png"}, {"name": "Cart", "score": 4.5, "built": "h.png"}]
        self.assertEqual(self._run_uimatch({"screens": rows}), 1)
        rows[0]["findings"] = ["F-UI-001"]
        self.assertEqual(self._run_uimatch({"screens": rows}), 0)

    def test_stack_and_requirements_gates(self):
        d = tempfile.mkdtemp()
        try:
            stack_p = os.path.join(d, "stack.json")
            with open(stack_p, "w", encoding="utf-8") as fh:
                json.dump({
                    "shape": "A",
                    "platforms": ["web"],
                    "layers": {"mobile": "none", "web": "nextjs", "db": "postgres-prisma"},
                    "test_cmds": {"web": "npm test"},
                    "services_needing_keys": ["STRIPE_TEST_KEY"],
                    "reasons": {"web": "SPA", "db": "SQL"},
                }, fh)
            with open(os.path.join(d, "stack.md"), "w", encoding="utf-8") as fh:
                fh.write("# Stack\n")
            rc_s = subprocess.run([sys.executable, os.path.join(GATES_DIR, "gate_stack.py"), stack_p], capture_output=True).returncode
            self.assertEqual(rc_s, 0)

            req_p = os.path.join(d, "requirements.json")
            env_p = os.path.join(d, ".env")
            with open(req_p, "w", encoding="utf-8") as fh:
                json.dump({"items": [{"id": "STRIPE_TEST_KEY", "kind": "env", "required": True}]}, fh)
            with open(env_p, "w", encoding="utf-8") as fh:
                fh.write("STRIPE_TEST_KEY=sk_test_123456\n")
            rc_r = subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_requirements.py"), req_p, "--env", env_p], capture_output=True).returncode
            self.assertEqual(rc_r, 0)
        finally:
            shutil.rmtree(d, ignore_errors=True)


class AuditHardeningTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.mkdtemp(prefix="abould_audit_test_")

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _write(self, rel: str, content: str) -> str:
        p = os.path.join(self.tmp, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(content)
        return p

    def test_gate_build_rejects_empty_review_dirty_tree_and_stale_commit(self) -> None:
        wt = os.path.join(self.tmp, "repo")
        os.makedirs(wt, exist_ok=True)
        subprocess.run(["git", "init", "-b", "main"], cwd=wt, check=True, stdout=subprocess.PIPE)
        subprocess.run(["git", "config", "user.name", "Test"], cwd=wt, check=True)
        subprocess.run(["git", "config", "user.email", "t@t.local"], cwd=wt, check=True)
        with open(os.path.join(wt, "README.md"), "w", encoding="utf-8") as fh:
            fh.write("# App\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        subprocess.run(["git", "commit", "-m", "init"], cwd=wt, check=True, stdout=subprocess.PIPE)

        empty_rev = self._write("rev_empty.json", json.dumps({"pass": True, "conflicts": [], "areas_checked": []}))
        rc_e, _ = run_gate("gate_build.py", ["--repo", wt, "--review", empty_rev])
        self.assertEqual(rc_e, 1)

        stale_rev = self._write("rev_stale.json", json.dumps({
            "pass": True, "commit": "000000000000", "conflicts": [],
            "areas_checked": [f"a{i}" for i in range(12)],
        }))
        rc_s, _ = run_gate("gate_build.py", ["--repo", wt, "--review", stale_rev])
        self.assertEqual(rc_s, 1)

        ok_rev = self._write("rev_ok.json", json.dumps({
            "pass": True, "conflicts": [], "areas_checked": [f"a{i}" for i in range(12)],
        }))
        with open(os.path.join(wt, "uncommitted.dart"), "w", encoding="utf-8") as fh:
            fh.write("// drift\n")
        rc_d, _ = run_gate("gate_build.py", ["--repo", wt, "--review", ok_rev])
        self.assertEqual(rc_d, 1)

    def test_check_uimatch_fails_closed_when_screens_missing(self) -> None:
        empty_run = os.path.join(self.tmp, "run_no_screens")
        os.makedirs(empty_run, exist_ok=True)
        rc, res = run_gate("check_uimatch.py", ["--run", empty_run])
        self.assertEqual(rc, 1)
        self.assertFalse(res["pass"])

    def test_flutter_task_rules_contract_local_only_stack_and_requirements(self) -> None:
        # 1. Dart skip: true + rawQuery $ interpolation + min-reuse enforcement
        wt = os.path.join(self.tmp, "flutter_wt")
        os.makedirs(os.path.join(wt, "lib/data"), exist_ok=True)
        os.makedirs(os.path.join(wt, "integration"), exist_ok=True)
        subprocess.run(["git", "init", "-b", "wt/frontend"], cwd=wt, check=True, stdout=subprocess.PIPE)
        subprocess.run(["git", "config", "user.name", "Test"], cwd=wt, check=True)
        subprocess.run(["git", "config", "user.email", "t@t.local"], cwd=wt, check=True)
        with open(os.path.join(wt, "integration/app_test.dart"), "w", encoding="utf-8") as fh:
            fh.write("void main() { testWidgets('ok', (t) async {}); }\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        subprocess.run(["git", "commit", "-m", "base"], cwd=wt, check=True, stdout=subprocess.PIPE)
        base = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt, text=True).strip()

        with open(os.path.join(wt, "integration/app_test.dart"), "w", encoding="utf-8") as fh:
            fh.write("void main() { testWidgets('ok', (t) async {}, skip: true); }\n")
        with open(os.path.join(wt, "lib/data/notes.dart"), "w", encoding="utf-8") as fh:
            fh.write("Future<void> q(db, String id) => db.rawQuery('SELECT * FROM notes WHERE id = $id');\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        subprocess.run(["git", "commit", "-m", "dart_issues"], cwd=wt, check=True, stdout=subprocess.PIPE)
        sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt, text=True).strip()

        tasks_p = self._write("tasks_f.json", json.dumps({
            "tasks": [{"id": "T01", "owner": "frontend", "owns": ["integration/**", "lib/data/**"], "reqs": ["R1"], "done_when": ["ok"]}]
        }))
        rep_p = self._write("rep_f.json", json.dumps({
            "task": "T01", "agent": "frontend", "branch": "wt/frontend", "commit": sha,
            "files_changed": ["integration/app_test.dart", "lib/data/notes.dart"],
            "tests": [{"cmd": "python3 -c \"print('ok')\"", "exit": 0}],
            "done_when": [{"ok": True}], "contract_change_needed": False,
        }))
        rc_t, res_t = run_gate("gate_task.py", [
            "--task", "T01", "--tasks", tasks_p, "--report", rep_p, "--worktree", wt, "--base-commit", base, "--min-reuse", "105",
        ])
        self.assertEqual(rc_t, 1)
        chk = {c["name"]: c["ok"] for c in res_t["checks"]}
        self.assertFalse(chk["no_skipped_tests"])
        self.assertFalse(chk["code_hygiene"])
        self.assertFalse(chk["diff_hygiene"])

        # 2. Local-only SQLite contract & sqflite stack
        schema_sql = self._write("contracts/schema.sql", "CREATE TABLE notes (id TEXT PRIMARY KEY, title TEXT);\n")
        rc_c, _ = run_gate("gate_contract.py", ["--local-only", "--schema", schema_sql, "--tasks", tasks_p])
        self.assertEqual(rc_c, 0)

        stack_f = self._write("stack_f.json", json.dumps({
            "shape": "B", "platforms": ["android"],
            "layers": {"mobile": "flutter", "web": "none", "db": "sqflite"},
            "test_cmds": {"mobile": "flutter test"}, "services_needing_keys": [],
            "reasons": {"mobile": "offline", "db": "local sqlite"},
        }))
        self._write("stack.md", "# Stack\n")
        rc_sf = subprocess.run([sys.executable, os.path.join(GATES_DIR, "gate_stack.py"), stack_f], capture_output=True).returncode
        self.assertEqual(rc_sf, 0)

        # 3. route_bug uses _test.dart for Dart projects & check_requirements catches AIza live key
        merged_dart = self._write("merged_dart.json", json.dumps({
            "findings": [{
                "id": "F-MOB-001", "title": "Crash", "severity": "high", "status": "confirmed",
                "classification": "product_defect", "where": {"file": "lib/data/notes.dart"},
                "suspect_files": ["lib/data/notes.dart"],
            }]
        }))
        rc_rb, res_rb = run_gate("route_bug.py", [
            "--merged", merged_dart, "--tasks", tasks_p, "--bugs-dir", os.path.join(self.tmp, "dart_bugs"),
        ])
        self.assertEqual(rc_rb, 0)
        self.assertEqual(res_rb["bugs"][0]["regression_test"], "qa/regression/F-MOB-001_test.dart")

        req_g = self._write("req_g.json", json.dumps({"items": [{"id": "GOOGLE_KEY", "kind": "env", "required": True}]}))
        env_g = self._write(".env.g", "GOOGLE_KEY=AIzaSyDummyLivePattern123456\n")
        rc_rg = subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_requirements.py"), req_g, "--env", env_g], capture_output=True).returncode
        self.assertEqual(rc_rg, 10)

        # 4. gate_plan catches frontend owning lib/data/db/**
        prd_d = self._write("prd_d.md", "- R1: Notes\n")
        tasks_d = self._write("tasks_d.json", json.dumps({
            "tasks": [{"id": "T01", "title": "DB", "owner": "frontend", "owns": ["lib/data/db/**"], "reqs": ["R1"], "depends_on": [], "done_when": ["ok"]}]
        }))
        rc_pd, res_pd = run_gate("gate_plan.py", ["--prd", prd_d, "--tasks", tasks_d])
        self.assertEqual(rc_pd, 1)
        self.assertFalse({c["name"]: c["ok"] for c in res_pd["checks"]}["unique_ownership"])

    def test_gate_design_and_uimatch_enforce_3_7_abould_design_bar(self) -> None:
        run_d = os.path.join(self.tmp, "design_run")
        design_d = os.path.join(run_d, "design")
        os.makedirs(os.path.join(design_d, "preview"), exist_ok=True)
        with open(os.path.join(run_d, "prd.md"), "w", encoding="utf-8") as fh:
            fh.write("- R1: Sign in\n")
        with open(os.path.join(design_d, "tokens.json"), "w", encoding="utf-8") as fh:
            json.dump({
                "light": {
                    "bg": "#FEFEFE", "surface": "#FFFFFF", "text": "#121212",
                    "muted": "#5C6662", "primary": "#1C8A6A", "primary_strong": "#136650", "border": "#DCE5E1"
                },
                "dark": {
                    "bg": "#0F1412", "surface": "#171D1A", "text": "#F2F5F4",
                    "muted": "#A3ADA9", "primary": "#1C8A6A", "primary_strong": "#5DD1AE", "border": "#2A3530"
                },
                "spacing": {"sm": 8}, "radius": {"md": 12}
            }, fh)
        with open(os.path.join(design_d, "screens.json"), "w", encoding="utf-8") as fh:
            json.dump({"screens": [{"name": "Login", "route": "/login", "requirements": ["R1"], "preview": "preview/login.html"}]}, fh)
        with open(os.path.join(design_d, "style-spec.md"), "w", encoding="utf-8") as fh:
            fh.write("# Bento\n")
        with open(os.path.join(design_d, "handoff.md"), "w", encoding="utf-8") as fh:
            fh.write("States: loading, empty, error, success\n")
        with open(os.path.join(design_d, "preview", "index.html"), "w", encoding="utf-8") as fh:
            fh.write("<!doctype html><html><style>:root{--bg:#FEFEFE}</style><body>Index</body></html>")
        # Minimal unstyled preview + missing foundations.md + 3.4 visual score MUST fail
        with open(os.path.join(design_d, "preview", "login.html"), "w", encoding="utf-8") as fh:
            fh.write("<h1>Login</h1>")
        with open(os.path.join(design_d, "state.json"), "w", encoding="utf-8") as fh:
            json.dump({"auditErrors": 0, "judges": {"visual": {"average": 3.4}}, "openFindings": []}, fh)

        rc_fail, res_fail = run_gate("gate_design.py", ["--run", run_d])
        self.assertEqual(rc_fail, 1)
        self.assertIn("foundations.md", res_fail["feedback"])
        self.assertIn("3.7 bar", res_fail["feedback"])
        self.assertIn("too minimal/unstyled", res_fail["feedback"])

        # Fix foundations.md, styled CSS preview, and 4.1 judge score -> PASS
        with open(os.path.join(design_d, "foundations.md"), "w", encoding="utf-8") as fh:
            fh.write("# Foundations\nContrast >= 4.5:1\n")
        with open(os.path.join(design_d, "preview", "login.html"), "w", encoding="utf-8") as fh:
            fh.write("<!doctype html><html><head><style>:root{--bg:#FEFEFE;--primary:#1C8A6A}body{margin:0;background:var(--bg);font-family:Poppins,sans-serif}</style></head><body><main class='split-auth'>Split Auth Panel</main></body></html>")
        with open(os.path.join(design_d, "state.json"), "w", encoding="utf-8") as fh:
            json.dump({"auditErrors": 0, "judges": {"visual": {"average": 4.1}}, "openFindings": []}, fh)

        rc_ok, res_ok = run_gate("gate_design.py", ["--run", run_d])
        self.assertEqual(rc_ok, 0, res_ok)

        # check_uimatch.py default --min 3.7 rejects 3.6 with no finding, passes 3.7
        os.makedirs(os.path.join(run_d, "qa"), exist_ok=True)
        with open(os.path.join(run_d, "qa", "login.png"), "w", encoding="utf-8") as fh:
            fh.write("png")
        with open(os.path.join(run_d, "qa", "uimatch.json"), "w", encoding="utf-8") as fh:
            json.dump({"screens": [{"name": "Login", "score": 3.6, "built": "login.png"}]}, fh)
        rc_um_fail, _ = run_gate("check_uimatch.py", ["--run", run_d])
        self.assertEqual(rc_um_fail, 1)

        with open(os.path.join(run_d, "qa", "uimatch.json"), "w", encoding="utf-8") as fh:
            json.dump({"screens": [{"name": "Login", "score": 3.8, "built": "login.png"}]}, fh)
        rc_um_ok, _ = run_gate("check_uimatch.py", ["--run", run_d])
        self.assertEqual(rc_um_ok, 0)

        # --strict-images rejects placeholder text PNG and accepts real PNG header
        rc_um_strict_fail, _ = run_gate("check_uimatch.py", ["--run", run_d, "--strict-images"])
        self.assertEqual(rc_um_strict_fail, 1)
        with open(os.path.join(run_d, "qa", "login.png"), "wb") as fh:
            fh.write(b"\x89PNG\r\n\x1a\n" + b"\x00" * 32)
        rc_um_strict_ok, _ = run_gate("check_uimatch.py", ["--run", run_d, "--strict-images"])
        self.assertEqual(rc_um_strict_ok, 0)

    def test_merged_non_rest_contracts_telemetry_checkpoint_and_motion(self) -> None:
        # 1. GraphQL, gRPC, tRPC contract validation + expo-sqlite / watermelondb stack support
        tasks_p = self._write("tasks_m.json", json.dumps({"tasks": [{"id": "T01", "api": ["health"], "owner": "data", "owns": ["db/**"]}]}))
        gql_p = self._write("schema.graphql", "type Query { health: String! }\n")
        self.assertEqual(run_gate("gate_contract.py", ["--graphql", gql_p, "--tasks", tasks_p])[0], 0)
        proto_p = self._write("service.proto", "syntax = \"proto3\";\nservice Svc { rpc health (Req) returns (Res); }\n")
        self.assertEqual(run_gate("gate_contract.py", ["--proto", proto_p, "--tasks", tasks_p])[0], 0)
        trpc_p = self._write("router.ts", "export const r = router({ health: publicProcedure.query(() => 'ok') });\n")
        self.assertEqual(run_gate("gate_contract.py", ["--trpc", trpc_p, "--tasks", tasks_p])[0], 0)

        self._write("stack.md", "# Stack\n")
        for db_name in ("expo-sqlite", "watermelondb"):
            sp = self._write(f"stack_{db_name}.json", json.dumps({
                "shape": "B", "platforms": ["android"],
                "layers": {"mobile": "react-native", "web": "none", "db": db_name},
                "test_cmds": {"mobile": "npm test"}, "services_needing_keys": [],
                "reasons": {"mobile": "offline", "db": "local"},
            }))
            self.assertEqual(subprocess.run([sys.executable, os.path.join(GATES_DIR, "gate_stack.py"), sp], capture_output=True).returncode, 0)

        # 2. Empty assertion + AnimationController reduced-motion check
        wt = os.path.join(self.tmp, "wt_m")
        os.makedirs(os.path.join(wt, "lib"), exist_ok=True)
        subprocess.run(["git", "init", "-b", "wt/frontend"], cwd=wt, check=True, stdout=subprocess.PIPE)
        subprocess.run(["git", "config", "user.name", "Test"], cwd=wt, check=True)
        subprocess.run(["git", "config", "user.email", "t@t.local"], cwd=wt, check=True)
        with open(os.path.join(wt, "README.md"), "w", encoding="utf-8") as fh:
            fh.write("# Init\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        subprocess.run(["git", "commit", "-m", "base"], cwd=wt, check=True, stdout=subprocess.PIPE)
        base = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt, text=True).strip()

        with open(os.path.join(wt, "lib", "anim.dart"), "w", encoding="utf-8") as fh:
            fh.write("class A { f() { _ctrl.repeat(); AnimationController c; } }\n")
        with open(os.path.join(wt, "lib", "a_test.dart"), "w", encoding="utf-8") as fh:
            fh.write("void main() { testWidgets('x', (t) async { final a = 1; }); }\n")
        subprocess.run(["git", "add", "-A"], cwd=wt, check=True)
        subprocess.run(["git", "commit", "-m", "bad_motion"], cwd=wt, check=True, stdout=subprocess.PIPE)
        sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=wt, text=True).strip()

        tp2 = self._write("tp2.json", json.dumps({"tasks": [{"id": "T02", "owner": "frontend", "owns": ["lib/**"], "reqs": ["R1"], "done_when": ["ok"]}]}))
        rp2 = self._write("rp2.json", json.dumps({
            "task": "T02", "agent": "frontend", "branch": "wt/frontend", "commit": sha,
            "files_changed": ["lib/anim.dart", "lib/a_test.dart"],
            "tests": [{"cmd": "python3 -c \"print(1)\"", "exit": 0}], "done_when": [{"ok": True}], "contract_change_needed": False,
        }))
        rc_m, res_m = run_gate("gate_task.py", ["--task", "T02", "--tasks", tp2, "--report", rp2, "--worktree", wt, "--base-commit", base])
        self.assertEqual(rc_m, 1)
        chk_m = {c["name"]: c["ok"] for c in res_m["checks"]}
        self.assertFalse(chk_m["no_skipped_tests"])
        self.assertFalse(chk_m["code_hygiene"])
        self.assertTrue(res_m["receipt"]["head_sha"])

        # 3. Checkpoint tag & telemetry_summary & native_tools
        self.assertEqual(subprocess.run([sys.executable, os.path.join(GATES_DIR, "checkpoint_stage.py"), "tag", "--repo", wt, "--run", "m-1", "--stage", "BUILD"], capture_output=True).returncode, 0)
        self.assertEqual(subprocess.run([sys.executable, os.path.join(GATES_DIR, "check_native_tools.py"), "--repo", wt], capture_output=True).returncode, 0)
