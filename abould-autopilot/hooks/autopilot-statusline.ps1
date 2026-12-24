# Live terminal status band for Abould Autopilot (Windows PowerShell equivalent of autopilot-statusline.sh).

$ErrorActionPreference = "SilentlyContinue"
$cwd = (Get-Location).Path
$cutoff = (Get-Date).AddDays(-1)

$candidates = @()
$direct = Join-Path $cwd "state.json"
if (Test-Path $direct) { $candidates += Get-Item -Path $direct }
$runsDir = Join-Path $cwd "runs"
if (Test-Path $runsDir) {
    $candidates += Get-ChildItem -Path $runsDir -Recurse -Depth 2 -Filter "state.json" -File
}

$recent = $candidates | Sort-Object -Property FullName -Unique | Where-Object { $_.LastWriteTime -ge $cutoff } | Sort-Object -Property LastWriteTime -Descending
if (-not $recent) {
    Write-Output "abould-autopilot · idle"
    exit 0
}

try {
    $st = Get-Content -Path $recent[0].FullName -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
    Write-Output "abould-autopilot · active"
    exit 0
}

$stage = if ($st.stage) { [string]$st.stage } else { "?" }
$usd = if ($st.budget -and $null -ne $st.budget.usd) { [double]$st.budget.usd } else { 0.0 }
$tok = if ($st.budget -and $null -ne $st.budget.tokens) { [int64]$st.budget.tokens } else { 0 }
$tokStr = if ($tok -ge 1000) { "{0:N1}k" -f ($tok / 1000.0) } else { "$tok" }

$openBugs = 0
if ($st.bugs) {
    foreach ($prop in $st.bugs.PSObject.Properties) {
        $bStatus = [string]$prop.Value.status
        if ($bStatus -notin @("confirmed_fixed", "fixed", "parked")) {
            $openBugs++
        }
    }
}

Write-Output ("abould-autopilot [{0}] · `${1:N2} · {2} tok · open bugs: {3}" -f $stage, $usd, $tokStr, $openBugs)
