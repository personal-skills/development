#!/usr/bin/env python3
"""Gate for the STACK stage: checks runs/<run>/stack.json is complete and consistent.

Exit 0 = pass, 1 = fail (reasons printed), 2 = bad input.
Usage: python3 -I gates/gate_stack.py runs/<run>/stack.json
"""
import json
import os
import sys

SHAPES = {"A", "B", "C", "D"}
KNOWN = {
    "mobile": {"flutter", "flutterflow", "react-native", "none"},
    "web": {"nextjs", "nextjs-static", "typescript-web", "none"},
    "db": {"postgres-prisma", "sqlite", "sqflite", "drift", "expo-sqlite", "watermelondb", "firebase", "firestore", "supabase", "none"},
}


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    path = sys.argv[1]
    try:
        with open(path, encoding="utf-8") as fh:
            st = json.load(fh)
    except Exception as exc:
        print(f"cannot read {path}: {exc}")
        return 2

    errors = []
    shape = str(st.get("shape", "")).upper().split("+")[0]
    if shape not in SHAPES:
        errors.append("shape must be A, B, C or D (see references/stack-selection.md section 3)")
    layers = st.get("layers") or {}
    if not st.get("platforms"):
        errors.append("platforms is empty")
    for layer, allowed in KNOWN.items():
        val = str(layers.get(layer, "none")).lower()
        if val not in allowed:
            print(f"note: {layer}={val} is outside the usual set {sorted(allowed)}; allowed only if stack.md explains why")
    if all(str(layers.get(k, "none")).lower() == "none" for k in ("mobile", "web")):
        errors.append("no client layer: set layers.mobile or layers.web")
    reasons = st.get("reasons") or {}
    for layer, val in layers.items():
        if str(val).lower() not in ("none", "") and layer not in reasons and not st.get("client_override"):
            errors.append(f"layers.{layer} has no reason in reasons.{layer}")
    test_cmds = st.get("test_cmds") or {}
    for client in ("mobile", "web"):
        if str(layers.get(client, "none")).lower() not in ("none", "") and not test_cmds.get(client):
            errors.append(f"test_cmds.{client} missing for the {client} layer")
    if not isinstance(st.get("services_needing_keys", []), list):
        errors.append("services_needing_keys must be a list (can be empty)")
    md = os.path.join(os.path.dirname(os.path.abspath(path)), "stack.md")
    if not os.path.exists(md):
        errors.append("stack.md missing next to stack.json")

    if errors:
        print("STACK GATE FAIL")
        for e in errors:
            print(f"- {e}")
        return 1
    print("STACK GATE PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
