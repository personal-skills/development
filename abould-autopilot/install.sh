#!/bin/sh
# Installs abould-autopilot skills, subagents, hooks, and rules for Claude Code & Antigravity.
set -e

src="$(cd "$(dirname "$0")" && pwd)"
claude_skill_dest="$HOME/.claude/skills/abould-autopilot"
claude_pr_skill_dest="$HOME/.claude/skills/abould-autopilot-task-to-pr"
claude_agent_dest="$HOME/.claude/agents"

mkdir -p "$claude_skill_dest" "$claude_pr_skill_dest" "$claude_agent_dest"

for item in SKILL.md README.md AGENTS.md references prompts schemas gates scripts hooks; do
  if [ -e "$src/$item" ]; then
    rm -rf "$claude_skill_dest/$item"
    cp -R "$src/$item" "$claude_skill_dest/$item"
  fi
done

cp "$src/skills/abould-autopilot-task-to-pr/SKILL.md" "$claude_pr_skill_dest/SKILL.md"

for f in "$src"/agents/abould-autopilot-*.md; do
  [ -e "$f" ] && cp "$f" "$claude_agent_dest/"
done

chmod +x "$claude_skill_dest/scripts/stop-gate.sh" "$claude_skill_dest/hooks/autopilot-statusline.sh" 2>/dev/null || true

if [ -d "$HOME/.gemini/config/skills" ]; then
  gemini_skill_dest="$HOME/.gemini/config/skills/abould-autopilot"
  gemini_pr_dest="$HOME/.gemini/config/skills/abould-autopilot-task-to-pr"
  mkdir -p "$gemini_skill_dest" "$gemini_pr_dest"
  for item in SKILL.md README.md AGENTS.md references prompts schemas gates scripts hooks; do
    if [ -e "$src/$item" ]; then
      rm -rf "$gemini_skill_dest/$item"
      cp -R "$src/$item" "$gemini_skill_dest/$item"
    fi
  done
  cp "$src/skills/abould-autopilot-task-to-pr/SKILL.md" "$gemini_pr_dest/SKILL.md"
  echo "Installed Antigravity skills to $gemini_skill_dest and $gemini_pr_dest"
fi

echo "Installed abould-autopilot skills to $claude_skill_dest and $claude_pr_skill_dest"
echo "Installed subagents to $claude_agent_dest"
