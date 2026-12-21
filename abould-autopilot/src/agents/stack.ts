import fs from "node:fs";
import path from "node:path";
import { invokeAgent, loadPromptWithSafety } from "../agentRunner.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig } from "../types.ts";

/** STACK stage: picks tech stack + architecture shape (references/stack-selection.md). */
export function buildStackSpec(rootDir: string, runDir: string): AgentSpec {
  return {
    role: "planner",
    modelTier: "opus",
    allowedTools: ["Read", "Write", "WebSearch"],
    mcpServers: [],
    cwd: runDir,
    readPaths: [path.join(runDir, "prd.md"), path.join(runDir, "plan.md"), path.join(runDir, "tasks.json")],
    writePaths: [path.join(runDir, "stack.json"), path.join(runDir, "stack.md")],
    systemPrompt:
      loadPromptWithSafety(rootDir, "stack.md", { run_dir: runDir }) +
      "\n\n## STACK SELECTION RULES\n" +
      fs.readFileSync(path.join(rootDir, "references", "stack-selection.md"), "utf-8"),
  };
}

export async function runStackSelector(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
  gateFeedback?: string,
): Promise<AgentRunResult> {
  const spec = buildStackSpec(rootDir, runDir);
  const prompt = [
    `Read ${path.join(runDir, "prd.md")}, ${path.join(runDir, "plan.md")} and ${path.join(runDir, "tasks.json")}.`,
    `Pick the best stack and architecture shape for this product and write ${path.join(runDir, "stack.json")} and ${path.join(runDir, "stack.md")} exactly as the STACK SELECTION RULES describe. Decide on your own; do not ask anyone.`,
    config.stack_override ? `The owner fixed these layers, keep them: ${JSON.stringify(config.stack_override)}` : "",
    gateFeedback ? `Fix these gate_stack.py failures:\n${gateFeedback}` : "",
  ].filter(Boolean).join("\n\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_per_task,
    mockHandler: () => {
      const stack = {
        shape: "A",
        platforms: ["web"],
        layers: { mobile: "none", web: "nextjs", db: "postgres-prisma", auth: "jwt", ...(config.stack_override ?? {}) },
        templates: { web: "templates/next-postgres" },
        test_cmds: { web: "npm test" },
        services_needing_keys: [] as string[],
        client_override: Boolean(config.stack_override),
        reasons: { web: "web-only PRD", db: "relational orders data", auth: "simple login" },
      };
      fs.writeFileSync(path.join(runDir, "stack.json"), JSON.stringify(stack, null, 2), "utf-8");
      fs.writeFileSync(path.join(runDir, "stack.md"), "# Stack\n\nShape A: Next.js + Postgres (mock run).\n", "utf-8");
      return { ok: true, output: "stack.json written", tokens: 800, cost_usd: 0.01, duration_min: 0.01 };
    },
  });
}

/** REQUIREMENTS stage: writes requirements.json from stack.json + PRD (references/requirements-check.md). */
export async function runRequirementsLister(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
): Promise<AgentRunResult> {
  const spec: AgentSpec = {
    role: "planner",
    modelTier: "sonnet",
    allowedTools: ["Read", "Write"],
    mcpServers: [],
    cwd: runDir,
    readPaths: [path.join(runDir, "stack.json"), path.join(runDir, "prd.md"), path.join(runDir, "plan.md")],
    writePaths: [path.join(runDir, "requirements.json")],
    systemPrompt:
      loadPromptWithSafety(rootDir, "stack.md", { run_dir: runDir }) +
      "\n\n## REQUIREMENTS RULES\n" +
      fs.readFileSync(path.join(rootDir, "references", "requirements-check.md"), "utf-8"),
  };
  const prompt = [
    `Read ${path.join(runDir, "stack.json")}, ${path.join(runDir, "prd.md")} and ${path.join(runDir, "plan.md")}.`,
    `Write ${path.join(runDir, "requirements.json")} as REQUIREMENTS RULES section 1 describes. Only list what this stack and PRD really need. Do not ask anyone; the orchestrator asks the owner once.`,
  ].join("\n\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_per_task,
    mockHandler: () => {
      let keys: string[] = [];
      try {
        keys = JSON.parse(fs.readFileSync(path.join(runDir, "stack.json"), "utf-8")).services_needing_keys ?? [];
      } catch {
        keys = [];
      }
      const items = keys.map((id) => ({ id, kind: "env", why: "stack service", required: true, fallback: "mock", how_to_get: "" }));
      fs.writeFileSync(path.join(runDir, "requirements.json"), JSON.stringify({ items }, null, 2), "utf-8");
      return { ok: true, output: "requirements.json written", tokens: 400, cost_usd: 0.005, duration_min: 0.01 };
    },
  });
}
