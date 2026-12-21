#!/bin/sh
# Stop gate for abould-design. Runs when the assistant tries to end its turn.
# It lets the turn end only when plans/<project>/state.json says everything is done
# (or says an external block, which the handoff must then call NOT FINAL).
# Otherwise it sends the assistant back to work. It never asks the user anything.
exec python3 - "$@" <<'PY'
import json, os, sys, glob, time
try: hook = json.load(sys.stdin)
except Exception: hook = {}
roots = [hook.get("cwd") or os.getcwd(), os.environ.get("CLAUDE_PROJECT_DIR") or ""]
files = []
for r in roots:
    if not r: continue
    files += glob.glob(os.path.join(r, "plans", "*", "state.json")) + glob.glob(os.path.join(r, "state.json"))
files = [f for f in set(files) if time.time() - os.path.getmtime(f) < 3 * 86400]
if not files: sys.exit(0)                       # skill not running here
path = max(files, key=os.path.getmtime)
try: st = json.load(open(path))
except Exception: sys.exit(0)
if st.get("blocked"): sys.exit(0)                # external block: handoff says NOT FINAL
if st.get("awaiting"): sys.exit(0)               # waiting for the user's intake answer, colour pick or style pick
folder = os.path.dirname(path)
j = st.get("judges", {})
missing = []
if st.get("step", 0) < 14: missing.append("pipeline is at step %s of 14" % st.get("step", "?"))
if st.get("auditErrors", 1) != 0: missing.append("audit errors are not zero")
for k in ("defect", "visual", "ux"):
    if (j.get(k) or {}).get("passStreak", 0) < 2: missing.append("%s judge has not passed two rounds in a row" % k)
if float((j.get("visual") or {}).get("average", 0) or 0) < 3.7: missing.append("visual judge DESIGN average is below 3.7 or not recorded in state.json judges.visual.average")
if st.get("openFindings"): missing.append("%d open findings: %s" % (len(st["openFindings"]), "; ".join(map(str, st["openFindings"]))[:300]))
if not st.get("prototypeUrl"): missing.append("no prototype URL in state.json (wire links, then record prototypeUrl)")
if not os.path.exists(os.path.join(folder, "handoff.md")): missing.append("handoff.md is not written")
if not missing: sys.exit(0)
n = st.get("gateBlocks", 0) + 1
st["gateBlocks"] = n
try: json.dump(st, open(path, "w"), indent=1)
except Exception: pass
if n > 80: sys.exit(0)                           # safety valve: handoff must be headed NOT FINAL
reason = ("abould-design is not finished, so you may not stop or ask the user anything. Missing: " + " | ".join(missing) +
  ". Do the next unfinished step of SKILL.md now: fix every finding at its source, regenerate, re-run the audit, run fresh judges, "
  "record results in state.json (step, auditErrors, judges.<name>.passStreak, openFindings, prototypeUrl), write handoff.md. "
  "Only an external block (permission, usage limit, missing connector) may be recorded as state.json \"blocked\".")
print(json.dumps({"decision": "block", "reason": reason}))
PY
