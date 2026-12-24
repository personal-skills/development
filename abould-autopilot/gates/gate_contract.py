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
    parser.add_argument("--openapi", default="", help="Path to contracts/openapi.yaml (required unless --local-only, --graphql, --proto, or --trpc)")
    parser.add_argument("--graphql", default="", help="Path to contracts/schema.graphql (non-REST GraphQL contract)")
    parser.add_argument("--proto", default="", help="Path to contracts/service.proto (non-REST gRPC contract)")
    parser.add_argument("--trpc", default="", help="Path to contracts/router.ts (non-REST tRPC contract)")
    parser.add_argument("--tasks", required=True, help="Path to run/tasks.json")
    parser.add_argument("--schema", default="", help="Path to contracts/schema.prisma or schema.sql")
    parser.add_argument("--local-only", action="store_true", help="Offline/local DB mode (no REST OpenAPI required; validates --schema)")
    parser.add_argument("--mock-url", default="", help="Optional Prism mock URL to probe")
    parser.add_argument("--use-redocly", action="store_true", help="Run npx @redocly/cli lint if available")
    parser.add_argument("--out", default="", help="Optional path to write gate.json")
    args = parser.parse_args()

    checks: list[dict] = []
    feedback: list[str] = []

    if args.local_only:
        if not args.schema:
            checks.append({"name": "local_schema_required", "ok": False, "detail": "--local-only requires --schema"})
            payload = write_gate_json(args.out or None, "contract", "contract", False, checks, "--local-only requires --schema")
            print(json.dumps(payload, indent=2))
            return 1
        checks.append({"name": "openapi_lint", "ok": True, "detail": "skipped (--local-only mode)"})
        checks.append({"name": "operation_ids_mapped", "ok": True, "detail": "skipped (--local-only mode)"})
    elif args.graphql:
        if not os.path.isfile(args.graphql):
            checks.append({"name": "graphql_exists", "ok": False, "detail": f"missing {args.graphql}"})
            payload = write_gate_json(args.out or None, "contract", "contract", False, checks, f"Missing {args.graphql}")
            print(json.dumps(payload, indent=2))
            return 1
        with open(args.graphql, encoding="utf-8") as fh:
            gql_text = fh.read()
        has_root = bool(re.search(r"\btype\s+(?:Query|Mutation|Subscription)\b", gql_text))
        checks.append({
            "name": "graphql_lint",
            "ok": has_root,
            "detail": "valid GraphQL root type(s) found" if has_root else "schema.graphql missing Query/Mutation/Subscription type",
        })
        if not has_root:
            feedback.append("schema.graphql must define at least one Query, Mutation, or Subscription type")
        gql_ops: set[str] = set()
        for blk in re.findall(r"\btype\s+(?:Query|Mutation|Subscription)\s*\{([^}]*)\}", gql_text, re.DOTALL):
            for field in re.findall(r"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(|:)", blk, re.MULTILINE):
                gql_ops.add(field)
        missing_gql: list[str] = []
        try:
            for t in load_json(args.tasks).get("tasks", []):
                for op in t.get("api", []) or []:
                    if op not in gql_ops:
                        missing_gql.append(f"{t.get('id')}:{op}")
        except Exception as exc:
            missing_gql.append(f"tasks.json error: {exc}")
        checks.append({
            "name": "operation_ids_mapped",
            "ok": not missing_gql,
            "detail": f"missing GraphQL operations: {missing_gql}" if missing_gql else f"all task api refs mapped ({len(gql_ops)} ops)",
        })
        if missing_gql:
            feedback.append(f"Add missing GraphQL operations: {', '.join(missing_gql)}")
    elif args.proto:
        if not os.path.isfile(args.proto):
            checks.append({"name": "proto_exists", "ok": False, "detail": f"missing {args.proto}"})
            payload = write_gate_json(args.out or None, "contract", "contract", False, checks, f"Missing {args.proto}")
            print(json.dumps(payload, indent=2))
            return 1
        with open(args.proto, encoding="utf-8") as fh:
            proto_text = fh.read()
        has_svc = bool(re.search(r"\bservice\s+\w+\s*\{", proto_text))
        rpc_ops = set(re.findall(r"\brpc\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(", proto_text))
        proto_ok = has_svc and bool(rpc_ops)
        checks.append({
            "name": "proto_lint",
            "ok": proto_ok,
            "detail": f"valid gRPC service with {len(rpc_ops)} rpc(s)" if proto_ok else "service.proto must define a service and at least one rpc",
        })
        if not proto_ok:
            feedback.append("service.proto must define a service and at least one rpc")
        missing_rpc: list[str] = []
        try:
            for t in load_json(args.tasks).get("tasks", []):
                for op in t.get("api", []) or []:
                    if op not in rpc_ops:
                        missing_rpc.append(f"{t.get('id')}:{op}")
        except Exception as exc:
            missing_rpc.append(f"tasks.json error: {exc}")
        checks.append({
            "name": "operation_ids_mapped",
            "ok": not missing_rpc,
            "detail": f"missing gRPC rpcs: {missing_rpc}" if missing_rpc else f"all task api refs mapped ({len(rpc_ops)} rpcs)",
        })
        if missing_rpc:
            feedback.append(f"Add missing gRPC rpc(s): {', '.join(missing_rpc)}")
    elif args.trpc:
        if not os.path.isfile(args.trpc):
            checks.append({"name": "trpc_exists", "ok": False, "detail": f"missing {args.trpc}"})
            payload = write_gate_json(args.out or None, "contract", "contract", False, checks, f"Missing {args.trpc}")
            print(json.dumps(payload, indent=2))
            return 1
        with open(args.trpc, encoding="utf-8") as fh:
            trpc_text = fh.read()
        has_router = bool(re.search(r"\b(?:router|initTRPC|createTRPCRouter)\b", trpc_text))
        has_proc = bool(re.search(r"\b(?:publicProcedure|protectedProcedure|procedure)\b|\.(?:query|mutation)\s*\(", trpc_text))
        trpc_ok = has_router and has_proc
        checks.append({
            "name": "trpc_lint",
            "ok": trpc_ok,
            "detail": "valid tRPC router & procedure definitions found" if trpc_ok else "tRPC router missing router() or procedure/query/mutation definitions",
        })
        if not trpc_ok:
            feedback.append("tRPC contract must define a router and at least one procedure (query/mutation)")
        trpc_ops = set(re.findall(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(?:publicProcedure|protectedProcedure|procedure)\b", trpc_text))
        missing_trpc: list[str] = []
        try:
            for t in load_json(args.tasks).get("tasks", []):
                for op in t.get("api", []) or []:
                    if op not in trpc_ops:
                        missing_trpc.append(f"{t.get('id')}:{op}")
        except Exception as exc:
            missing_trpc.append(f"tasks.json error: {exc}")
        checks.append({
            "name": "operation_ids_mapped",
            "ok": not missing_trpc,
            "detail": f"missing tRPC procedures: {missing_trpc}" if missing_trpc else f"all task api refs mapped ({len(trpc_ops)} procedures)",
        })
        if missing_trpc:
            feedback.append(f"Add missing tRPC procedure(s): {', '.join(missing_trpc)}")
    else:
        if not args.openapi or not os.path.isfile(args.openapi):
            checks.append({"name": "openapi_exists", "ok": False, "detail": f"missing {args.openapi or '--openapi'}"})
            payload = write_gate_json(args.out or None, "contract", "contract", False, checks, "Missing contracts/openapi.yaml (pass --local-only for offline DB apps)")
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

    # Schema check (Prisma, SQL, Firestore rules, or JSON/YAML document schema)
    if args.schema:
        schema_ok = False
        schema_detail = f"missing {args.schema}"
        if os.path.isfile(args.schema):
            with open(args.schema, encoding="utf-8") as fh:
                schema_text = fh.read()
            has_relational = bool(re.search(r"^\s*(?:model\s+\w+|CREATE\s+TABLE\s+)", schema_text, re.MULTILINE | re.IGNORECASE))
            has_firestore = bool(re.search(r"\bmatch\s+/[^\s{]+", schema_text)) and (
                "cloud.firestore" in schema_text or "rules_version" in schema_text
            )
            has_doc_schema = False
            if args.schema.endswith(".json"):
                try:
                    parsed_schema = json.loads(schema_text)
                    has_doc_schema = isinstance(parsed_schema, dict) and bool(
                        parsed_schema.get("collections") or parsed_schema.get("entities") or parsed_schema.get("properties")
                    )
                except Exception:
                    has_doc_schema = False
            schema_ok = has_relational or has_firestore or has_doc_schema
            if has_relational:
                schema_detail = "schema defines relational models/tables"
            elif has_firestore:
                schema_detail = "firestore.rules defines collection match rules"
            elif has_doc_schema:
                schema_detail = "schema.json defines collections/entities"
            else:
                schema_detail = "schema has no model, CREATE TABLE, Firestore match rule, or collections"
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
