#!/usr/bin/env python3
"""gate_build.py - Validate Integrator merge, build/test suites, 12-area code review, and /api/health."""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from _common import get_git_receipt, load_json, run_cmd, write_gate_json


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate merged integration build")
    parser.add_argument("--repo", required=True, help="Path to integrated repo")
    parser.add_argument("--review", required=True, help="Path to run/review.json")
    parser.add_argument("--build", default="", help="Optional path to run/build.json")
    parser.add_argument("--health-url", default="", help="Optional local health check URL (expects HTTP 200)")
    parser.add_argument("--test-cmd", default="", help="Optional full suite command to run in --repo")
    parser.add_argument("--allow-dirty", action="store_true", help="Allow uncommitted files in repo (not recommended)")
    parser.add_argument("--out", default="", help="Optional path to write gate.json")
    args = parser.parse_args()

    checks: list[dict] = []
    feedback: list[str] = []

    # 1. Clean git integration state (zero conflicts and zero uncommitted drift)
    rc, st_out = run_cmd(["git", "status", "--porcelain"], args.repo, timeout=30)
    dirty_lines = [l for l in st_out.splitlines() if l.strip()]
    conflict_lines = [l for l in dirty_lines if l[:2] in ("UU", "AA", "DD", "AU", "UA", "DU", "UD")]
    merge_ok = rc == 0 and not conflict_lines and (args.allow_dirty or not dirty_lines)
    if rc != 0:
        merge_detail = f"git status failed: {st_out.strip()}"
    elif conflict_lines:
        merge_detail = f"conflicts: {conflict_lines}"
    elif dirty_lines and not args.allow_dirty:
        merge_detail = f"uncommitted/untracked drift: {dirty_lines[:5]}"
    else:
        merge_detail = "clean integration tree"
    checks.append({
        "name": "merge_clean",
        "ok": merge_ok,
        "detail": merge_detail,
    })
    if not merge_ok:
        feedback.append(f"Integration tree not clean: {merge_detail}")

    rc_head, head_out = run_cmd(["git", "rev-parse", "HEAD"], args.repo, timeout=15)
    head_sha = head_out.strip() if rc_head == 0 else ""

    # 2. Code review report check (requires BOTH >= 12 areas checked AND pass=true)
    review_ok = False
    review_detail = f"missing {args.review}"
    if os.path.isfile(args.review):
        try:
            rev = load_json(args.review)
            conflicts = rev.get("conflicts") or []
            blockers = [f for f in (rev.get("findings") or []) if f.get("severity") in ("blocker", "critical") and f.get("status", "open") == "open"]
            areas = rev.get("areas_checked") or []
            rev_commit = str(rev.get("commit") or "").strip()
            sha_mismatch = bool(rev_commit and head_sha and rev_commit != head_sha)
            review_ok = (not conflicts) and (not blockers) and (not sha_mismatch) and (len(areas) >= 12 and rev.get("pass") is True)
            if conflicts:
                review_detail = f"merge conflicts escalated: {conflicts}"
            elif blockers:
                review_detail = f"{len(blockers)} open blocker review findings"
            elif sha_mismatch:
                review_detail = f"stale review commit {rev_commit[:7]} != HEAD {head_sha[:7]}"
            elif not review_ok:
                review_detail = "review.json must have pass=true AND >= 12 areas_checked"
            else:
                review_detail = f"12-area code review clean ({head_sha[:7] or 'verified'})"
        except Exception as exc:
            review_detail = f"invalid review.json: {exc}"
    checks.append({"name": "code_review_clean", "ok": review_ok, "detail": review_detail})
    if not review_ok:
        feedback.append(review_detail)

    # 3. Suite re-run (from --test-cmd or build.json)
    cmds: list[str] = []
    if args.test_cmd:
        cmds.append(args.test_cmd)
    elif args.build and os.path.isfile(args.build):
        bdoc = load_json(args.build)
        for c in bdoc.get("test_cmds", []) or []:
            cmds.append(str(c))

    if cmds:
        failures: list[str] = []
        for cmd in cmds:
            rc_t, out_t = run_cmd(cmd, args.repo, timeout=240)
            if rc_t != 0:
                failures.append(f"`{cmd}` exited {rc_t}: {out_t[-200:]}")
        suites_ok = not failures
        checks.append({
            "name": "suites_green",
            "ok": suites_ok,
            "detail": "; ".join(failures) if failures else f"all {len(cmds)} suite(s) passed",
        })
        if not suites_ok:
            feedback.append("; ".join(failures))

    # 4. Health check URL
    health_url = args.health_url
    if not health_url and args.build and os.path.isfile(args.build):
        bdoc = load_json(args.build)
        health_url = bdoc.get("health_url", "")
    if health_url:
        health_ok = False
        health_detail = ""
        try:
            with urllib.request.urlopen(urllib.request.Request(health_url, method="GET"), timeout=8) as resp:
                health_ok = resp.status == 200
                health_detail = f"HTTP {resp.status}"
        except Exception as exc:
            health_detail = str(exc)
        checks.append({"name": "health_200", "ok": health_ok, "detail": health_detail})
        if not health_ok:
            feedback.append(f"Health endpoint check failed ({health_url}): {health_detail}")

    receipt = get_git_receipt(args.repo)
    passed = all(c["ok"] for c in checks)
    payload = write_gate_json(
        args.out or None,
        "build",
        "integration",
        passed,
        checks,
        "Build gate passed." if passed else " | ".join(feedback),
        {"receipt": receipt},
    )
    print(json.dumps(payload, indent=2))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
