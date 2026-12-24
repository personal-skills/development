#!/usr/bin/env python3
"""Shared utilities for Abould Autopilot deterministic gate scripts (stdlib only)."""

from __future__ import annotations

import fnmatch
import json
import os
import re
import subprocess
from typing import Any

SECRET_PATTERNS = [
    ("anthropic_key", re.compile(r"sk-ant-[A-Za-z0-9\-_]{16,}")),
    ("openai_key", re.compile(r"sk-(?:proj-|live-)?[A-Za-z0-9]{20,}")),
    ("stripe_live_key", re.compile(r"(?:sk|rk)_live_[A-Za-z0-9]{16,}")),
    ("github_token", re.compile(r"(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}")),
    ("aws_access_key", re.compile(r"AKIA[0-9A-Z]{16}")),
    ("google_api_key", re.compile(r"AIza[0-9A-Za-z\-_]{30,}")),
    ("private_key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
]


def load_json(path: str) -> Any:
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def write_gate_json(
    out_path: str | None,
    gate: str,
    target: str,
    passed: bool,
    checks: list[dict[str, Any]],
    feedback: str,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "gate": gate,
        "target": target,
        "pass": bool(passed),
        "checks": checks,
        "feedback": feedback,
    }
    if extra:
        payload.update(extra)
    if out_path:
        os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, indent=2)
    return payload


def normalize_rel(path: str) -> str:
    p = path.replace("\\", "/").strip()
    while p.startswith("./"):
        p = p[2:]
    return p.lstrip("/")


def _glob_to_regex(pattern: str) -> re.Pattern[str]:
    pat = normalize_rel(pattern)
    i = 0
    out = ["^"]
    n = len(pat)
    while i < n:
        c = pat[i]
        if c == "*":
            if i + 1 < n and pat[i + 1] == "*":
                if i + 2 < n and pat[i + 2] == "/":
                    out.append("(?:.*/)?")
                    i += 3
                    continue
                out.append(".*")
                i += 2
                continue
            out.append("[^/]*")
        elif c == "?":
            out.append("[^/]")
        else:
            out.append(re.escape(c))
        i += 1
    out.append("$")
    return re.compile("".join(out))


def glob_matches(path: str, pattern: str) -> bool:
    norm_path = normalize_rel(path)
    norm_pat = normalize_rel(pattern)
    if norm_pat.endswith("/**"):
        prefix = norm_pat[:-3]
        if norm_path == prefix or norm_path.startswith(prefix + "/"):
            return True
    if _glob_to_regex(norm_pat).match(norm_path):
        return True
    return fnmatch.fnmatchcase(norm_path, norm_pat)


def _literal_prefix(pattern: str) -> str:
    norm = normalize_rel(pattern)
    parts = norm.split("/")
    prefix_parts: list[str] = []
    for part in parts:
        if any(ch in part for ch in ("*", "?", "[", "{")):
            break
        prefix_parts.append(part)
    return "/".join(prefix_parts)


def _has_wildcards(pattern: str) -> bool:
    return any(ch in pattern for ch in ("*", "?", "["))


def globs_overlap(pat_a: str, pat_b: str) -> bool:
    """Return True if two ownership globs can match a common file."""
    a = normalize_rel(pat_a)
    b = normalize_rel(pat_b)
    if a == b:
        return True
    if not _has_wildcards(a) and glob_matches(a, b):
        return True
    if not _has_wildcards(b) and glob_matches(b, a):
        return True

    pa = _literal_prefix(a)
    pb = _literal_prefix(b)
    if not pa or not pb:
        # Root wildcard like ** or *.ts: check prefix compatibility
        return glob_matches(pb or "file", a) or glob_matches(pa or "file", b)

    if pa == pb:
        return True
    if pa.startswith(pb + "/") and (b.endswith("/**") or "**" in b):
        return True
    if pb.startswith(pa + "/") and (a.endswith("/**") or "**" in a):
        return True
    return False


def find_secrets(text: str) -> list[str]:
    hits: list[str] = []
    for label, regex in SECRET_PATTERNS:
        if regex.search(text):
            hits.append(label)
    return hits


def get_git_receipt(repo: str) -> dict[str, Any]:
    """Return exact git HEAD SHA and whether the working tree is clean."""
    rc_sha, sha_out = run_cmd(["git", "rev-parse", "HEAD"], repo, timeout=15)
    rc_st, st_out = run_cmd(["git", "status", "--porcelain"], repo, timeout=15)
    head_sha = sha_out.strip() if rc_sha == 0 else ""
    tree_clean = (rc_st == 0) and not any(line.strip() for line in st_out.splitlines())
    return {"head_sha": head_sha, "tree_clean": tree_clean}


def run_cmd(cmd: str | list[str], cwd: str, timeout: int = 180) -> tuple[int, str]:
    shell = isinstance(cmd, str)
    try:
        proc = subprocess.run(
            cmd,
            cwd=cwd,
            shell=shell,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            timeout=timeout,
            env={**os.environ, "CI": "true"},
        )
        return proc.returncode, proc.stdout or ""
    except subprocess.TimeoutExpired as exc:
        out = exc.stdout.decode("utf-8", "replace") if isinstance(exc.stdout, bytes) else (exc.stdout or "")
        return 124, out + f"\n[gate] command timed out after {timeout}s"
    except Exception as exc:
        return 1, f"[gate] failed to run command: {exc}"
