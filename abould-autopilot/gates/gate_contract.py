#!/usr/bin/env python3
"""gate_contract.py - Validate Architect contract outputs before parallel dev starts.

Checks:
1. contracts/openapi.yaml exists, is valid OpenAPI 3.x (via @redocly/cli when installed,
   plus built-in structural parser so it works offline/stdlib-only too)
2. Every API operation in tasks.json (`api: [...]`) exists as an `operationId` in openapi.yaml
3. contracts/schema.prisma (or schema.sql) exists and defines >= 1 entity
4. Optional mock server check (`--mock-url`) returns HTTP response
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from _common import load_json, run_cmd, write_gate_json


def extract_operation_ids_and_validate(openapi_text: str) -> tuple[bool, set[str], str]:
    """Lightweight OpenAPI 3.x structural check + operationId extractor (no external YAML dep)."""
    has_openapi = bool(re.search(r"^\s*openapi\s*:\s*['\"]?3\.\d", openapi_text, re.MULTILINE))
    has_info = bool(re.search(r"^\s*info\s*:", openapi_text, re.MULTILINE))
    has_paths = bool(re.search(r"^\s*paths\s*:", openapi_text, re.MULTILINE))
    op_ids = set(re.findall(r"operationId\s*:\s*['\"]?([A-Za-z0-9_.\-]+)['\"]?", openapi_text))

    if not (has_openapi and has_info and has_paths):
        return False, op_ids, "openapi.yaml missing required top-level openapi: 3.x, info:, or paths:"
    if not op_ids:
        return False, op_ids, "openapi.yaml defines no operationId entries"
    return True, op_ids, f"found {len(op_ids)} operationIds"


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate OpenAPI contract, operationIds, schema, and mock server")
    parser.add_argument("--openapi", required=True, help="Path to contracts/openapi.yaml")
    parser.add_argument("--tasks", required=True, help="Path to run/tasks.json")
    parser.add_argument("--schema", default="", help="Path to contracts/schema.prisma or schema.sql")
    parser.add_argument("--mock-url", default="", help="Optional Prism mock URL to probe")
    parser.add_argument("--use-redocly", action="store_true", help="Run npx @redocly/cli lint if available")
    parser.add_argument("--out", default="", help="Optional path to write gate.json")
    args = parser.parse_args()

    checks: list[dict] = []
    feedback: list[str] = []

    if not os.path.isfile(args.openapi):
        checks.append({"name": "openapi_exists", "ok": False, "detail": f"missing {args.openapi}"})
        payload = write_gate_json(args.out or None, "contract", "contract", False, checks, "Missing contracts/openapi.yaml")
        print(json.dumps(payload, indent=2))
        return 1

    with open(args.openapi, encoding="utf-8") as fh:
        openapi_text = fh.read()

    struct_ok, op_ids, struct_detail = extract_operation_ids_and_validate(openapi_text)
    if args.use_redocly and shutil.which("npx"):
        rc, out = run_cmd(["npx", "--no-install", "@redocly/cli", "lint", args.openapi], os.path.dirname(args.openapi) or ".")
        if rc == 0:
            struct_detail = f"redocly lint passed ({len(op_ids)} operationIds)"
        elif "not found" not in out.lower() and "could not determine executable" not in out.lower():
            struct_ok = False
            struct_detail = out.strip()[:300]

    checks.append({"name": "openapi_lint", "ok": struct_ok, "detail": struct_detail})
    if not struct_ok:
        feedback.append(struct_detail)

    # Check every task.api operationId exists in openapi.yaml
    missing_ops: list[str] = []
    try:
        tasks_doc = load_json(args.tasks)
        for t in tasks_doc.get("tasks", []):
            for op in t.get("api", []) or []:
                if op not in op_ids:
                    missing_ops.append(f"{t.get('id')}:{op}")
    except Exception as exc:
        missing_ops.append(f"tasks.json error: {exc}")

    checks.append({
        "name": "operation_ids_mapped",
        "ok": not missing_ops,
        "detail": f"missing operationIds: {missing_ops}" if missing_ops else "all task api refs exist in openapi.yaml",
    })
    if missing_ops:
        feedback.append(f"Add missing operationIds to openapi.yaml: {', '.join(missing_ops)}")

    # Schema check
    if args.schema:
        schema_ok = False
        schema_detail = f"missing {args.schema}"
        if os.path.isfile(args.schema):
            with open(args.schema, encoding="utf-8") as fh:
                schema_text = fh.read()
            has_entities = bool(re.search(r"^\s*(?:model\s+\w+|CREATE\s+TABLE\s+)", schema_text, re.MULTILINE | re.IGNORECASE))
            schema_ok = has_entities
            schema_detail = "schema defines entities" if has_entities else "schema has no model or CREATE TABLE"
        checks.append({"name": "schema_valid", "ok": schema_ok, "detail": schema_detail})
        if not schema_ok:
            feedback.append(schema_detail)

    # Mock server probe if requested
    if args.mock_url:
        mock_ok = False
        mock_detail = ""
        try:
            req = urllib.request.Request(args.mock_url, method="GET")
            with urllib.request.urlopen(req, timeout=5) as resp:
                mock_ok = resp.status < 500
                mock_detail = f"HTTP {resp.status}"
        except urllib.error.HTTPError as err:
            # Prism returns 401/404/422 for valid OpenAPI routes without auth/params, which still proves it's up
            mock_ok = err.code < 500
            mock_detail = f"HTTP {err.code}"
        except Exception as exc:
            mock_detail = str(exc)
        checks.append({"name": "mock_server_up", "ok": mock_ok, "detail": mock_detail})
        if not mock_ok:
            feedback.append(f"Mock server unreachable at {args.mock_url}: {mock_detail}")

    passed = all(c["ok"] for c in checks)
    payload = write_gate_json(
        args.out or None,
        "contract",
        "contract",
        passed,
        checks,
        "Contract gate passed." if passed else " | ".join(feedback),
    )
    print(json.dumps(payload, indent=2))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
