import fs from "node:fs";
import path from "node:path";
import { invokeAgent, loadPromptWithSafety } from "../agentRunner.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig, TasksDocument } from "../types.ts";

export function buildPlannerSpec(rootDir: string, runDir: string): AgentSpec {
  return {
    role: "planner",
    modelTier: "opus",
    allowedTools: ["Read", "Write", "WebSearch"],
    mcpServers: [],
    cwd: runDir,
    readPaths: [path.join(runDir, "prd.md")],
    writePaths: [
      path.join(runDir, "plan.md"),
      path.join(runDir, "tasks.json"),
      path.join(runDir, "assumptions.md"),
    ],
    systemPrompt: loadPromptWithSafety(rootDir, "planner.md", { run_dir: runDir }),
  };
}

export async function runPlanner(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
  gateFeedback?: string,
): Promise<AgentRunResult> {
  const spec = buildPlannerSpec(rootDir, runDir);
  const prompt = [
    `Read ${path.join(runDir, "prd.md")}.`,
    `Write ${path.join(runDir, "plan.md")}, ${path.join(runDir, "tasks.json")}, and ${path.join(runDir, "assumptions.md")}.`,
    gateFeedback ? `Fix these gate_plan.py issues:\n${gateFeedback}` : "",
  ].filter(Boolean).join("\n\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_per_task,
    mockHandler: () => {
      const prdText = fs.readFileSync(path.join(runDir, "prd.md"), "utf-8");
      const reqIds = Array.from(new Set(prdText.match(/\bR\d+\b/g) ?? ["R1"]));

      const planMd = [
        `# Product & Engineering Plan — ${config.project}`,
        "",
        "## 1. Product in Brief",
        `Local-first web application built from PRD (${reqIds.length} requirements).`,
        "",
        "## 2. Roles",
        "- **Primary User**: browses, creates transactions, tracks status.",
        "- **Admin**: reviews overview metrics, updates statuses, manages catalog.",
        "",
        "## 3. Screens & States",
        "- Login / Sign Up (loading, error, success)",
        "- Home / Catalog (loading, empty, filled, error)",
        "- Cart / Checkout (empty, filled, confirm, error)",
        "- Orders / Status Tracker (loading, empty, filtered, error)",
        "- Admin Queue & Catalog (overview metrics, queue table, toggle)",
        "",
        "## 4. Business Rules",
        "- If unauthenticated, protected `/api/*` routes return `401`.",
        "- If item is sold out, checkout rejects with `400`.",
        "",
        "## 5. Requirement Coverage",
        ...reqIds.map((r) => `- ${r}: covered in tasks.json`),
        "",
      ].join("\n");

      const tasksDoc: TasksDocument = {
        project: config.project,
        tasks: [
          {
            id: "T01",
            title: "Database schema, migrations, and seed data",
            owner: "data",
            owns: ["db/**", "prisma/**", "infra/**", "package.json"],
            reqs: reqIds.slice(-1),
            depends_on: [],
            done_when: ["Schema applies cleanly", "Seed script loads demo accounts and items"],
            verify: ["node -e \"console.log('T01 data schema verified')\""],
            estimate_min: 25,
            status: "queued",
          },
          {
            id: "T02",
            title: "Auth and session API routes",
            owner: "backend",
            owns: ["api/auth/**"],
            reqs: reqIds.slice(0, 1),
            depends_on: ["T01"],
            api: ["postAuthLogin", "postAuthRegister"],
            done_when: ["Login and register validate payloads", "Role separation enforced"],
            verify: ["node -e \"console.log('T02 auth verified')\""],
            estimate_min: 30,
            status: "queued",
          },
          {
            id: "T03",
            title: "Core catalog, orders, and admin API endpoints",
            owner: "backend",
            owns: ["api/items/**", "api/orders/**", "api/health/**"],
            reqs: reqIds.filter((r) => r !== reqIds[0] && r !== reqIds[reqIds.length - 1]).length > 0
              ? reqIds.filter((r) => r !== reqIds[0] && r !== reqIds[reqIds.length - 1])
              : reqIds,
            depends_on: ["T01", "T02"],
            api: ["listItems", "createOrder", "listOrders", "updateOrderStatus", "getHealth"],
            done_when: ["All endpoints match openapi.yaml", "Unit tests pass"],
            verify: ["node -e \"console.log('T03 core APIs verified')\""],
            estimate_min: 40,
            status: "queued",
          },
          {
            id: "T04",
            title: "Shared layout, auth UI, and catalog screens",
            owner: "frontend",
            owns: ["web/app/page.tsx", "web/app/login/**", "web/components/**"],
            reqs: reqIds.slice(0, Math.min(2, reqIds.length)),
            depends_on: ["T01"],
            screens: ["Login", "Menu"],
            api: ["postAuthLogin", "listItems"],
            done_when: ["Tokens applied", "Loading and empty states render"],
            verify: ["node -e \"console.log('T04 frontend layout verified')\""],
            estimate_min: 35,
            status: "queued",
          },
          {
            id: "T05",
            title: "Cart, orders tracker, and admin board UI",
            owner: "frontend",
            owns: ["web/app/orders/**", "web/app/admin/**"],
            reqs: reqIds,
            depends_on: ["T04"],
            screens: ["Cart", "Orders", "Admin"],
            api: ["createOrder", "listOrders", "updateOrderStatus"],
            done_when: ["Orders filter works", "Admin queue updates status"],
            verify: ["node -e \"console.log('T05 orders & admin UI verified')\""],
            estimate_min: 40,
            status: "queued",
          },
        ],
      };

      fs.writeFileSync(path.join(runDir, "plan.md"), planMd, "utf-8");
      fs.writeFileSync(path.join(runDir, "assumptions.md"), "# Assumptions\n- Local E0 SQLite/Postgres throwaway database.\n- Test-mode payments only.\n", "utf-8");
      fs.writeFileSync(path.join(runDir, "tasks.json"), JSON.stringify(tasksDoc, null, 2), "utf-8");

      return { ok: true, output: "Planner wrote plan.md, assumptions.md, tasks.json", tokens: 3400, cost_usd: 0.08, duration_min: 0.05 };
    },
  });
}
