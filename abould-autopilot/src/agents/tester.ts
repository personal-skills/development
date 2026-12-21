import fs from "node:fs";
import path from "node:path";
import { invokeAgent } from "../agentRunner.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig } from "../types.ts";

export function buildTesterSpec(rootDir: string, runDir: string): AgentSpec {
  const qaDir = path.join(runDir, "qa");
  return {
    role: "tester",
    modelTier: "sonnet",
    allowedTools: ["Read", "Write", "Bash", "PlaywrightMCP"],
    mcpServers: ["playwright"],
    cwd: runDir,
    readPaths: [
      path.join(runDir, "prd.md"),
      path.join(runDir, "build.json"),
      path.join(runDir, "repo"),
    ],
    writePaths: [qaDir],
    systemPrompt: [
      "Follow the bundled autotest module (modules/autotest/GUIDE.md in the abould-autopilot folder) strictly against the local E0 build only.",
      `Never touch production or call any host outside qa/project.yaml allowed_hosts.`,
      `Write merged findings to ${path.join(qaDir, "merged.json")}, regression tests to ${path.join(qaDir, "regression")}/, and owner decision sheet + report.`,
    ].join("\n"),
  };
}

function readStack(runDir: string): { layers?: Record<string, string>; platforms?: string[] } {
  try {
    return JSON.parse(fs.readFileSync(path.join(runDir, "stack.json"), "utf-8"));
  } catch {
    return {};
  }
}

export function writeQaProjectYaml(
  runDir: string,
  config: AutopilotConfig,
  localUrl: string,
  runMode: "audit" | "retest",
): string {
  const qaDir = path.join(runDir, "qa");
  fs.mkdirSync(path.join(qaDir, "results"), { recursive: true });
  fs.mkdirSync(path.join(qaDir, "regression"), { recursive: true });

  const parsedUrl = new URL(localUrl);
  const stack = readStack(runDir);
  const mobile = String(stack.layers?.mobile ?? "none") !== "none";
  const platforms = ["web", "backend", ...(mobile ? ["android", "ios"] : [])];
  const yaml = [
    `project:`,
    `  name: "${config.project}"`,
    `  platforms: [${platforms.join(", ")}]`,
    `  environments:`,
    `    live_urls: {public: "", admin: "", api: ""}`,
    `    staging_exists: false`,
    `    staging_urls: {public: "${localUrl}", admin: "${localUrl}/admin", api: "${localUrl}/api"}`,
    `sources:`,
    `  requirements: ["${path.join(runDir, "prd.md")}"]`,
    `  local_folder: "${path.join(runDir, "repo")}"`,
    `env_class: "E0"`,
    `allowed_hosts: ["${parsedUrl.host}", "127.0.0.1", "localhost", "10.0.2.2"]`,
    `fence_list: ["/api/debug", "/api/reset-prod"]`,
    `budget:`,
    `  max_parallel_testers: ${config.budget.max_parallel_testers}`,
    `run_mode: "${runMode}"`,
    "",
  ].join("\n");

  const projectYamlPath = path.join(qaDir, "project.yaml");
  fs.writeFileSync(projectYamlPath, yaml, "utf-8");
  return projectYamlPath;
}

