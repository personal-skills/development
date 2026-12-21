import fs from "node:fs";
import path from "node:path";
import { invokeAgent, loadPromptWithSafety } from "../agentRunner.ts";
import { initGitRepoIfNeeded } from "../worktrees.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig, TasksDocument } from "../types.ts";

export function buildArchitectSpec(rootDir: string, runDir: string): AgentSpec {
  const contractsDir = path.join(runDir, "contracts");
  return {
    role: "architect",
    modelTier: "opus",
    allowedTools: ["Read", "Write", "Bash"],
    mcpServers: [],
    cwd: runDir,
    readPaths: [
      path.join(runDir, "plan.md"),
      path.join(runDir, "tasks.json"),
      path.join(rootDir, "templates", "next-postgres"),
    ],
    writePaths: [
      path.join(contractsDir, "openapi.yaml"),
      path.join(contractsDir, "schema.prisma"),
      path.join(contractsDir, "README.md"),
      path.join(runDir, "repo"),
    ],
    systemPrompt: loadPromptWithSafety(rootDir, "architect.md", { run_dir: runDir }),
  };
}

function copyTemplate(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyTemplate(s, d);
    else fs.copyFileSync(s, d);
  }
}

export async function runArchitect(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
  gateFeedback?: string,
): Promise<AgentRunResult> {
  const spec = buildArchitectSpec(rootDir, runDir);
  const contractsDir = path.join(runDir, "contracts");
  const repoDir = path.join(runDir, "repo");
  fs.mkdirSync(contractsDir, { recursive: true });

  const prompt = [
    `Read ${path.join(runDir, "plan.md")}, ${path.join(runDir, "tasks.json")}, ${path.join(runDir, "stack.json")} and ${path.join(runDir, "stack.md")}.`,
    `Write ${path.join(contractsDir, "openapi.yaml")}, ${path.join(contractsDir, "schema.prisma")}, and ${path.join(contractsDir, "README.md")}.`,
    `Scaffold ${repoDir} per stack.json.templates (copy from ${path.join(rootDir, "templates")} when the template exists, otherwise use the stack's official CLI; default ${path.join(rootDir, "templates", "next-postgres")}) and commit.`,
    gateFeedback ? `Fix contract gate failures:\n${gateFeedback}` : "",
  ].filter(Boolean).join("\n\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_per_task,
    mockHandler: () => {
      const templateDir = path.join(rootDir, "templates", "next-postgres");
      copyTemplate(templateDir, repoDir);

      // Ensure every operationId referenced in tasks.json exists in openapi.yaml
      const tasksDoc = JSON.parse(fs.readFileSync(path.join(runDir, "tasks.json"), "utf-8")) as TasksDocument;
      const opIds = new Set<string>(["getHealth", "postAuthLogin", "postAuthRegister", "listItems", "createOrder", "listOrders", "updateOrderStatus"]);
      for (const t of tasksDoc.tasks) {
        for (const op of t.api ?? []) opIds.add(op);
      }

      const pathEntries = Array.from(opIds).map((op) => {
        const route = op === "getHealth"
          ? "/api/health"
          : `/api/${op.replace(/^(get|post|list|create|update|delete)/i, "").toLowerCase() || op.toLowerCase()}`;
        const method = /^(post|create)/i.test(op) ? "post" : /^(update|patch)/i.test(op) ? "patch" : "get";
        return [
          `  ${route}:`,
          `    ${method}:`,
          `      operationId: ${op}`,
          `      summary: ${op}`,
          `      responses:`,
          `        "200":`,
          `          description: OK`,
          `        "400":`,
          `          description: Validation error`,
          `        "401":`,
          `          description: Unauthorized`,
        ].join("\n");
      });

      const openapiYaml = [
        "openapi: 3.1.0",
        "info:",
        `  title: ${config.project} API`,
        "  version: 1.0.0",
        "paths:",
        ...pathEntries,
        "",
      ].join("\n");

      const schemaPrisma = [
        'datasource db {',
        '  provider = "postgresql"',
        '  url      = env("DATABASE_URL")',
        '}',
        '',
        'generator client {',
        '  provider = "prisma-client-js"',
        '}',
        '',
        'model User {',
        '  id        String   @id @default(cuid())',
        '  email     String   @unique',
        '  role      String   @default("student")',
        '  createdAt DateTime @default(now())',
        '}',
        '',
        'model MenuItem {',
        '  id        String  @id @default(cuid())',
        '  name      String',
        '  category  String',
        '  priceInr  Int',
        '  available Boolean @default(true)',
        '}',
        '',
        'model Order {',
        '  id        String   @id @default(cuid())',
        '  userId    String',
        '  status    String   @default("pending")',
        '  totalInr  Int',
        '  createdAt DateTime @default(now())',
        '}',
        "",
      ].join("\n");

      fs.writeFileSync(path.join(contractsDir, "openapi.yaml"), openapiYaml, "utf-8");
      fs.writeFileSync(path.join(contractsDir, "schema.prisma"), schemaPrisma, "utf-8");
      fs.writeFileSync(
        path.join(contractsDir, "README.md"),
        `# Contracts (${config.project})\n\n- Auth: Bearer/session cookie\n- Error envelope: \`{ "error": string, "code": string }\`\n`,
        "utf-8",
      );

      // Ensure git initial commit includes scaffolded files
      const baseSha = initGitRepoIfNeeded(repoDir);
      return {
        ok: true,
        output: `Architect wrote contracts & scaffolded repo at ${baseSha.slice(0, 7)}`,
        tokens: 2800,
        cost_usd: 0.06,
        duration_min: 0.04,
      };
    },
  });
}
