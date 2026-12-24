#!/usr/bin/env python3
"""Checks that the tester compared every built screen with the design.

Usage: python3 gates/check_uimatch.py --run runs/<run> [--min 3.7]
Reads design/screens.json and qa/uimatch.json
  {"screens":[{"name","score":1-5,"built":"qa/uimatch/<slug>-built.png","reference":"design/preview/<slug>.html","findings":["F-UI-001"],"notes":""}]}
Fails when a screen is missing, has no score or built shot, or scores below --min with no finding raised.
Exit 0 = pass, 1 = fail (feedback printed as JSON).
"""
import argparse, json, os, sys


def _is_real_image(path: str) -> bool:
    try:
        with open(path, "rb") as fh:
            head = fh.read(16)
        if len(head) < 12:
            return False
        if head.startswith(b"\x89PNG\r\n\x1a\n") or head.startswith(b"\xff\xd8\xff"):
            return True
        if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
            return True
        return False
    except Exception:
        return False


def _pixel_similarity(built_path: str, ref_path: str) -> float | None:
    """Return 0.0..1.0 normalized pixel similarity using Pillow (None if Pillow unavailable)."""
    try:
        from PIL import Image, ImageChops, ImageStat  # type: ignore

        with Image.open(built_path) as im_b, Image.open(ref_path) as im_r:
            a = im_b.convert("RGB").resize((128, 128))
            b = im_r.convert("RGB").resize((128, 128))
            diff = ImageChops.difference(a, b)
            mean_diff = sum(ImageStat.Stat(diff).mean) / 3.0
            return round(max(0.0, 1.0 - (mean_diff / 255.0)), 3)
    except Exception:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True)
    ap.add_argument("--min", type=float, default=3.7)
    ap.add_argument("--strict-images", action="store_true", help="Require real PNG/JPEG/WebP screenshot files (reject placeholders)")
    ap.add_argument("--min-similarity", type=float, default=0.0, help="Optional minimum pixel similarity (0..1) when reference is an image")
    a = ap.parse_args()
    errors = []
    screens_path = os.path.join(a.run, "design", "screens.json")
    try:
        raw_screens = json.load(open(screens_path, encoding="utf-8"))
        screens = [s["name"] for s in (raw_screens.get("screens") or []) if isinstance(s, dict) and s.get("name")]
    except Exception as e:
        print(json.dumps({"pass": False, "feedback": f"- design/screens.json missing or invalid ({e}); cannot skip UI match"}))
        return 1
    if not screens:
        print(json.dumps({"pass": False, "feedback": "- design/screens.json defines zero screens"}))
        return 1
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
        built_candidates = [built, os.path.join(a.run, built), os.path.join(a.run, "qa", built)] if built else []
        built_path = next((cp for cp in built_candidates if os.path.isfile(cp)), "")
        if not built_path:
            errors.append(f"screen {n} has no built screenshot")
        elif a.strict_images and not _is_real_image(built_path):
            errors.append(f"screen {n} built screenshot is not a valid PNG/JPEG/WebP image ({built})")
        elif a.min_similarity > 0:
            ref = s.get("reference") or ""
            ref_candidates = [ref, os.path.join(a.run, ref), os.path.join(a.run, "design", ref)] if ref else []
            ref_path = next((cp for cp in ref_candidates if os.path.isfile(cp) and _is_real_image(cp)), "")
            if ref_path and _is_real_image(built_path):
                sim = _pixel_similarity(built_path, ref_path)
                if sim is not None and sim < a.min_similarity:
                    errors.append(f"screen {n} pixel similarity {sim:.3f} is below --min-similarity {a.min_similarity:.2f}")
        if score < a.min and not s.get("findings"):
            errors.append(f"screen {n} scored {score} (< {a.min}) but no UI mismatch finding was raised in qa/merged.json")
    print(json.dumps({"pass": not errors, "feedback": "\n".join(f"- {e}" for e in errors)}, indent=2))
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
