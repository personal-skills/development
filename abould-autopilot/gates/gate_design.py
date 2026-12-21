#!/usr/bin/env python3
"""Gate for the DESIGN stage. Exit 0 = pass, 1 = fail (feedback printed as JSON), 2 = bad input.

Usage: python3 gates/gate_design.py --run runs/<run> [--brand '{"primary":"#1C8A6A",...}'] [--single-palette]
Checks tokens.json / screens.json / handoff.md against references/design-style.md.
"""
import argparse
import colorsys
import json
import os
import re
import sys

DEFAULT = {"primary": "#1C8A6A", "secondary": "#DEA200", "background": "#FEFEFE", "card": "#FFFFFF",
           "text": "#121212", "text_secondary": "#737373"}
THEME_KEYS = ["bg", "surface", "text", "muted", "primary", "border"]
STATES = ["loading", "empty", "error", "success"]


def rgb(h):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lum(h):
    def f(c):
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (f(c) for c in rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def hue_sat(h):
    r, g, b = rgb(h)
    hh, ll, ss = colorsys.rgb_to_hls(r, g, b)
    return hh * 360, ss, ll


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--brand", default="")
    ap.add_argument("--single-palette", action="store_true")
    a = ap.parse_args()
    d = os.path.join(a.run, "design")
    errors = []
    try:
        brand = {**DEFAULT, **(json.loads(a.brand) if a.brand else {})}
    except Exception:
        brand = dict(DEFAULT)

    def load(name):
        p = os.path.join(d, name)
        if not os.path.isfile(p):
            errors.append(f"design/{name} missing")
            return None
        try:
            return json.load(open(p, encoding="utf-8"))
        except Exception as e:
            errors.append(f"design/{name} is not valid JSON: {e}")
            return None

    tokens = load("tokens.json")
    screens = load("screens.json")
    handoff_path = os.path.join(d, "handoff.md")
    handoff = open(handoff_path, encoding="utf-8").read() if os.path.isfile(handoff_path) else ""
    if not handoff.strip():
        errors.append("design/handoff.md missing or empty")

    ss = os.path.join(d, "style-spec.md")
    if not (os.path.isfile(ss) and open(ss, encoding="utf-8").read().strip()):
        errors.append("design/style-spec.md missing or empty (the chosen style's recipe: developers build from it)")
    figma_done = False
    sp = os.path.join(d, "state.json")
    if os.path.isfile(sp):
        try:
            figma_done = bool(json.load(open(sp, encoding="utf-8")).get("prototypeUrl"))
        except Exception:
            pass
    if not os.path.isfile(os.path.join(d, "preview", "index.html")) and not figma_done:
        errors.append("design/preview/index.html missing: without Figma, draw the screens locally (preview/<slug>.html + index.html board)")

    if tokens:
        for theme in ("light", "dark"):
            t = tokens.get(theme)
            if not isinstance(t, dict):
                errors.append(f"tokens.{theme} missing")
                continue
            for k in THEME_KEYS:
                if not re.match(r"^#[0-9a-fA-F]{3,8}$", str(t.get(k, ""))):
                    errors.append(f"tokens.{theme}.{k} missing or not a hex colour")
        for k in ("spacing", "radius"):
            if not isinstance(tokens.get(k), dict) or not tokens[k]:
                errors.append(f"tokens.{k} missing")
        light = tokens.get("light") or {}
        if light.get("primary") and light["primary"].lower() != brand["primary"].lower():
            errors.append(f"tokens.light.primary {light['primary']} does not match the brand primary {brand['primary']}")
        if all(re.match(r"^#[0-9a-fA-F]{6}$", str(light.get(k, ""))) for k in ("bg", "surface", "text", "primary")):
            for bg in ("bg", "surface"):
                c = contrast(light["text"], light[bg])
                if c < 4.5:
                    errors.append(f"light text on {bg} contrast {c:.1f}:1 is below 4.5:1")
            c = contrast("#FFFFFF", light["primary"])
            if c < 3.0:
                errors.append(f"white on primary contrast {c:.1f}:1 is below 3:1 (button labels must be bold 16px+ and the fill darker)")
            if contrast(light["primary"], light["bg"]) < 4.5:
                strong = str(light.get("primary_strong", ""))
                if not re.match(r"^#[0-9a-fA-F]{6}$", strong) or contrast(strong, light["bg"]) < 4.5:
                    errors.append("primary text on bg is below 4.5:1: add tokens.light.primary_strong (a darker shade of the primary, 4.5:1 on bg) for links and small text")
        dark = tokens.get("dark") or {}
        if all(re.match(r"^#[0-9a-fA-F]{6}$", str(dark.get(k, ""))) for k in ("bg", "text")):
            c = contrast(dark["text"], dark["bg"])
            if c < 4.5:
                errors.append(f"dark text on bg contrast {c:.1f}:1 is below 4.5:1")
        if a.single_palette and re.match(r"^#[0-9a-fA-F]{6}$", brand["primary"]):
            ph, _, _ = hue_sat(brand["primary"])
            for theme in ("light", "dark"):
                for k, v in (tokens.get(theme) or {}).items():
                    if re.match(r"^#[0-9a-fA-F]{6}$", str(v)):
                        h, s, _ = hue_sat(v)
                        if s > 0.25 and min(abs(h - ph), 360 - abs(h - ph)) > 25:
                            errors.append(f"tokens.{theme}.{k} {v} is outside the single palette (hue {h:.0f} vs {ph:.0f})")

    prd = ""
    pp = os.path.join(a.run, "prd.md")
    if os.path.isfile(pp):
        prd = open(pp, encoding="utf-8").read()
    if screens:
        lst = screens.get("screens") if isinstance(screens, dict) else None
        if not lst:
            errors.append("screens.json has no screens")
        else:
            for s in lst:
                if not s.get("name") or not s.get("route"):
                    errors.append(f"screen {s} needs name and route")
                elif not figma_done and not os.path.isfile(os.path.join(d, str(s.get("preview") or "preview/_none_"))):
                    errors.append(f"screen {s.get('name')} has no preview file (set \"preview\": \"preview/<slug>.html\" and draw it)")
            text = json.dumps(lst)
            req_ids = sorted(set(re.findall(r"\bR\d+\b", prd)))
            missing = [r for r in req_ids if r not in text and r not in handoff]
            if req_ids and len(missing) > max(0, len(req_ids) // 4):
                errors.append("requirements not covered by any screen: " + ", ".join(missing))
    low = handoff.lower()
    if handoff and not all(s in low for s in STATES):
        errors.append("handoff.md must describe loading, empty, error and success states")
    stackp = os.path.join(a.run, "stack.json")
    if os.path.isfile(stackp):
        try:
            st = json.load(open(stackp, encoding="utf-8"))
            if str((st.get("layers") or {}).get("mobile", "none")).lower() != "none":
                names = json.dumps(screens or {}).lower() + low
                for need in ("splash", "onboarding"):
                    if need not in names:
                        errors.append(f"mobile product needs a {need} screen (see references/design-style.md)")
        except Exception:
            pass

    result = {"pass": not errors, "feedback": "\n".join(f"- {e}" for e in errors)}
    print(json.dumps(result, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
