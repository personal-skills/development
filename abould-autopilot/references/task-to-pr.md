
# Autopilot Task to PR (Fresh-Eyes Review Loop)

Inspired by Ponytail's `task-to-pr` loop, integrated with Abould Autopilot's worktrees and deterministic gates.

## 1. Preconditions
- Git repo with remote `origin`, authenticated `gh` CLI (`gh auth status`), and explicit user approval before pushing or creating a PR.
- Never push directly to `main`; always use `integration` or `feat/<id>-<slug>`.

## 2. Worktree & Gate Check
1. Verify worktree isolation (`git rev-parse --path-format=absolute --git-dir --git-common-dir`).
2. Run `gates/gate_task.py` (or `gates/gate_build.py` for `integration`) so tests are re-run independently with zero skipped/deleted tests.
3. Confirm `review.json` 12-area checklist passed and zero secrets exist in diff.

## 3. Open PR
Push branch and run `gh pr create --body-file <summary.md>` including:
- Requirements covered (`R1..Rn`)
- Gate outputs (`gate_plan`, `gate_contract`, `gate_task`, `gate_build`)
- What was skipped / residual risks

## 4. Fresh-Agent Review Loop (max 10 rounds)
Maintain a `decisions` list of rejected review comments (with technical reason) so fresh reviewers never re-raise already-decided points without new evidence:
1. Spawn a **fresh** reviewer agent (no prior conversation history) applying the 12-area code-review checklist (`references/code-review-checklist.md`, full guide `modules/code-review/GUIDE.md`) + Ponytail Reuse Ladder on the PR diff.
2. Post findings as one GitHub review (`COMMENT`), fixing all valid Must-Fix / Should-Fix items in the worktree, re-running `gate_task.py`, committing, pushing, and replying to/resolving threads.
3. Stop when the latest fresh reviewer finds zero open issues (or at round 10, reporting any remaining open threads to the user).
