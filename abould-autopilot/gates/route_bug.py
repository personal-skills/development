#!/usr/bin/env python3
"""route_bug.py - Deterministic bug router from qa/merged.json to run/bugs/B*.json + qa/scope.txt.

Routing order (per Abould Autopilot build guide section 06):
  (a) suspect_files or where.file matched against tasks.json `owns` globs
  (b) failing network request / where.endpoint / where.url:
      - `/api/*` 5xx or wrong response data -> backend
      - UI wrong with valid API response -> frontend
  (c) DB constraint, migration, Prisma, or seed error -> data
  (d) unclear -> owner: "unclear" (orchestrator invokes small-model triage)
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from _common import glob_matches, load_json, normalize_rel

SEV_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}
DB_KEYWORDS_RE = re.compile(r"\b(prisma|postgres|postgresql|sqlite|migration|constraint|foreign key|unique constraint|seed|schema\.prisma)\b", re.IGNORECASE)
UI_KEYWORDS_RE = re.compile(r"\b(button|layout|figma|css|tailwind|overlap|alignment|render|blank screen|ui|modal|badge|filter ui|padding|margin)\b", re.IGNORECASE)
API_5XX_RE = re.compile(r"\b(500|502|503|504|internal server error|wrong payload|response missing|400|403|401|idor)\b", re.IGNORECASE)


def extract_where_strings(finding: dict) -> tuple[str, str, str]:
    where = finding.get("where")
    if isinstance(where, dict):
        url = str(where.get("url") or "")
        endpoint = str(where.get("endpoint") or "")
        file_p = str(where.get("file") or "")
        screen = str(where.get("screen") or "")
        return f"{url} {endpoint} {screen}".strip(), endpoint or url, file_p
    return str(where or ""), str(where or ""), ""


def extract_evidence_paths(finding: dict) -> list[str]:
    ev = finding.get("evidence") or []
    out: list[str] = []
    for item in ev:
        if isinstance(item, dict) and item.get("path"):
            out.append(str(item["path"]))
        elif isinstance(item, str):
            out.append(item)
    return out


def route_finding(finding: dict, tasks: list[dict]) -> tuple[str, str, list[str]]:
    where_text, endpoint_or_url, where_file = extract_where_strings(finding)
    suspect_files = [normalize_rel(str(p)) for p in (finding.get("suspect_files") or []) if str(p).strip()]
    if where_file and normalize_rel(where_file) not in suspect_files:
        suspect_files.append(normalize_rel(where_file))

    # (a) Suspect files matched against task owns globs
    for sfile in suspect_files:
        for t in tasks:
            owner = t.get("owner")
            for glob_pat in t.get("owns", []) or []:
                if glob_matches(sfile, str(glob_pat)):
                    return str(owner), f"suspect file `{sfile}` matched task {t.get('id')} owns `{glob_pat}`", suspect_files

    combined_text = " ".join([
        str(finding.get("title") or ""),
        str(finding.get("actual") or ""),
        str(finding.get("expected") or ""),
        where_text,
        str(finding.get("type") or ""),
    ])

    # (b) Network / endpoint signals
    is_api_path = "/api/" in endpoint_or_url or "/api/" in where_text
    if is_api_path and (API_5XX_RE.search(combined_text) or not UI_KEYWORDS_RE.search(combined_text)):
        return "backend", f"failing API endpoint `{endpoint_or_url or where_text}`", suspect_files

    if UI_KEYWORDS_RE.search(combined_text) and not is_api_path:
        return "frontend", "UI behaviour/rendering defect on page/screen", suspect_files

    # If response was correct (200) or explicitly says UI wrong despite valid response -> frontend
    if re.search(r"correct response|200 ok.*ui|api returned.*but ui", combined_text, re.IGNORECASE):
        return "frontend", "UI wrong despite valid API response", suspect_files

    # (c) DB constraint / seed error
    if DB_KEYWORDS_RE.search(combined_text):
        return "data", "database schema, migration, constraint, or seed issue", suspect_files

    # (d) Fallback: unclear -> Integrator small-model triage
    return "unclear", "no clear file, endpoint, or DB signal; needs Integrator triage", suspect_files


def main() -> int:
    parser = argparse.ArgumentParser(description="Route verified QA findings to owner dev agents")
    parser.add_argument("--merged", required=True, help="Path to qa/merged.json")
    parser.add_argument("--tasks", required=True, help="Path to run/tasks.json")
    parser.add_argument("--bugs-dir", required=True, help="Directory to write bugs/B*.json")
    parser.add_argument("--scope-out", default="", help="Optional path to write qa/scope.txt for retest")
    parser.add_argument("--loop", type=int, default=1, help="Current fix loop number")
    parser.add_argument("--regression-ext", default="", help="Override regression test suffix (e.g. .dart or .spec.ts)")
    parser.add_argument("--out", default="", help="Optional summary JSON output path")
    args = parser.parse_args()

    merged = load_json(args.merged)
    tasks_doc = load_json(args.tasks)
    tasks = tasks_doc.get("tasks", [])
    tasks_blob = json.dumps(tasks)
    is_dart_project = bool(re.search(r"\.dart\b|pubspec\.yaml|\blib/", tasks_blob))

    findings = merged.get("findings", []) if isinstance(merged, dict) else merged
    routed: list[dict] = []
    scope_cases: list[str] = []

    os.makedirs(args.bugs_dir, exist_ok=True)
    # Preserve existing bug IDs by finding ID if re-routing in later loops
    existing_by_finding: dict[str, dict] = {}
    max_num = 0
    for name in sorted(os.listdir(args.bugs_dir)):
        if name.startswith("B") and name.endswith(".json"):
            try:
                b = load_json(os.path.join(args.bugs_dir, name))
                existing_by_finding[str(b.get("finding", ""))] = b
                m = re.match(r"B(\d+)", b.get("id", ""))
                if m:
                    max_num = max(max_num, int(m.group(1)))
            except Exception:
                pass

    confirmed = [
        f for f in findings
        if isinstance(f, dict)
        and f.get("status") == "confirmed"
        and f.get("classification", "product_defect") == "product_defect"
        and f.get("retest_status") not in ("confirmed_fixed", "wontfix")
    ]
    confirmed.sort(key=lambda x: SEV_ORDER.get(str(x.get("severity", "low")).lower(), 99))

    for f in confirmed:
        fid = str(f.get("id", ""))
        existing = existing_by_finding.get(fid)
        if existing:
            bug_id = existing["id"]
            loop_num = max(args.loop, int(existing.get("loop", 0)) + 1)
        else:
            max_num += 1
            bug_id = f"B{max_num:02d}"
            loop_num = args.loop

        owner, reason, suspect_files = route_finding(f, tasks)
        where_text, _, _ = extract_where_strings(f)
        case_ids = [str(c) for c in (f.get("case_ids") or ([f["case"]] if f.get("case") else []))]
        for cid in case_ids:
            if cid and cid not in scope_cases:
                scope_cases.append(cid)

        reg_default = (
            f"qa/regression/{fid}{args.regression_ext}"
            if args.regression_ext
            else (f"qa/regression/{fid}_test.dart" if (is_dart_project or any(s.endswith(".dart") for s in suspect_files)) else f"qa/regression/{fid}.spec.ts")
        )
        bug_obj = {
            "id": bug_id,
            "finding": fid,
            "title": str(f.get("title") or fid),
            "severity": str(f.get("severity") or "medium").lower(),
            "case": case_ids[0] if case_ids else "",
            "case_ids": case_ids,
            "where": where_text,
            "steps": list(f.get("steps") or []),
            "expected": str(f.get("expected") or ""),
            "actual": str(f.get("actual") or ""),
            "evidence": extract_evidence_paths(f),
            "suspect_files": suspect_files,
            "owner": owner,
            "routing_reason": reason,
            "regression_test": str((f.get("regression") or {}).get("test_path") or reg_default),
            "loop": loop_num,
            "status": "sent",
        }
        with open(os.path.join(args.bugs_dir, f"{bug_id}.json"), "w", encoding="utf-8") as fh:
            json.dump(bug_obj, fh, indent=2)
        routed.append(bug_obj)

    if args.scope_out:
        os.makedirs(os.path.dirname(os.path.abspath(args.scope_out)), exist_ok=True)
        # Include P0 cases from merged results if present
        for res in (merged.get("results", []) if isinstance(merged, dict) else []):
            if str(res.get("priority", "")).upper() == "P0":
                cid = str(res.get("case_id", ""))
                if cid and cid not in scope_cases:
                    scope_cases.append(cid)
        with open(args.scope_out, "w", encoding="utf-8") as fh:
            fh.write("\n".join(scope_cases) + ("\n" if scope_cases else ""))

    summary = {
        "routed_count": len(routed),
        "by_owner": {
            o: sum(1 for b in routed if b["owner"] == o)
            for o in ("frontend", "backend", "data", "unclear")
        },
        "bugs": routed,
        "scope_cases": scope_cases,
    }
    if args.out:
        os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as fh:
            json.dump(summary, fh, indent=2)
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
