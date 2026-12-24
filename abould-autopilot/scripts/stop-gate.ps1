# Stop gate for abould-autopilot on Windows PowerShell.
# Reads JSON hook payload from stdin and blocks stopping until RELEASE, awaiting_human, blocked, or STOP.
$ErrorActionPreference = "SilentlyContinue"
$inputText = [Console]::In.ReadToEnd()

$pyCode = @'
import glob, json, os, sys, time

try:
    hook = json.loads(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].strip() else {}
except Exception:
    hook = {}

roots = [hook.get("cwd") or os.getcwd(), os.environ.get("CLAUDE_PROJECT_DIR") or ""]
files = []
for r in roots:
    if not r:
        continue
    files += glob.glob(os.path.join(r, "runs", "*", "state.json"))
    files += glob.glob(os.path.join(r, "state.json"))

files = [f for f in set(files) if os.path.exists(f) and time.time() - os.path.getmtime(f) < 3 * 86400]
if not files:
    sys.exit(0)

path = max(files, key=os.path.getmtime)
folder = os.path.dirname(path)

if os.path.exists(os.path.join(folder, "STOP")):
    sys.exit(0)

try:
    with open(path, encoding="utf-8") as fh:
        st = json.load(fh)
except Exception:
    sys.exit(0)

if st.get("blocked") or st.get("awaiting_human"):
    sys.exit(0)

stage = st.get("stage", "")
if stage in ("RELEASE", "STOPPED", "FAILED"):
    sys.exit(0)

n = int(st.get("gateBlocks", 0)) + 1
st["gateBlocks"] = n
try:
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(st, fh, indent=2)
except Exception:
    pass

if n > 80:
    sys.exit(0)

run_name = st.get("run", "?")
reason = (
    f"abould-autopilot is at stage {stage} (run {run_name}) and cannot stop yet. "
    "Continue running the state machine (orchestrator / gate scripts / next stage) until "
    "stage reaches RELEASE, a human checkpoint sets awaiting_human, or STOP is created."
)
print(json.dumps({"decision": "block", "reason": reason}))
'@

$py = if (Get-Command python -ErrorAction SilentlyContinue) { "python" } else { "python3" }
& $py -c $pyCode $inputText
exit $LASTEXITCODE
