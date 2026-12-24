#!/usr/bin/env python3
"""check_native_tools.py - Run available native static/security analyzers for a repo.

Runs only tools installed on the host and emits a structured JSON report:
- Flutter/Dart: flutter analyze (when pubspec.yaml exists)
- TypeScript: npx --no-install tsc --noEmit (when tsconfig.json exists)
- Security: gitleaks (with custom gates/gitleaks.toml), semgrep, osv-scanner (when installed)
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from _common import run_cmd


def main() -> int:
    ap = argparse.ArgumentParser(description="Run available native static & security tools")
    ap.add_argument("--repo", required=True, help="Repository path to scan")
    ap.add_argument("--strict", action="store_true", help="Exit 1 if any executed tool fails")
    args = ap.parse_args()

    repo = os.path.abspath(args.repo)
    checks: list[dict] = []
    gitleaks_cfg = os.path.join(HERE, "gitleaks.toml")

    def maybe_run(name: str, binary: str, cmd: list[str], condition: bool = True) -> None:
        if not condition:
            checks.append({"name": name, "status": "skipped", "ok": True, "detail": "not applicable"})
            return
        if not shutil.which(binary):
            checks.append({"name": name, "status": "missing", "ok": True, "detail": f"{binary} not installed"})
            return
        rc, out = run_cmd(cmd, repo, timeout=180)
        checks.append({
            "name": name,
            "status": "ran",
            "ok": rc == 0,
            "detail": out.strip()[-300:] if rc != 0 else "clean",
        })

    has_flutter = os.path.isfile(os.path.join(repo, "pubspec.yaml"))
    has_ts = os.path.isfile(os.path.join(repo, "tsconfig.json"))

    maybe_run("flutter_analyze", "flutter", ["flutter", "analyze"], has_flutter)
    maybe_run("tsc_no_emit", "npx", ["npx", "--no-install", "tsc", "--noEmit"], has_ts)
    maybe_run("gitleaks", "gitleaks", ["gitleaks", "detect", "--source", repo, "--config", gitleaks_cfg, "--no-banner"])
    maybe_run("semgrep", "semgrep", ["semgrep", "--config", "auto", "--quiet", repo])
    maybe_run("osv_scanner", "osv-scanner", ["osv-scanner", "--recursive", repo])

    failed = [c for c in checks if not c["ok"]]
    payload = {
        "repo": repo,
        "pass": not failed,
        "ran_count": sum(1 for c in checks if c["status"] == "ran"),
        "checks": checks,
    }
    print(json.dumps(payload, indent=2))
    return 1 if (args.strict and failed) else 0


if __name__ == "__main__":
    sys.exit(main())