export async function runTester(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
  loopNumber: number,
  feedback?: string,
): Promise<{ result: AgentRunResult; verdict: string }> {
  const buildPath = path.join(runDir, "build.json");
  const buildDoc = fs.existsSync(buildPath)
    ? (JSON.parse(fs.readFileSync(buildPath, "utf-8")) as { local_url?: string; commit?: string })
    : { local_url: "http://127.0.0.1:3000", commit: "HEAD" };

  const localUrl = buildDoc.local_url ?? "http://127.0.0.1:3000";
  const runMode = loopNumber === 0 ? "audit" : "retest";
  const projectYaml = writeQaProjectYaml(runDir, config, localUrl, runMode);
  const qaDir = path.join(runDir, "qa");
  const spec = buildTesterSpec(rootDir, runDir);

  const prompt = [
    `Run the bundled autotest module (modules/autotest/GUIDE.md) in run_mode=${runMode} using ${projectYaml}.`,
    runMode === "retest" ? `Scope file: ${path.join(qaDir, "scope.txt")}` : "",
    `Target local E0 URL: ${localUrl}. Write qa/merged.json and stop only when qa_stopgate.py passes.`,
    `UI MATCH (required every run): for every screen in ${path.join(runDir, "design", "screens.json")}, open its route in the Playwright browser (390px wide, and 1280px for web), save a screenshot to ${path.join(qaDir, "uimatch")}/<slug>-built.png, render the design reference ${path.join(runDir, "design")}/<screen.preview> next to it, and score the match 1-5 on layout, colours, type, radius and surfaces, spacing, signature element (also check dark mode once). Score below 3.5: add a finding to qa/merged.json (type "ui_mismatch", area "UI", severity medium or high, suspect_files = the web/ file for that screen, steps and expected/actual in words, the two screenshots as evidence) so the normal fix loop sends it to the frontend developer. Write ${path.join(qaDir, "uimatch.json")}: {"screens":[{"name","score","built":"uimatch/<slug>-built.png","reference":"<preview path>","findings":["<finding id if score<3.5>"],"notes":""}]}.`,
    feedback ? `Your previous attempt was incomplete. Fix this first:\n${feedback}` : "",
    String(readStack(runDir).layers?.mobile ?? "none") !== "none"
      ? `This product has a ${readStack(runDir).layers?.mobile} mobile app. Also follow ${path.join(rootDir, "references", "mobile-testing.md")} (Tester ladder) using build.json.mobile (apk, ios_app, web_url). Use the Playwright MCP for browser and web-build flows.`
      : "Use the Playwright MCP for every browser flow.",
  ].filter(Boolean).join("\n");

  const result = await invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_per_task,
    mockHandler: () => {
      try {
        const sc = JSON.parse(fs.readFileSync(path.join(runDir, "design", "screens.json"), "utf-8")).screens as Array<{ name: string }>;
        fs.mkdirSync(path.join(qaDir, "uimatch"), { recursive: true });
        const rows = sc.map((s) => {
          const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
          fs.writeFileSync(path.join(qaDir, "uimatch", `${slug}-built.png`), "mock", "utf-8");
          return { name: s.name, score: 4.4, built: `uimatch/${slug}-built.png`, reference: `design/preview/${slug}.html`, findings: [], notes: "mock" };
        });
        fs.writeFileSync(path.join(qaDir, "uimatch.json"), JSON.stringify({ screens: rows }, null, 2), "utf-8");
      } catch { /* no design in this run */ }
      const qaEvidenceDir = path.join(qaDir, "evidence", "F-ORD-001");
      fs.mkdirSync(qaEvidenceDir, { recursive: true });
      fs.writeFileSync(path.join(qaEvidenceDir, "note.txt"), "Screenshot/log evidence for F-ORD-001", "utf-8");

      const firstRunFindings = loopNumber === 0
        ? [
            {
              id: "F-ORD-001",
              run_id: "QA-20261221-01",
              title: "Paid filter shows pending orders",
              severity: "high",
              status: "confirmed",
              classification: "product_defect",
              type: "api",
              area: "ORD",
              role: "student",
              env_class: "E0",
              case_ids: ["ORD-STU-001"],
              where: { url: "/orders?status=paid", endpoint: "/api/orders?status=paid", file: "api/orders/list.ts" },
              suspect_files: ["api/orders/list.ts"],
              steps: ["Sign in as student", "Open /orders?status=paid", "Inspect returned orders"],
              expected: "Only orders with status=paid are returned",
              actual: "Endpoint ignored status query param and returned pending orders",
              evidence: [{ kind: "log", path: "evidence/F-ORD-001/note.txt" }],
              repro: { attempts: 2, passes: 2 },
              build: { commit: buildDoc.commit ?? "HEAD" },
              fix: "Filter Prisma query by req.query.status when provided",
              retest_status: "not_retested",
              regression: { test_path: "qa/regression/F-ORD-001.spec.ts" },
              ts: new Date().toISOString(),
            },
          ]
        : [
            {
              id: "F-ORD-001",
              run_id: "QA-20261221-02",
              title: "Paid filter shows pending orders",
              severity: "high",
              status: "confirmed",
              classification: "product_defect",
              type: "api",
              area: "ORD",
              role: "student",
              env_class: "E0",
              case_ids: ["ORD-STU-001"],
              where: { url: "/orders?status=paid", endpoint: "/api/orders?status=paid", file: "api/orders/list.ts" },
              suspect_files: ["api/orders/list.ts"],
              steps: ["Sign in as student", "Open /orders?status=paid", "Inspect returned orders"],
              expected: "Only orders with status=paid are returned",
              actual: "Only paid orders returned after fix",
              evidence: [{ kind: "log", path: "evidence/F-ORD-001/note.txt" }],
              repro: { attempts: 2, passes: 2 },
              build: { commit: buildDoc.commit ?? "HEAD" },
              fix: "Filter Prisma query by req.query.status when provided",
              retest_status: "confirmed_fixed",
              regression: { test_path: "qa/regression/F-ORD-001.spec.ts" },
              ts: new Date().toISOString(),
            },
          ];

      const merged = {
        merged_by: "abould-autotest",
        run_mode: runMode,
        verdict: loopNumber === 0 ? "NOT READY" : "READY",
        production_contacted: 0,
        findings: firstRunFindings,
        results: [
          {
            case_id: "AUTH-STU-001",
            priority: "P0",
            status: "pass",
            pass: 2,
            actual: "Student login succeeded and set session token",
            ts: new Date().toISOString(),
          },
          {
            case_id: "ORD-STU-001",
            priority: "P0",
            status: loopNumber === 0 ? "fail" : "pass",
            pass: loopNumber === 0 ? 1 : 2,
            actual: loopNumber === 0 ? "Pending order leaked in paid filter" : "Only paid orders returned",
            ts: new Date().toISOString(),
          },
        ],
      };

      fs.writeFileSync(path.join(qaDir, "merged.json"), JSON.stringify(merged, null, 2), "utf-8");
      fs.writeFileSync(
        path.join(qaDir, "decision-sheet.md"),
        `# Owner Decision Sheet\n\n- **Verdict**: ${merged.verdict}\n- **Production contacted**: 0\n- **P0 tested**: 100%\n- **Open Critical/High**: ${loopNumber === 0 ? 1 : 0}\n`,
        "utf-8",
      );

      return {
        ok: true,
        output: `Tester(${runMode}) finished with verdict ${merged.verdict}`,
        tokens: 2400,
        cost_usd: 0.02,
        duration_min: 0.04,
      };
    },
  });

  let verdict = "READY";
  const mergedPath = path.join(qaDir, "merged.json");
  if (fs.existsSync(mergedPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(mergedPath, "utf-8")) as {
        verdict?: string;
        findings?: Array<{ status?: string; severity?: string; retest_status?: string; classification?: string }>;
      };
      if (m.verdict) verdict = m.verdict;
      const openBlocking = (m.findings ?? []).filter(
        (f) =>
          f.status === "confirmed" &&
          (f.classification ?? "product_defect") === "product_defect" &&
          (f.severity === "critical" || f.severity === "high") &&
          f.retest_status !== "confirmed_fixed" &&
          f.retest_status !== "wontfix",
      );
      if (openBlocking.length > 0) verdict = "NOT READY";
    } catch {
      verdict = "NOT READY";
    }
  }

  return { result, verdict };
}
