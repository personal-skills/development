#!/usr/bin/env python3
"""extract_video_frames.py - Extract PNG keyframes from a reference video for design matching.

Writes frame-001.png, frame-002.png, ... and frames.json into --out so agents can
visually inspect exact layouts, colors, spacing, typography, and motion states
before implementing UI and comparing built screenshots with check_uimatch.py --strict-images.

Usage:
  python3 -I gates/extract_video_frames.py --video ref.mp4 --out runs/<run>/design/reference [--fps 1] [--max-frames 12]
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import shutil
import subprocess
import sys


def find_ffmpeg() -> str | None:
    hit = shutil.which("ffmpeg")
    if hit:
        return hit
    # Check common Windows WinGet install locations (before PATH refresh)
    local = os.environ.get("LOCALAPPDATA", "")
    if local:
        patterns = [
            os.path.join(local, "Microsoft", "WinGet", "Packages", "Gyan.FFmpeg*", "**", "ffmpeg.exe"),
            os.path.join(local, "Microsoft", "WinGet", "Links", "ffmpeg.exe"),
        ]
        for pat in patterns:
            matches = glob.glob(pat, recursive=True)
            if matches:
                return matches[0]
    return None


def main() -> int:
    ap = argparse.ArgumentParser(description="Extract PNG keyframes from a reference video")
    ap.add_argument("--video", required=True, help="Path to reference .mp4/.mov/.webm video")
    ap.add_argument("--out", required=True, help="Output directory for PNG frames and frames.json")
    ap.add_argument("--fps", type=float, default=1.0, help="Sampling rate in frames per second (default: 1.0)")
    ap.add_argument("--max-frames", type=int, default=12, help="Maximum number of keyframes to extract (default: 12)")
    args = ap.parse_args()

    video = os.path.abspath(args.video)
    out_dir = os.path.abspath(args.out)

    if not os.path.isfile(video):
        print(json.dumps({"ok": False, "error": f"video not found: {video}"}, indent=2))
        return 1

    ffmpeg_bin = find_ffmpeg()
    if not ffmpeg_bin:
        print(json.dumps({
            "ok": False,
            "error": "ffmpeg not found. Install it (Windows: `winget install Gyan.FFmpeg`, macOS: `brew install ffmpeg`, Linux: `apt install ffmpeg`).",
        }, indent=2))
        return 1

    os.makedirs(out_dir, exist_ok=True)
    # Remove any previous extracted frames so stale shots are never reused
    for old in glob.glob(os.path.join(out_dir, "frame-*.png")):
        try:
            os.remove(old)
        except OSError:
            pass

    fps = max(0.1, float(args.fps))
    max_frames = max(1, int(args.max_frames))
    out_pattern = os.path.join(out_dir, "frame-%03d.png")
    cmd = [
        ffmpeg_bin,
        "-hide_banner",
        "-loglevel", "error",
        "-y",
        "-i", video,
        "-vf", f"fps={fps}",
        "-frames:v", str(max_frames),
        out_pattern,
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=120)
    if proc.returncode != 0:
        print(json.dumps({
            "ok": False,
            "error": f"ffmpeg failed (exit {proc.returncode}): {proc.stderr.strip()[-300:]}",
        }, indent=2))
        return 1

    frames = sorted(glob.glob(os.path.join(out_dir, "frame-*.png")))
    manifest = {
        "ok": bool(frames),
        "video": video,
        "out_dir": out_dir,
        "fps": fps,
        "count": len(frames),
        "frames": [
            {
                "index": idx,
                "path": fp,
                "filename": os.path.basename(fp),
                "approx_sec": round((idx - 1) / fps, 2),
            }
            for idx, fp in enumerate(frames, 1)
        ],
    }
    with open(os.path.join(out_dir, "frames.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)
    print(json.dumps(manifest, indent=2))
    return 0 if frames else 1


if __name__ == "__main__":
    sys.exit(main())
