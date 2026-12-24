#!/usr/bin/env python3
"""doctor.py - One-command environment, tool, secret, and global skill sync doctor.

Checks:
1. Required tools (node, python3, git) and optional tools (flutter, dart, adb, gitleaks, semgrep, osv-scanner, k6, docker)
2. Global skill sync parity (SHA-256 hash diff against ~/.claude/skills/abould-autopilot and ~/.gemini/config/skills/abould-autopilot)
3. Optional .env live-key scan (never prints secret values)

Usage:
  python3 -I gates/doctor.py [--env .env] [--json] [--strict-sync]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(HERE)

REQUIRED_TOOLS = ("node", "python3", "git")
OPTIONAL_TOOLS = ("flutter", "dart", "adb", "ffmpeg", "gitleaks", "semgrep", "osv-scanner", "k6", "docker")
SYNC_FILES = (
    "gates/_common.py",
    "gates/gate_plan.py",
    "gates/gate_stack.py",
    "gates/gate_contract.py",
    "gates/gate_task.py",
    "gates/gate_build.py",
    "gates/check_uimatch.py",
    "gates/check_requirements.py",
    "gates/check_native_tools.py",
    "gates/check_heavy_qa.py",
    "gates/checkpoint_stage.py",
    "gates/telemetry_summary.py",
    "gates/route_bug.py",
    "gates/extract_video_frames.py",
    "gates/doctor.py",
)
LIVE_MARKERS = ("sk_live_", "rzp_live_", "pk_live_", "AIza")


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def check_tools() -> list[dict]:
    out: list[dict] = []
    for name in REQUIRED_TOOLS:
        out.append({"name": name, "required": True, "installed": bool(shutil.which(name))})
    for name in OPTIONAL_TOOLS:
        out.append({"name": name, "required": False, "installed": bool(shutil.which(name))})
    return out


def check_sync() -> list[dict]:
    home = os.path.expanduser("~")
    targets = [
        ("claude", os.path.join(home, ".claude", "skills", "abould-autopilot")),
        ("antigravity", os.path.join(home, ".gemini", "config", "skills", "abould-autopilot")),
    ]
    results: list[dict] = []
    for label, dest_root in targets:
        if not os.path.isdir(dest_root):
            results.append({"target": label, "path": dest_root, "present": False, "in_sync": False, "drifted": [], "missing": list(SYNC_FILES)})
            continue
        drifted: list[str] = []
        missing: list[str] = []
        for rel in SYNC_FILES:
            src_p = os.path.join(REPO_ROOT, rel)
            dst_p = os.path.join(dest_root, rel)
            if not os.path.isfile(src_p):
                continue
            if not os.path.isfile(dst_p):
                missing.append(rel)
            elif sha256_file(src_p) != sha256_file(dst_p):
                drifted.append(rel)
        results.append({
            "target": label,
            "path": dest_root,
            "present": True,
            "in_sync": not drifted and not missing,
            "drifted": drifted,
            "missing": missing,
        })
    return results


def check_env_live_keys(env_path: str) -> dict:
    if not env_path or not os.path.isfile(env_path):
        return {"checked": False, "path": env_path, "live_keys": []}
    live: list[str] = []
    with open(env_path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip().removeprefix("export ").strip()
            val = val.strip().strip('"').strip("'")
            if val.startswith(LIVE_MARKERS):
                live.append(key)
    return {"checked": True, "path": env_path, "live_keys": live}


def main() -> int:
    ap = argparse.ArgumentParser(description="Abould Autopilot environment & sync doctor")
    ap.add_argument("--env", default=".env", help="Optional path to .env file to scan for live keys")
    ap.add_argument("--json", action="store_true", help="Emit JSON output")
    ap.add_argument("--strict-sync", action="store_true", help="Exit 1 if global skill copies are out of sync")
    args = ap.parse_args()

    tools = check_tools()
    sync = check_sync()
    env_res = check_env_live_keys(args.env)

    missing_required = [t["name"] for t in tools if t["required"] and not t["installed"]]
    sync_issues = [s["target"] for s in sync if s["present"] and not s["in_sync"]]
    ok = (not missing_required) and (not env_res["live_keys"]) and (not args.strict_sync or not sync_issues)

    payload = {
        "ok": ok,
        "missing_required_tools": missing_required,
        "tools": tools,
        "sync": sync,
        "env": env_res,
    }

    if args.json:
        print(json.dumps(payload, indent=2))
    else:
        print("=== Abould Autopilot Doctor ===")
        for t in tools:
            tag = "OK     " if t["installed"] else ("MISSING" if t["required"] else "absent ")
            req = " (required)" if t["required"] else " (optional)"
            print(f"  {tag}  {t['name']}{req}")
        print("\n=== Global Skill Sync ===")
        for s in sync:
            if not s["present"]:
                print(f"  SKIP     {s['target']}: not installed at {s['path']}")
            elif s["in_sync"]:
                print(f"  IN SYNC  {s['target']}: {s['path']}")
            else:
                print(f"  DRIFT    {s['target']}: drifted={s['drifted']} missing={s['missing']}")
        if env_res["checked"]:
            print(f"\n=== Env Scan ({env_res['path']}) ===")
            if env_res["live_keys"]:
                print(f"  WARN     Live keys detected: {', '.join(env_res['live_keys'])}")
            else:
                print("  OK       No live keys detected")
        print("\nRESULT:", "PASS" if ok else "FAIL")

    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
