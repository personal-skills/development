#!/usr/bin/env python3
"""Check a run's requirements.json against env vars, .env, files and CLI commands.

Never prints secret values. Writes requirements-status.json next to requirements.json.
Exit 0 = all required items present, 10 = something required is missing, 2 = bad input.
Usage: python3 -I gates/check_requirements.py runs/<run>/requirements.json [--env .env]
"""
import json
import os
import shlex
import subprocess
import sys


def load_dotenv(path):
    values = {}
    if not path or not os.path.exists(path):
        return values
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip().removeprefix("export ").strip()
            values[key] = val.strip().strip('"').strip("'")
    return values


LIVE_MARKERS = ("sk_live_", "rzp_live_", "pk_live_", "AIza", "AKIA", "ghp_")


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return 2
    req_path = args[0]
    env_path = args[args.index("--env") + 1] if "--env" in args else ".env"
    try:
        with open(req_path, encoding="utf-8") as fh:
            items = json.load(fh).get("items", [])
    except Exception as exc:
        print(f"cannot read {req_path}: {exc}")
        return 2

    dotenv = load_dotenv(env_path)
    results, missing, live = [], [], []
    for it in items:
        iid, kind = it.get("id", "?"), it.get("kind", "env")
        ok = False
        if kind == "env":
            val = os.environ.get(iid) or dotenv.get(iid) or ""
            ok = bool(val)
            if ok and val.startswith(LIVE_MARKERS):
                live.append(iid)
        elif kind == "file":
            ok = os.path.exists(os.path.expanduser(it.get("path", iid)))
        elif kind == "cli":
            try:
                cmd_parts = shlex.split(str(it.get("command", iid)))
                if not cmd_parts:
                    ok = False
                else:
                    ok = subprocess.run(cmd_parts, shell=False, capture_output=True, timeout=30).returncode == 0
            except Exception:
                ok = False
        results.append({"id": iid, "kind": kind, "present": ok, "required": bool(it.get("required", True)),
                        "fallback": it.get("fallback", "none")})
        if not ok and it.get("required", True):
            missing.append(it)

    out = os.path.join(os.path.dirname(os.path.abspath(req_path)), "requirements-status.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump({"items": results, "missing": [m.get("id") for m in missing], "live_keys": live}, fh, indent=2)

    for r in results:
        print(f"{'OK     ' if r['present'] else 'MISSING'} {r['id']} ({r['kind']}{', optional' if not r['required'] else ''})")
    if live:
        print("LIVE KEYS (replace with test keys): " + ", ".join(live))
    if missing:
        print("\nAsk the owner once for:")
        for m in missing:
            print(f"- {m.get('id')}: {m.get('why', '')} | get it: {m.get('how_to_get', '')} | if skipped: {m.get('fallback', 'none')}")
        return 10
    return 10 if live else 0


if __name__ == "__main__":
    sys.exit(main())
