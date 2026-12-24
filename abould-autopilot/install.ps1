# Installs abould-autopilot (with bundled modules/), sibling skills, subagents, hooks, and rules on Windows.
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"

$src = Split-Path -Parent $MyInvocation.MyCommand.Path
$homeDir = $HOME
$claudeSkillDest = Join-Path $homeDir ".claude\skills\abould-autopilot"
$claudeAgentDest = Join-Path $homeDir ".claude\agents"

New-Item -ItemType Directory -Force -Path $claudeSkillDest, $claudeAgentDest | Out-Null

$items = @("SKILL.md", "README.md", "AGENTS.md", "references", "prompts", "schemas", "gates", "scripts", "hooks", "modules")
foreach ($item in $items) {
    $srcPath = Join-Path $src $item
    if (Test-Path $srcPath) {
        $destPath = Join-Path $claudeSkillDest $item
        if (Test-Path $destPath) {
            Remove-Item -Path $destPath -Recurse -Force
        }
        Copy-Item -Path $srcPath -Destination $destPath -Recurse -Force
    }
}

$personalSkills = Join-Path $src "..\personal-skills"
$personalInstallPs1 = Join-Path $personalSkills "install.ps1"
if (Test-Path $personalInstallPs1) {
    & $personalInstallPs1
}

$abouldDesign = Join-Path $src "..\Abould-Design"
if ((Test-Path $abouldDesign) -and (Test-Path (Join-Path $abouldDesign "SKILL.md"))) {
    $designDest = Join-Path $homeDir ".claude\skills\abould-design"
    New-Item -ItemType Directory -Force -Path $designDest | Out-Null
    Copy-Item -Path (Join-Path $abouldDesign "*") -Destination $designDest -Recurse -Force
    $designGit = Join-Path $designDest ".git"
    if (Test-Path $designGit) { Remove-Item -Path $designGit -Recurse -Force }
    Get-ChildItem -Path (Join-Path $abouldDesign "agents") -Filter "abould-*.md" -ErrorAction SilentlyContinue | ForEach-Object {
        Copy-Item -Path $_.FullName -Destination $claudeAgentDest -Force
    }
    Write-Host "Installed abould-design to $designDest"
}

$abouldQa = Join-Path $src "..\Abould-QA-Skill\abould-autotest"
if ((Test-Path $abouldQa) -and (Test-Path (Join-Path $abouldQa "SKILL.md"))) {
    $qaDest = Join-Path $homeDir ".claude\skills\abould-autotest"
    New-Item -ItemType Directory -Force -Path $qaDest | Out-Null
    Copy-Item -Path (Join-Path $abouldQa "*") -Destination $qaDest -Recurse -Force
    Write-Host "Installed abould-autotest to $qaDest"
}

Get-ChildItem -Path (Join-Path $src "agents") -Filter "abould-autopilot-*.md" -ErrorAction SilentlyContinue | ForEach-Object {
    Copy-Item -Path $_.FullName -Destination $claudeAgentDest -Force
}
Get-ChildItem -Path (Join-Path $src "modules\design\agents") -Filter "abould-*.md" -ErrorAction SilentlyContinue | ForEach-Object {
    Copy-Item -Path $_.FullName -Destination $claudeAgentDest -Force
}

$geminiSkillsRoot = Join-Path $homeDir ".gemini\config\skills"
if (Test-Path $geminiSkillsRoot) {
    $geminiSkillDest = Join-Path $geminiSkillsRoot "abould-autopilot"
    New-Item -ItemType Directory -Force -Path $geminiSkillDest | Out-Null
    foreach ($item in $items) {
        $srcPath = Join-Path $src $item
        if (Test-Path $srcPath) {
            $destPath = Join-Path $geminiSkillDest $item
            if (Test-Path $destPath) {
                Remove-Item -Path $destPath -Recurse -Force
            }
            Copy-Item -Path $srcPath -Destination $destPath -Recurse -Force
        }
    }

    if ((Test-Path $abouldDesign) -and (Test-Path (Join-Path $abouldDesign "SKILL.md"))) {
        $gDesign = Join-Path $geminiSkillsRoot "abould-design"
        New-Item -ItemType Directory -Force -Path $gDesign | Out-Null
        Copy-Item -Path (Join-Path $abouldDesign "*") -Destination $gDesign -Recurse -Force
        $gDesignGit = Join-Path $gDesign ".git"
        if (Test-Path $gDesignGit) { Remove-Item -Path $gDesignGit -Recurse -Force }
    }
    if ((Test-Path $abouldQa) -and (Test-Path (Join-Path $abouldQa "SKILL.md"))) {
        $gQa = Join-Path $geminiSkillsRoot "abould-autotest"
        New-Item -ItemType Directory -Force -Path $gQa | Out-Null
        Copy-Item -Path (Join-Path $abouldQa "*") -Destination $gQa -Recurse -Force
    }
    Write-Host "Installed Antigravity skills to $geminiSkillsRoot"
}

Write-Host "Installed unified abould-autopilot skill to $claudeSkillDest"
Write-Host "Installed subagents to $claudeAgentDest"
