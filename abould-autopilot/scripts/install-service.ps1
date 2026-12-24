# One-time setup on Windows: register Abould Autopilot daemon as a Scheduled Task (starts at login).
# Usage: .\scripts\install-service.ps1 [path\to\autopilot.yaml]   |   .\scripts\install-service.ps1 -Uninstall
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [string]$ConfigPath = "",
    [switch]$Uninstall
)

$ErrorActionPreference = "Stop"

$taskName = "AbouldAutopilotDaemon"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)

if ($Uninstall) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "Autopilot scheduled task '$taskName' removed."
    exit 0
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Error "Node 22.6+ is required (install it first)."
    exit 1
}

if (-not $ConfigPath) {
    $ConfigPath = Join-Path $root "autopilot.yaml"
}
if (-not (Test-Path $ConfigPath)) {
    $example = Join-Path $root "autopilot.yaml.example"
    if (Test-Path $example) {
        Copy-Item -Path $example -Destination $ConfigPath
        Write-Host "Created $ConfigPath from the example. Edit it, then run this again."
        exit 0
    }
    Write-Error "Config file not found: $ConfigPath"
    exit 1
}

New-Item -ItemType Directory -Force -Path (Join-Path $root "inbox"), (Join-Path $root "runs") | Out-Null

$daemonScript = Join-Path $root "src\daemon.ts"
$argStr = "--no-warnings --experimental-strip-types `"$daemonScript`" --config `"$ConfigPath`" --board"

$action = New-ScheduledTaskAction -Execute $nodeCmd.Source -Argument $argStr -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Description "Abould Autopilot local automation daemon" -Force | Out-Null

Write-Host "Installed Scheduled Task '$taskName'."
Write-Host "Drop a PRD into $(Join-Path $root 'inbox') to start a run. Board: http://127.0.0.1:3400"
