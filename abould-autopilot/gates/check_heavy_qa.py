#!/usr/bin/env python3
"""check_heavy_qa.py - Production / heavy-app QA gate (load, device, DAST, DB readiness).

Runs real checks with zero mandatory extra installs, and automatically upgrades to
k6 / nuclei / adb when installed on the host:
1. Load & concurrency smoke test (k6 if installed, else built-in ThreadPoolExecutor probe)
2. Runtime DAST / resilience probes against --base-url (malformed JSON, bad %encoding, security headers, plus nuclei if installed)
3. Connected mobile device / emulator check (adb / xcrun)
4. DB migration & CI/CD readiness check

Usage:
  python3 -I gates/check_heavy_qa.py --repo <repo> [--base-url http://127.0.0.1:3000] [--health-path /api/health] [--concurrency 10] [--requests 20] [--max-p95-ms 500] [--strict]
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import shutil
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from _common import run_cmd


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    idx = min(len(s) - 1, max(0, int(round((pct / 100.0) * (len(s) - 1)))))
    return s[idx]


def run_builtin_load_probe(url: str, total_requests: int, concurrency: int, max_p95_ms: float) -> dict:
    latencies_ms: list[float] = []
    errors: list[str] = []

    def _one(_: int) -> tuple[float, str | None]:
        t0 = time.perf_counter()
        try:
            req = urllib.request.Request(url, method="GET")
            with urllib.request.urlopen(req, timeout=8) as resp:
                elapsed = (time.perf_counter() - t0) * 1000.0
                if resp.status >= 400:
                    return elapsed, f"HTTP {resp.status}"
                return elapsed, None
        except Exception as exc:
            elapsed = (time.perf_counter() - t0) * 1000.0
            return elapsed, str(exc)

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, concurrency)) as pool:
        for elapsed, err in pool.map(_one, range(max(1, total_requests))):
            latencies_ms.append(elapsed)
            if err:
                errors.append(err)

    p95 = round(percentile(latencies_ms, 95), 2)
    ok = (not errors) and (p95 <= max_p95_ms)
    return {
        "name": "load_smoke",
        "engine": "builtin_concurrent",
        "ok": ok,
        "requests": total_requests,
        "concurrency": concurrency,
        "errors": len(errors),
        "p95_ms": p95,
        "max_p95_ms": max_p95_ms,
        "detail": f"p95={p95}ms, errors={len(errors)}/{total_requests}" if ok else f"p95={p95}ms (max {max_p95_ms}ms), errors={errors[:2]}",
    }


def run_dast_probes(base_url: str) -> list[dict]:
    base = base_url.rstrip("/")
    checks: list[dict] = []

    # 1. Security headers check (advisory warn unless missing on strict)
    try:
        with urllib.request.urlopen(urllib.request.Request(base + "/", method="GET"), timeout=8) as resp:
            headers = {k.lower(): v for k, v in resp.headers.items()}
    except urllib.error.HTTPError as err:
        headers = {k.lower(): v for k, v in err.headers.items()}
    except Exception as exc:
        checks.append({"name": "dast_security_headers", "ok": False, "detail": f"unreachable: {exc}"})
        return checks

    has_nosniff = "x-content-type-options" in headers
    has_frame = ("x-frame-options" in headers) or ("content-security-policy" in headers)
    checks.append({
        "name": "dast_security_headers",
        "ok": has_nosniff and has_frame,
        "detail": f"nosniff={has_nosniff}, frame_or_csp={has_frame}",
    })

    # 2. Malformed percent-encoding must NOT trigger HTTP 500
    bad_enc_status = 0
    try:
        with urllib.request.urlopen(urllib.request.Request(base + "/api/runs/%E0%A4%A/stop", method="POST"), timeout=8) as resp:
            bad_enc_status = resp.status
    except urllib.error.HTTPError as err:
        bad_enc_status = err.code
    except Exception:
        bad_enc_status = 0
    checks.append({
        "name": "dast_bad_encoding",
        "ok": bad_enc_status < 500 and bad_enc_status != 0,
        "detail": f"HTTP {bad_enc_status}" if bad_enc_status else "connection error",
    })

    # 3. Malformed JSON POST must NOT trigger HTTP 500
    bad_json_status = 0
    try:
        req = urllib.request.Request(
            base + "/api/runs/start",
            data=b"{bad json",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            bad_json_status = resp.status
    except urllib.error.HTTPError as err:
        bad_json_status = err.code
    except Exception:
        bad_json_status = 0
    checks.append({
        "name": "dast_bad_json",
        "ok": bad_json_status < 500 and bad_json_status != 0,
        "detail": f"HTTP {bad_json_status}" if bad_json_status else "connection error",
    })

    # 4. External nuclei scanner if installed
    if shutil.which("nuclei"):
        rc, out = run_cmd(["nuclei", "-u", base, "-severity", "critical,high", "-silent"], REPO_ROOT, timeout=180)
        findings = [l for l in out.splitlines() if l.strip()]
        checks.append({
            "name": "dast_nuclei",
            "ok": rc == 0 and not findings,
            "detail": f"{len(findings)} high/critical finding(s)" if findings else "clean",
        })
    else:
        checks.append({"name": "dast_nuclei", "ok": True, "detail": "nuclei not installed (skipped)"})

    return checks


def check_devices() -> dict:
    android_devices: list[str] = []
    if shutil.which("adb"):
        rc, out = run_cmd(["adb", "devices"], REPO_ROOT, timeout=15)
        if rc == 0:
            for line in out.splitlines()[1:]:
                parts = line.split()
                if len(parts) >= 2 and parts[1] == "device":
                    android_devices.append(parts[0])
    return {
        "name": "device_matrix",
        "ok": True,
        "adb_installed": bool(shutil.which("adb")),
        "android_devices": android_devices,
        "detail": f"{len(android_devices)} Android device(s) connected" if android_devices else "no connected emulator/device (optional)",
    }


def check_db_and_ci_readiness(repo: str) -> dict:
    migration_markers = (
        os.path.join(repo, "prisma", "migrations"),
        os.path.join(repo, "alembic"),
        os.path.join(repo, "migrations"),
        os.path.join(repo, "contracts", "schema.sql"),
        os.path.join(repo, "firestore.rules"),
    )
    ci_markers = (
        os.path.join(repo, ".github", "workflows"),
        os.path.join(repo, "docker-compose.yml"),
        os.path.join(repo, "docker-compose.yaml"),
    )
    has_db = any(os.path.exists(p) for p in migration_markers)
    has_ci = any(os.path.exists(p) for p in ci_markers)
    return {
        "name": "prod_db_ci_readiness",
        "ok": has_db and has_ci,
        "has_db_migrations_or_schema": has_db,
        "has_ci_or_compose": has_ci,
        "detail": f"db_schema={has_db}, ci_or_compose={has_ci}",
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Heavy-app QA gate (load, DAST, device, DB/CI readiness)")
    ap.add_argument("--repo", required=True, help="Target repo path")
    ap.add_argument("--base-url", default="", help="Running local/staging base URL for load & DAST probes")
    ap.add_argument("--health-path", default="/api/health", help="Health path for load probe")
    ap.add_argument("--concurrency", type=int, default=10, help="Concurrent workers for built-in load probe")
    ap.add_argument("--requests", type=int, default=20, help="Total requests for built-in load probe")
    ap.add_argument("--max-p95-ms", type=float, default=500.0, help="Max allowed p95 latency in ms")
    ap.add_argument("--strict", action="store_true", help="Exit 1 if any check fails")
    args = ap.parse_args()

    checks: list[dict] = []
    repo = os.path.abspath(args.repo)

    if args.base_url:
        health_url = args.base_url.rstrip("/") + "/" + args.health_path.lstrip("/")
        k6_script = os.path.join(REPO_ROOT, "templates", "qa", "k6-smoke.js")
        if shutil.which("k6") and os.path.isfile(k6_script):
            rc, out = run_cmd(
                ["k6", "run", "-e", f"BASE_URL={args.base_url}", "-e", f"VUS={args.concurrency}", "-e", "DURATION=15s", k6_script],
                REPO_ROOT,
                timeout=120,
            )
            checks.append({"name": "load_smoke", "engine": "k6", "ok": rc == 0, "detail": "k6 passed" if rc == 0 else out.strip()[-240:]})
        else:
            checks.append(run_builtin_load_probe(health_url, args.requests, args.concurrency, args.max_p95_ms))
        checks.extend(run_dast_probes(args.base_url))

    checks.append(check_devices())
    checks.append(check_db_and_ci_readiness(repo))

    failed = [c for c in checks if not c["ok"]]
    payload = {
        "repo": repo,
        "base_url": args.base_url or None,
        "pass": not failed,
        "checks": checks,
    }
    print(json.dumps(payload, indent=2))
    return 1 if (args.strict and failed) else 0


if __name__ == "__main__":
    sys.exit(main())
