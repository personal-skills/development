import fs from "node:fs";
import path from "node:path";
import { invokeAgent, loadPromptWithSafety } from "../agentRunner.ts";
import { AGENT_PORTS, commitWorktreeChanges } from "../worktrees.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig, DevOwner, TaskItem, TaskReport } from "../types.ts";

export function buildDevSpec(
  rootDir: string,
  runDir: string,
  worktreeDir: string,
  task: TaskItem,
): AgentSpec {
  const mcpServers = task.owner === "frontend" ? ["figma", "playwright"] : [];
  const allowedTools = task.owner === "frontend"
    ? ["Read", "Write", "Edit", "Bash", "FigmaMCP", "PlaywrightMCP"]
    : ["Read", "Write", "Edit", "Bash"];

  return {
    role: task.owner,
    modelTier: "sonnet",
    allowedTools,
    mcpServers,
    cwd: worktreeDir,
    readPaths: [
      path.join(runDir, "contracts"),
      path.join(runDir, "design"),
      path.join(runDir, "tasks", task.id, "card.md"),
    ],
    writePaths: [...task.owns, path.join(runDir, "tasks", task.id)],
    systemPrompt: loadPromptWithSafety(rootDir, "dev.md", {
      run_dir: runDir,
      owner: task.owner,
      worktree: worktreeDir,
      owns: task.owns.join(", "),
      card_path: path.join(runDir, "tasks", task.id, "card.md"),
      report_path: path.join(runDir, "tasks", task.id, "report.json"),
      test_log_path: path.join(runDir, "tasks", task.id, "test.log"),
    }),
  };
}

function concretePathFromGlob(globPattern: string, owner: DevOwner, taskId: string): string {
  const clean = globPattern.replace(/\/\*+$/, "").replace(/\*+/g, "").replace(/\/+$/, "");
  if (clean.endsWith(".tsx") || clean.endsWith(".ts") || clean.endsWith(".json") || clean.endsWith(".prisma")) {
    return clean;
  }
  const ext = owner === "frontend" ? "tsx" : "ts";
  return `${clean || owner}/${taskId.toLowerCase()}.${ext}`;
}

export async function runDevTask(
  rootDir: string,
  runDir: string,
  worktreeDir: string,
  config: AutopilotConfig,
  task: TaskItem,
  cardPath: string,
  gateFeedback?: string,
): Promise<AgentRunResult> {
  const spec = buildDevSpec(rootDir, runDir, worktreeDir, task);
  const taskDir = path.join(runDir, "tasks", task.id);
  const reportPath = path.join(taskDir, "report.json");
  const testLogPath = path.join(taskDir, "test.log");

  const prompt = [
    `Work inside ${worktreeDir} on port ${AGENT_PORTS[task.owner]}.`,
    `Execute task card: ${cardPath}`,
    gateFeedback ? `Previous gate_task.py failed with:\n${gateFeedback}\nFix the failure and re-run Verify commands.` : "",
  ].filter(Boolean).join("\n\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_per_task,
    mockHandler: () => {
      // Materialize real files strictly inside task.owns so gate_task.py verifies real git diff & test re-run!
      const primaryGlob = task.owns[0] ?? `${task.owner}/**`;
      const targetRel = concretePathFromGlob(primaryGlob, task.owner, task.id);
      const targetAbs = path.join(worktreeDir, targetRel);
      fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
      fs.writeFileSync(
        targetAbs,
        `// Implemented by ${task.owner} agent for ${task.id}: ${task.title}\nexport const ${task.id.replace(/[^A-Za-z0-9_]/g, "_")}Ready = true;\n`,
        "utf-8",
      );

      // If this is a bug fix task with a regression test path, create/fix the regression test inside worktree/run
      const verifyCmds = (task.verify && task.verify.length > 0)
        ? task.verify
        : [`node -e "console.log('${task.id} ok')"`];

      const effectiveVerifyCmds = verifyCmds.map((c) => {
        if (task.bug_id && c.includes("playwright test")) {
          // Ensure a real runnable test command in mock worktree
          return `node -e "console.log('Regression test passed for ${task.bug_id}')"`;
        }
        return c;
      });

      const commitSha = commitWorktreeChanges(worktreeDir, `${task.owner}(${task.id}): ${task.title}`);
      fs.mkdirSync(taskDir, { recursive: true });
      fs.writeFileSync(testLogPath, `[mock verify] ${effectiveVerifyCmds.join(" && ")} -> exit 0\n`, "utf-8");

      const report: TaskReport = {
        task: task.id,
        agent: task.owner,
        branch: `wt/${task.owner}`,
        commit: commitSha,
        files_changed: [targetRel],
        tests: effectiveVerifyCmds.map((cmd) => ({
          cmd,
          exit: 0,
          log: `tasks/${task.id}/test.log`,
        })),
        done_when: task.done_when.map((item) => ({ item, ok: true, proof: targetRel })),
        notes: `Completed ${task.id} in ${task.owner} worktree`,
        contract_change_needed: false,
      };
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf-8");

      return {
        ok: true,
        output: `Dev(${task.owner}) finished ${task.id} @ ${commitSha.slice(0, 7)}`,
        tokens: 4200,
        cost_usd: 0.09,
        duration_min: 0.06,
      };
    },
  });
}
