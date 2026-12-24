#!/usr/bin/env python3
"""checkpoint_stage.py - Tag git SHAs before each stage and roll back cleanly on failure.

Usage:
  python3 -I gates/checkpoint_stage.py tag --repo <repo> --run <run-id> --stage <STAGE>
  python3 -I gates/checkpoint_stage.py rollback --repo <repo> --run <run-id> --stage <STAGE>
  python3 -I gates/checkpoint_stage.py list --repo <repo> --run <run-id>
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from _common import run_cmd


def sanitize(part: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "-", part.strip())


def tag_name(run_id: str, stage: str) -> str:
    return f"autopilot/{sanitize(run_id)}/{sanitize(stage.lower())}"


def main() -> int:
    ap = argparse.ArgumentParser(description="Stage checkpoint tag & rollback helper")
    sub = ap.add_subparsers(dest="action", required=True)

    for act in ("tag", "rollback", "list"):
        p = sub.add_parser(act)
        p.add_argument("--repo", required=True)
        p.add_argument("--run", required=True)
        if act in ("tag", "rollback"):
            p.add_argument("--stage", required=True)

    args = ap.parse_args()
    repo = os.path.abspath(args.repo)

    if args.action == "tag":
        t = tag_name(args.run, args.stage)
        rc, out = run_cmd(["git", "tag", "-f", t, "HEAD"], repo, timeout=20)
        rc_sha, sha_out = run_cmd(["git", "rev-parse", t], repo, timeout=15)
        payload = {"action": "tag", "tag": t, "sha": sha_out.strip(), "ok": rc == 0 and rc_sha == 0, "detail": out.strip()}
        print(json.dumps(payload, indent=2))
        return 0 if payload["ok"] else 1

    if args.action == "rollback":
        t = tag_name(args.run, args.stage)
        rc_chk, _ = run_cmd(["git", "rev-parse", "--verify", f"refs/tags/{t}"], repo, timeout=15)
        if rc_chk != 0:
            print(json.dumps({"action": "rollback", "tag": t, "ok": False, "detail": f"tag not found: {t}"}, indent=2))
            return 1
        rc, out = run_cmd(["git", "reset", "--hard", t], repo, timeout=30)
        payload = {"action": "rollback", "tag": t, "ok": rc == 0, "detail": out.strip()}
        print(json.dumps(payload, indent=2))
        return 0 if payload["ok"] else 1

    prefix = f"autopilot/{sanitize(args.run)}/"
    rc, out = run_cmd(["git", "tag", "-l", f"{prefix}*"], repo, timeout=15)
    tags = [line.strip() for line in out.splitlines() if line.strip()]
    print(json.dumps({"action": "list", "run": args.run, "ok": rc == 0, "tags": tags}, indent=2))
    return 0 if rc == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
