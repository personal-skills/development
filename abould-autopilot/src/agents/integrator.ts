import fs from "node:fs";
import path from "node:path";
import { invokeAgent, loadPromptWithSafety } from "../agentRunner.ts";
import { AGENT_PORTS, getHeadCommit, mergeBranchesInOrder } from "../worktrees.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig, BugRecord, TasksDocument } from "../types.ts";

export const TWELVE_REVIEW_AREAS = [
  "contract_alignment",
  "authentication_session",
  "authorization_idor",
  "input_validation",
  "error_handling",
  "database_transactions",
  "secrets_pii",
  "injection_xss",
  "frontend_state_tokens",
  "test_integrity",
  "dependencies_config",
  "health_seed",
];

export function buildIntegratorSpec(rootDir: string, runDir: string): AgentSpec {
  const repoDir = path.join(runDir, "repo");
  return {
    role: "integrator",
    modelTier: "sonnet",
    allowedTools: ["Read", "Write", "Bash"],
    mcpServers: [],
    cwd: repoDir,
    readPaths: [runDir, repoDir],
    writePaths: [path.join(runDir, "review.json"), path.join(runDir, "build.json"), repoDir],
    systemPrompt: loadPromptWithSafety(rootDir, "integrator.md", { run_dir: runDir }),
  };
}

export async function runIntegrator(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
  gateFeedback?: string,
): Promise<AgentRunResult> {
  const repoDir = path.join(runDir, "repo");
  let mergeRes = mergeBranchesInOrder(repoDir);

  if (!mergeRes.ok && config.execution_mode !== "mock") {
    // Owners have disjoint globs, so a real conflict is rare. Let an agent resolve it instead of stopping the run.
    const resolver = buildIntegratorSpec(rootDir, runDir);
    resolver.cwd = repoDir;
    await invokeAgent(config.execution_mode, resolver, [
      `In ${repoDir} (branch integration) these merges conflicted: ${JSON.stringify(mergeRes.conflicts)}.`,
      "Merge each listed branch (git merge --no-ff <branch>), resolve every conflict by keeping BOTH sides' intent (never delete tests, never drop a feature),",
      "run the project's test commands from stack.json, then commit the merge. Do not touch files outside the conflicting ones except to make them compile.",
    ].join("\n"), {
      maxTurns: config.budget.max_turns_per_task,
      timeoutMin: config.budget.max_minutes_per_task,
    });
    mergeRes = mergeBranchesInOrder(repoDir);
  }

  if (!mergeRes.ok) {
    const conflictReview = {
      pass: false,
      conflicts: mergeRes.conflicts,
      areas_checked: [],
      findings: [
        {
          severity: "blocker",
          status: "open",
          detail: `Non-trivial merge conflicts in ${mergeRes.conflicts.map((c) => `${c.branch}:${c.files.join(",")}`).join("; ")}`,
        },
      ],
    };
    fs.writeFileSync(path.join(runDir, "review.json"), JSON.stringify(conflictReview, null, 2), "utf-8");
    return {
      ok: false,
      output: "Merge conflict detected; escalated without rewriting agent logic.",
      tokens: 0,
      cost_usd: 0,
      duration_min: 0.01,
      error: conflictReview.findings[0].detail,
    };
  }

  const spec = buildIntegratorSpec(rootDir, runDir);
  const prompt = [
    `Branches merged in order (${mergeRes.mergedBranches.join(" -> ")}) into integration.`,
    `Run unit & contract suites in ${repoDir}, run the 12-area code-review checklist (references/code-review-checklist.md, full guide modules/code-review/GUIDE.md) on the diff,`,
    `start the local E0 build on port ${AGENT_PORTS.integration}, and write ${path.join(runDir, "review.json")} & ${path.join(runDir, "build.json")}.`,
    `Read ${path.join(runDir, "stack.json")}: run every command in test_cmds and list them in build.json.test_cmds. If layers.mobile is not "none", also follow ${path.join(rootDir, "references", "mobile-testing.md")} (Integrator: build) and record build.json.mobile {apk, ios_app, web_url, tool_versions}.`,
    gateFeedback ? `Previous attempt failed: ${gateFeedback}` : "",
  ].filter(Boolean).join("\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_per_task,
    mockHandler: () => {
      const commit = getHeadCommit(repoDir);
      const review = {
        pass: true,
        commit,
        merged_branches: mergeRes.mergedBranches,
        conflicts: [],
        areas_checked: TWELVE_REVIEW_AREAS,
        findings: [],
      };
      const build = {
        commit,
        local_url: `http://127.0.0.1:${AGENT_PORTS.integration}`,
        test_cmds: ['node -e "console.log(\'integration unit+contract suite green\')"'],
        seed_accounts: [
          { role: "student", email: "student@campus.test" },
          { role: "staff", email: "staff@campus.test" },
        ],
      };
      fs.writeFileSync(path.join(runDir, "review.json"), JSON.stringify(review, null, 2), "utf-8");
      fs.writeFileSync(path.join(runDir, "build.json"), JSON.stringify(build, null, 2), "utf-8");
      return {
        ok: true,
        output: `Integrator merged ${mergeRes.mergedBranches.join(", ")} @ ${commit.slice(0, 7)}`,
        tokens: 1800,
        cost_usd: 0.03,
        duration_min: 0.03,
      };
    },
  });
}

export async function triageUnclearBug(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
  bug: BugRecord,
): Promise<BugRecord> {
  if (bug.owner !== "unclear") return bug;
  const tasksDoc = JSON.parse(fs.readFileSync(path.join(runDir, "tasks.json"), "utf-8")) as TasksDocument;
  const ownershipMap = tasksDoc.tasks.map((t) => ({ id: t.id, owner: t.owner, owns: t.owns }));
  const spec: AgentSpec = {
    role: "integrator",
    modelTier: "haiku",
    allowedTools: ["Read"],
    mcpServers: [],
    cwd: runDir,
    readPaths: [path.join(runDir, "bugs", `${bug.id}.json`), path.join(runDir, "tasks.json")],
    writePaths: [],
    systemPrompt: loadPromptWithSafety(rootDir, "bug_router.md", { run_dir: runDir }),
  };

  const res = await invokeAgent(
    config.execution_mode,
    spec,
    `Finding:\n${JSON.stringify(bug, null, 2)}\n\nOwnership map:\n${JSON.stringify(ownershipMap, null, 2)}`,
    {
      maxTurns: 4,
      timeoutMin: 5,
      mockHandler: () => ({
        ok: true,
        output: JSON.stringify({
          owner: bug.where.includes("/api/") ? "backend" : "frontend",
          reason: "Triaged by Integrator fallback",
          suspect_files: bug.suspect_files.length ? bug.suspect_files : ["api/orders/list.ts"],
        }),
        tokens: 350,
        cost_usd: 0.002,
        duration_min: 0.01,
      }),
    },
  );

  try {
    const match = res.output.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]) as { owner?: string; reason?: string; suspect_files?: string[] };
      if (parsed.owner === "frontend" || parsed.owner === "backend" || parsed.owner === "data") {
        bug.owner = parsed.owner;
        bug.routing_reason = parsed.reason ?? "Integrator triage";
        if (Array.isArray(parsed.suspect_files)) bug.suspect_files = parsed.suspect_files;
      }
    }
  } catch {
    bug.owner = "backend";
    bug.routing_reason = "Default fallback triage";
  }

  fs.writeFileSync(path.join(runDir, "bugs", `${bug.id}.json`), JSON.stringify(bug, null, 2), "utf-8");
  return bug;
}
