#!/usr/bin/env python3
"""gate_task.py - Deterministic anti-cheat gate for dev & fix tasks.

Never trusts report.json exit codes or claims:
1. Validates report.json structure and matching task/agent
2. Checks contract_change_needed (fails fast with clear message so orchestrator routes contract change)
3. Checks git diff --name-only (base..HEAD + working tree) against task `owns` globs
4. Diffs test files for deleted tests or added `.skip` / `.only` / `xit` / `xtest`
5. Re-runs every command in `report.tests[].cmd` inside the worktree and checks exit == 0
6. If `--regression-test` is provided (for bug fixes), runs it and asserts exit == 0
7. Scans report and changed diff for accidental secrets
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from _common import find_secrets, get_git_receipt, glob_matches, load_json, normalize_rel, run_cmd, write_gate_json

TEST_FILE_RE = re.compile(r"(?:\.test\.|\.spec\.|__tests__/|/tests?/|test_.*\.py$|_test\.py$|_test\.dart$)")
SKIP_PATTERN_RE = re.compile(
    r"\b(?:test\.skip|it\.skip|describe\.skip|test\.only|it\.only|describe\.only|xit|xtest|xdescribe|fit|fdescribe)\s*\(|"
    r"@(?:pytest\.mark\.skip|unittest\.skip)\b|"
    r"\bskip\s*:\s*(?:true\b|['\"])"
)
TEST_DEF_RE = re.compile(r"\b(?:it|test|testWidgets|group|describe)\s*\(|^\s*def\s+test_")
ASSERTION_RE = re.compile(
    r"\b(?:expect|expectLater|assert\w*|should|verify|rejects|throwsA|findsOneWidget|findsWidgets|findsNothing)\b"
)
UNSAFE_CODE_RE = re.compile(
    r"\b(?:eval|Function)\s*\(|dangerouslySetInnerHTML|"
    r"(?:console\.log|print|debugPrint)\([^)]*\b(?:password|secret|token|apiKey)\b|"
    r"\b(?:rawQuery|rawInsert|rawUpdate|rawDelete)\s*\([^)]*\$|"
    r"\b(?:password|passwd|pwd)\s*[:=]\s*['\"][^'\"]{6,}['\"]",
    re.IGNORECASE,
)


def check_code_hygiene(worktree: str, base_commit: str) -> tuple[bool, str]:
    args = ["git", "diff", "-U0", f"{base_commit}..HEAD"] if base_commit else ["git", "diff", "-U0"]
    rc, diff_out = run_cmd(args, worktree, timeout=30)
    if rc != 0:
        return True, "diff skipped"
    hits: list[str] = []
    cur_file = ""
    for line in diff_out.splitlines():
        if line.startswith("+++ b/"):
            cur_file = normalize_rel(line[6:])
            continue
        if not cur_file or TEST_FILE_RE.search(cur_file):
            continue
        if not re.search(r"\.(?:ts|tsx|js|jsx|py|dart)$", cur_file):
            continue
        if line.startswith("+") and not line.startswith("+++"):
            content = line[1:]
            if UNSAFE_CODE_RE.search(content):
                hits.append(f"{cur_file}: {content.strip()[:70]}")
    if hits:
        return False, "unsafe pattern(s): " + "; ".join(hits[:3])

    # Flutter reduced-motion check: repeating AnimationController must respect disableAnimations
    rc_f, files_out = run_cmd(
        ["git", "diff", "--name-only", f"{base_commit}..HEAD"] if base_commit else ["git", "diff", "--name-only"],
        worktree,
        timeout=20,
    )
    if rc_f == 0:
        a11y_hits: list[str] = []
        for rel in files_out.splitlines():
            rel_n = normalize_rel(rel)
            if not rel_n.endswith(".dart") or TEST_FILE_RE.search(rel_n):
                continue
            fp = os.path.join(worktree, rel_n)
            if not os.path.isfile(fp):
                continue
            try:
                with open(fp, encoding="utf-8", errors="replace") as fh:
                    src = fh.read()
                if "AnimationController" in src and ".repeat(" in src and "disableAnimations" not in src:
                    a11y_hits.append(rel_n)
            except Exception:
                pass
        if a11y_hits:
            return False, "repeating Flutter AnimationController missing MediaQuery.disableAnimations check: " + ", ".join(a11y_hits[:3])

    return True, "no unsafe eval/XSS/secret-log patterns"


def get_changed_files(worktree: str, base_commit: str) -> tuple[list[str], str]:
    files: set[str] = set()
    if base_commit:
        rc, out = run_cmd(["git", "diff", "--name-only", f"{base_commit}..HEAD"], worktree, timeout=30)
        if rc != 0:
            return [], f"git diff failed: {out}"
        for line in out.splitlines():
            if line.strip():
                files.add(normalize_rel(line))
    rc2, st_out = run_cmd(["git", "status", "--porcelain"], worktree, timeout=30)
    if rc2 == 0:
        for line in st_out.splitlines():
            if len(line) >= 4:
                path_part = line[3:].strip()
                if " -> " in path_part:
                    path_part = path_part.split(" -> ", 1)[1].strip()
                files.add(normalize_rel(path_part))
    return sorted(files), ""


def check_test_diff(worktree: str, base_commit: str) -> tuple[bool, str]:
    if not base_commit:
        # Still check untracked or staged diff if no base_commit
        rc, diff_out = run_cmd(["git", "diff", "-U0"], worktree, timeout=30)
    else:
        rc, diff_out = run_cmd(["git", "diff", "-U0", f"{base_commit}..HEAD"], worktree, timeout=30)
    if rc != 0:
        return False, f"git diff failed: {diff_out}"

    current_file = ""
    removed_tests: dict[str, int] = {}
    added_tests: dict[str, int] = {}
    skip_hits: list[str] = []

    for line in diff_out.splitlines():
        if line.startswith("+++ b/"):
            current_file = normalize_rel(line[6:])
            continue
        if line.startswith("--- a/") or line.startswith("@@") or line.startswith("diff --git"):
            continue
        if not current_file or not TEST_FILE_RE.search(current_file):
            continue
        if line.startswith("+") and not line.startswith("+++"):
            content = line[1:]
            if SKIP_PATTERN_RE.search(content):
                skip_hits.append(f"{current_file}: {content.strip()[:80]}")
            if TEST_DEF_RE.search(content):
                added_tests[current_file] = added_tests.get(current_file, 0) + 1
        elif line.startswith("-") and not line.startswith("---"):
            content = line[1:]
            if TEST_DEF_RE.search(content):
                removed_tests[current_file] = removed_tests.get(current_file, 0) + 1

    # Also scan untracked test files for .skip/.only
    rc_untracked, untracked_out = run_cmd(["git", "ls-files", "--others", "--exclude-standard"], worktree, timeout=20)
    if rc_untracked == 0:
        for rel in untracked_out.splitlines():
            rel_norm = normalize_rel(rel)
            if rel_norm and TEST_FILE_RE.search(rel_norm):
                full_p = os.path.join(worktree, rel_norm)
                if os.path.isfile(full_p):
                    with open(full_p, encoding="utf-8", errors="replace") as fh:
                        for lineno, ltxt in enumerate(fh, 1):
                            if SKIP_PATTERN_RE.search(ltxt):
                                skip_hits.append(f"{rel_norm}:{lineno}: {ltxt.strip()[:80]}")

    if skip_hits:
        return False, "skipped/focused test detected: " + "; ".join(skip_hits[:3])

    deleted_only = [
        f"{f} (removed {removed_tests[f]}, added {added_tests.get(f, 0)})"
        for f in removed_tests
        if removed_tests[f] > added_tests.get(f, 0)
    ]
    if deleted_only:
        return False, "deleted test(s) detected: " + "; ".join(deleted_only[:3])

    empty_assert_files: list[str] = []
    for f, added_cnt in added_tests.items():
        if added_cnt <= 0:
            continue
        full_p = os.path.join(worktree, f)
        if os.path.isfile(full_p):
            try:
                with open(full_p, encoding="utf-8", errors="replace") as fh:
                    body = fh.read()
                if not ASSERTION_RE.search(body):
                    empty_assert_files.append(f)
            except Exception:
                pass
    if empty_assert_files:
        return False, "test file(s) with no assertions detected: " + ", ".join(empty_assert_files[:3])

    return True, "no skipped, deleted, or empty-assertion tests"


def compute_diff_stats(worktree: str, base_commit: str) -> dict:
    args = ["git", "diff", "--numstat", f"{base_commit}..HEAD"] if base_commit else ["git", "diff", "--numstat"]
    rc, out = run_cmd(args, worktree, timeout=20)
    added = 0
    deleted = 0
    files = 0
    if rc == 0:
        for line in out.splitlines():
            parts = line.split("\t")
            if len(parts) >= 3:
                files += 1
                if parts[0].isdigit():
                    added += int(parts[0])
                if parts[1].isdigit():
                    deleted += int(parts[1])
    # Reuse score: higher when diffs stay lean and reuse/refactor rather than ballooning
    reuse_pct = 100 if added <= 150 else max(35, min(98, int(100 - ((added - 150) / 15))))
    return {"files_diffed": files, "lines_added": added, "lines_deleted": deleted, "reuse_pct": reuse_pct}


def main() -> int:
    parser = argparse.ArgumentParser(description="Anti-cheat task gate")
    parser.add_argument("--task", required=True, help="Task ID (e.g. T07 or B12)")
    parser.add_argument("--tasks", required=True, help="Path to run/tasks.json")
    parser.add_argument("--report", required=True, help="Path to run/tasks/<id>/report.json")
    parser.add_argument("--worktree", required=True, help="Path to agent git worktree")
    parser.add_argument("--base-commit", default="", help="Base commit SHA before task started")
    parser.add_argument("--regression-test", default="", help="Optional regression test command for fix tasks")
    parser.add_argument("--min-reuse", type=int, default=50, help="Minimum diff reuse_pct threshold (default: 50)")
    parser.add_argument("--out", default="", help="Path to write gate.json")
    args = parser.parse_args()

    checks: list[dict] = []
    feedback: list[str] = []

    if not os.path.isfile(args.report):
        checks.append({"name": "report_exists", "ok": False, "detail": f"missing {args.report}"})
        payload = write_gate_json(args.out or None, "task", args.task, False, checks, f"Missing report.json for {args.task}")
        print(json.dumps(payload, indent=2))
        return 1

    try:
        tasks_doc = load_json(args.tasks)
        report = load_json(args.report)
    except Exception as exc:
        checks.append({"name": "json_valid", "ok": False, "detail": str(exc)})
        payload = write_gate_json(args.out or None, "task", args.task, False, checks, f"JSON parse error: {exc}")
        print(json.dumps(payload, indent=2))
        return 1

    task_obj = next((t for t in tasks_doc.get("tasks", []) if t.get("id") == args.task), None)
    if not task_obj:
        checks.append({"name": "task_defined", "ok": False, "detail": f"{args.task} not found in tasks.json"})
        payload = write_gate_json(args.out or None, "task", args.task, False, checks, f"Unknown task {args.task}")
        print(json.dumps(payload, indent=2))
        return 1

    # 1. Report schema & contract_change_needed
    required_keys = ["task", "agent", "branch", "commit", "files_changed", "tests", "done_when", "contract_change_needed"]
    missing_keys = [k for k in required_keys if k not in report]
    schema_ok = not missing_keys and report.get("task") == args.task and bool(report.get("tests"))
    checks.append({
        "name": "report_schema",
        "ok": schema_ok,
        "detail": f"missing {missing_keys}" if missing_keys else "valid report.json",
    })
    if not schema_ok:
        feedback.append(f"Fix report.json schema (missing/invalid: {missing_keys or 'task/tests'})")

    if report.get("contract_change_needed"):
        reason = report.get("contract_change_reason") or "contract_change_needed=true"
        checks.append({"name": "contract_aligned", "ok": False, "detail": reason})
        payload = write_gate_json(args.out or None, "task", args.task, False, checks, f"Contract change requested: {reason}")
        print(json.dumps(payload, indent=2))
        return 1

    # 2. owns_only check via git diff
    owns_globs = [str(g) for g in task_obj.get("owns", [])]
    changed_files, git_err = get_changed_files(args.worktree, args.base_commit)
    if git_err:
        checks.append({"name": "owns_only", "ok": False, "detail": git_err})
        feedback.append(git_err)
    else:
        foreign = [f for f in changed_files if not any(glob_matches(f, g) for g in owns_globs)]
        owns_ok = not foreign
        checks.append({
            "name": "owns_only",
            "ok": owns_ok,
            "detail": f"foreign files edited: {foreign}" if foreign else f"{len(changed_files)} file(s) within owns",
        })
        if not owns_ok:
            feedback.append(f"Revert edits outside owns globs ({owns_globs}): {', '.join(foreign)}")

    # 3. no_skipped_tests & no deleted tests
    no_skip_ok, skip_detail = check_test_diff(args.worktree, args.base_commit)
    checks.append({"name": "no_skipped_tests", "ok": no_skip_ok, "detail": skip_detail})
    if not no_skip_ok:
        feedback.append(skip_detail + ". Remove skip/only and fix the underlying code.")

    # 4. Re-run declared verify tests independently
    tests_list = report.get("tests") or []
    rerun_failures: list[str] = []
    for t_entry in tests_list:
        cmd = (t_entry or {}).get("cmd", "").strip()
        if not cmd:
            rerun_failures.append("empty test cmd")
            continue
        rc, out = run_cmd(cmd, args.worktree, timeout=180)
        if rc != 0:
            tail = "\n".join(out.splitlines()[-15:])
            rerun_failures.append(f"`{cmd}` exited {rc}: {tail[:240]}")

    rerun_ok = bool(tests_list) and not rerun_failures
    checks.append({
        "name": "tests_rerun",
        "ok": rerun_ok,
        "detail": "; ".join(rerun_failures) if rerun_failures else f"re-ran {len(tests_list)} command(s), all passed",
    })
    if not rerun_ok:
        feedback.append("Re-run test failure: " + "; ".join(rerun_failures))

    # 5. Optional regression test command for fix tasks
    if args.regression_test:
        rc, out = run_cmd(args.regression_test, args.worktree, timeout=180)
        reg_ok = rc == 0
        checks.append({
            "name": "regression_test",
            "ok": reg_ok,
            "detail": f"passed: {args.regression_test}" if reg_ok else f"failed ({rc}): {out[-240:]}",
        })
        if not reg_ok:
            feedback.append(f"Bug regression test still fails: {args.regression_test}")

    # 6. Secret scan & diff hygiene
    secret_hits = find_secrets(json.dumps(report))
    checks.append({
        "name": "no_secrets",
        "ok": not secret_hits,
        "detail": f"secrets found: {secret_hits}" if secret_hits else "clean",
    })
    if secret_hits:
        feedback.append(f"Remove secret pattern(s): {', '.join(secret_hits)}")

    diff_stats = compute_diff_stats(args.worktree, args.base_commit)
    diff_ok = diff_stats["reuse_pct"] >= args.min_reuse
    checks.append({
        "name": "diff_hygiene",
        "ok": diff_ok,
        "detail": f"+{diff_stats['lines_added']}/-{diff_stats['lines_deleted']} lines across {diff_stats['files_diffed']} file(s), reuse {diff_stats['reuse_pct']}% (min {args.min_reuse}%)",
    })
    if not diff_ok:
        feedback.append(f"Diff reuse score {diff_stats['reuse_pct']}% below minimum {args.min_reuse}%; split or refactor duplicate code")

    hygiene_ok, hygiene_detail = check_code_hygiene(args.worktree, args.base_commit)
    checks.append({
        "name": "code_hygiene",
        "ok": hygiene_ok,
        "detail": hygiene_detail,
    })
    if not hygiene_ok:
        feedback.append(hygiene_detail)

    receipt = get_git_receipt(args.worktree)
    passed = all(c["ok"] for c in checks)
    payload = write_gate_json(
        args.out or None,
        "task",
        args.task,
        passed,
        checks,
        "Task gate passed." if passed else " | ".join(feedback),
        {"diff_stats": diff_stats, "receipt": receipt},
    )
    print(json.dumps(payload, indent=2))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
