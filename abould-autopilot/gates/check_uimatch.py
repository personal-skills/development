#!/usr/bin/env python3
"""Checks that the tester compared every built screen with the design.

Usage: python3 gates/check_uimatch.py --run runs/<run> [--min 3.5]
Reads design/screens.json and qa/uimatch.json
  {"screens":[{"name","score":1-5,"built":"qa/uimatch/<slug>-built.png","reference":"design/preview/<slug>.html","findings":["F-UI-001"],"notes":""}]}
Fails when a screen is missing, has no score or built shot, or scores below --min with no finding raised.
Exit 0 = pass, 1 = fail (feedback printed as JSON).
"""
import argparse, json, os, sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--min", type=float, default=3.5)
    a = ap.parse_args()
    errors = []
    try:
        screens = [s["name"] for s in json.load(open(os.path.join(a.run, "design", "screens.json"), encoding="utf-8"))["screens"]]
    except Exception as e:
        print(json.dumps({"pass": True, "feedback": f"no screens.json ({e}); nothing to compare"}))
        return 0
    p = os.path.join(a.run, "qa", "uimatch.json")
    if not os.path.isfile(p):
        errors.append("qa/uimatch.json missing: open every screen of the build, screenshot it and compare with design/preview (see Tester UI match)")
        doc = {}
    else:
        try:
            doc = json.load(open(p, encoding="utf-8"))
        except Exception as e:
            doc, _ = {}, errors.append(f"qa/uimatch.json invalid: {e}")
    got = {str(s.get("name")).lower(): s for s in (doc.get("screens") or [])}
    for n in screens:
        s = got.get(n.lower())
        if not s:
            errors.append(f"screen {n} was not compared with the design")
            continue
        try:
            score = float(s.get("score"))
        except Exception:
            errors.append(f"screen {n} has no numeric score (1-5)")
            continue
        built = s.get("built") or ""
        if not built or not (os.path.isfile(built) or os.path.isfile(os.path.join(a.run, built)) or os.path.isfile(os.path.join(a.run, "qa", built))):
            errors.append(f"screen {n} has no built screenshot")
        if score < a.min and not s.get("findings"):
            errors.append(f"screen {n} scored {score} (< {a.min}) but no UI mismatch finding was raised in qa/merged.json")
    print(json.dumps({"pass": not errors, "feedback": "\n".join(f"- {e}" for e in errors)}, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
