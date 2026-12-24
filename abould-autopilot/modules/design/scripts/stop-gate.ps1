# Stop gate for abould-design (Windows PowerShell equivalent of stop-gate.sh).
# Lets the turn end only when plans/<project>/state.json says everything is done
# (or blocked / awaiting user input).

$ErrorActionPreference = "SilentlyContinue"

$rawStdin = ""
if ([Console]::IsInputRedirected) {
    $rawStdin = [Console]::In.ReadToEnd()
}

$hookCwd = $null
if ($rawStdin) {
    try {
        $hook = $rawStdin | ConvertFrom-Json
        if ($hook.cwd) { $hookCwd = [string]$hook.cwd }
    } catch {}
}

$roots = @()
if ($hookCwd) { $roots += $hookCwd } else { $roots += (Get-Location).Path }
if ($env:CLAUDE_PROJECT_DIR) { $roots += $env:CLAUDE_PROJECT_DIR }

$cutoff = (Get-Date).AddDays(-3)
$candidates = @()
foreach ($r in $roots | Select-Object -Unique) {
    if (-not (Test-Path $r)) { continue }
    $direct = Join-Path $r "state.json"
    if (Test-Path $direct) {
        $candidates += Get-Item -Path $direct
    }
    $plansDir = Join-Path $r "plans"
    if (Test-Path $plansDir) {
        $candidates += Get-ChildItem -Path $plansDir -Recurse -Depth 2 -Filter "state.json" -File
    }
}

$recent = $candidates | Sort-Object -Property FullName -Unique | Where-Object { $_.LastWriteTime -ge $cutoff } | Sort-Object -Property LastWriteTime -Descending
if (-not $recent) {
    exit 0
}

$stateFile = $recent[0]
$folder = $stateFile.DirectoryName

try {
    $st = Get-Content -Path $stateFile.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
    exit 0
}

if ($st.blocked -or $st.awaiting) {
    exit 0
}

$missing = @()
$step = if ($null -ne $st.step) { [int]$st.step } else { 0 }
if ($step -lt 14) { $missing += "pipeline is at step $step of 14" }

$auditErrors = if ($null -ne $st.auditErrors) { [int]$st.auditErrors } else { 1 }
if ($auditErrors -ne 0) { $missing += "audit errors are not zero" }

$judges = $st.judges
foreach ($k in @("defect", "visual", "ux")) {
    $jObj = if ($judges) { $judges.$k } else { $null }
    $streak = if ($jObj -and $null -ne $jObj.passStreak) { [int]$jObj.passStreak } else { 0 }
    if ($streak -lt 2) { $missing += "$k judge has not passed two rounds in a row" }
}

$visAvg = 0.0
if ($judges -and $judges.visual -and $null -ne $judges.visual.average) {
    $visAvg = [double]$judges.visual.average
}
if ($visAvg -lt 3.7) {
    $missing += "visual judge DESIGN average is below 3.7 or not recorded in state.json judges.visual.average"
}

if ($st.openFindings -and $st.openFindings.Count -gt 0) {
    $summary = ($st.openFindings | ForEach-Object { [string]$_ }) -join "; "
    if ($summary.Length -gt 300) { $summary = $summary.Substring(0, 300) }
    $missing += "$($st.openFindings.Count) open findings: $summary"
}

if (-not $st.prototypeUrl) {
    $missing += "no prototype URL in state.json (wire links, then record prototypeUrl)"
}

if (-not (Test-Path (Join-Path $folder "handoff.md"))) {
    $missing += "handoff.md is not written"
}

if ($missing.Count -eq 0) {
    exit 0
}

$n = 1
if ($null -ne $st.gateBlocks) {
    $n = [int]$st.gateBlocks + 1
}
$st | Add-Member -NotePropertyName "gateBlocks" -NotePropertyValue $n -Force
try {
    $st | ConvertTo-Json -Depth 20 | Set-Content -Path $stateFile.FullName -Encoding UTF8
} catch {}

if ($n -gt 80) {
    exit 0
}

$reason = "abould-design is not finished, so you may not stop or ask the user anything. Missing: $($missing -join ' | '). Do the next unfinished step of SKILL.md now: fix every finding at its source, regenerate, re-run the audit, run fresh judges, record results in state.json (step, auditErrors, judges.<name>.passStreak, openFindings, prototypeUrl), write handoff.md. Only an external block (permission, usage limit, missing connector) may be recorded as state.json `"blocked`"."
@{ decision = "block"; reason = $reason } | ConvertTo-Json -Compress
