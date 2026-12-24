import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { invokeAgent, loadPromptWithSafety } from "../agentRunner.ts";
import { detectStackFromRepo, formatStackSummary, type DetectedStack } from "../stack.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig } from "../types.ts";

export function resolveQaSkillPath(rootDir: string): string | null {
  const candidates = [
    path.join(rootDir, "modules", "autotest", "GUIDE.md"),
    path.resolve(rootDir, "..", "Abould-QA-Skill", "abould-autotest", "SKILL.md"),
    path.join(os.homedir(), ".claude", "skills", "abould-autotest", "SKILL.md"),
    path.join(os.homedir(), ".gemini", "config", "skills", "abould-autotest", "SKILL.md"),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function readStackJson(runDir: string): { layers?: Record<string, unknown> } {
  try {
    const p = path.join(runDir, "stack.json");
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf-8")) as { layers?: Record<string, unknown> };
  } catch {
    // ignore
  }
  return {};
}

export function buildTesterSpec(
  rootDir: string,
  runDir: string,
  config?: AutopilotConfig,
  detectedStack?: DetectedStack,
): AgentSpec {
  const qaDir = path.join(runDir, "qa");
  const stack = detectedStack ?? detectStackFromRepo(path.join(runDir, "repo"), config?.stack);
  const skillPath = resolveQaSkillPath(rootDir);
  const skillHint = skillPath ? `Skill reference: ${skillPath}` : "Skill: abould-autotest";

  const mcpServers = stack.hasWeb ? ["playwright"] : [];
  const allowedTools = ["Read", "Write", "Bash"];
  if (stack.hasWeb) allowedTools.push("PlaywrightMCP");

  const mobileGuidance = stack.hasMobile
    ? [
        `Mobile platforms detected (${stack.platforms.join(", ")}, framework: ${stack.mobileFramework}).`,
        stack.mobileFramework === "flutter"
          ? `Run \`flutter test\` / \`flutter build apk --debug\` and test on Android emulator (\`adb -s emulator-XXXX\`) or iOS simulator (\`xcrun simctl\`) per ${path.join(rootDir, "references", "mobile-testing.md")}.`
          : `Run Jest/Detox/Maestro mobile tests and verify Android/iOS emulator or simulator builds per ${path.join(rootDir, "references", "mobile-testing.md")}.`,
      ].join("\n")
    : "";

  const baseSystem = [
    "Run the `abould-autotest` module strictly against the local E0 build only.",
    skillHint,
    `Detected stack: ${formatStackSummary(stack)}.`,
    mobileGuidance,
    "Also verify industry reliability invariants (references/industry-engineering-playbook.md): tenant/IDOR isolation, state-machine bypass attempts, TOCTOU duplicate writes, bounded DTO payloads, and zero hardcoded mock UI data.",
    `Never touch production or call any host outside qa/project.yaml allowed_hosts.`,
    `Write merged findings to ${path.join(qaDir, "merged.json")}, regression tests to ${path.join(qaDir, "regression")}/, and owner decision sheet + report.`,
  ].filter(Boolean).join("\n");

  const safety = loadPromptWithSafety(rootDir, "safety_block.md");
  return {
    role: "tester",
    modelTier: "haiku",
    allowedTools,
    mcpServers,
    mcpOverrides: config?.mcp_servers,
    cwd: runDir,
    readPaths: [
      path.join(runDir, "prd.md"),
      path.join(runDir, "build.json"),
      path.join(runDir, "repo"),
    ],
    writePaths: [qaDir],
    systemPrompt: `${baseSystem}\n\n${safety}`,
  };
}

export function writeQaProjectYaml(
  runDir: string,
  config: AutopilotConfig,
  localUrl: string,
  runMode: "audit" | "retest",
  detectedStack?: DetectedStack,
): string {
  const qaDir = path.join(runDir, "qa");
  fs.mkdirSync(path.join(qaDir, "results"), { recursive: true });
  fs.mkdirSync(path.join(qaDir, "regression"), { recursive: true });

  const stack = detectedStack ?? detectStackFromRepo(path.join(runDir, "repo"), config.stack);
  const stackFile = readStackJson(runDir);
  const hasStackMobile = String(stackFile.layers?.mobile ?? "none") !== "none";
  const platforms = Array.from(new Set([
    ...stack.platforms,
    ...(hasStackMobile ? ["android", "ios"] : []),
  ]));

  const targetUrl = config.qa?.target_url || localUrl;
  const apiUrl = config.qa?.api_url || (targetUrl ? `${targetUrl.replace(/\/+$/, "")}/api` : "");

  const allowedHosts = new Set<string>();
  for (const rawUrl of [targetUrl, apiUrl]) {
    if (!rawUrl) continue;
    try {
      const u = new URL(rawUrl);
      allowedHosts.add(u.host);
      const port = u.port || (u.protocol === "https:" ? "443" : "80");
      allowedHosts.add(`127.0.0.1:${port}`);
      allowedHosts.add(`localhost:${port}`);
      if (stack.hasMobile || hasStackMobile) {
        allowedHosts.add(`10.0.2.2:${port}`);
      }
    } catch {
      // ignore invalid URL
    }
  }

  const lines = [
    `project:`,
    `  name: "${config.project}"`,
    `  platforms: [${platforms.join(", ")}]`,
    `  environments:`,
    `    live_urls: {public: "", admin: "", api: ""}`,
    `    staging_exists: false`,
    `    staging_urls: {public: "${stack.hasWeb ? targetUrl : ""}", admin: "${stack.hasWeb ? `${targetUrl.replace(/\/+$/, "")}/admin` : ""}", api: "${stack.hasBackend ? apiUrl : ""}"}`,
    `  builds:`,
    `    android: "${config.qa?.android_build ?? ""}"`,
    `    ios: "${config.qa?.ios_build ?? ""}"`,
    `    release_build_available: false`,
    `stack:`,
    `  languages: [${stack.languages.join(", ")}]`,
    `  frontend: [${stack.frontend.join(", ")}]`,
    `  mobile: [${stack.mobile.join(", ")}]`,
    `  backend: [${stack.backend.join(", ")}]`,
    `  databases: [${stack.databases.join(", ")}]`,
    `  orm: [${stack.orm.join(", ")}]`,
    `devices:`,
    `  emulator_id: "${config.qa?.emulator_id ?? ""}"`,
    `  simulator_id: "${config.qa?.simulator_id ?? ""}"`,
    `sources:`,
    `  requirements: ["${path.join(runDir, "prd.md")}"]`,
    `  local_folder: "${path.join(runDir, "repo")}"`,
    `env_class: "E0"`,
    `allowed_hosts: [${Array.from(allowedHosts).map((h) => `"${h}"`).join(", ")}]`,
    `fence_list: ["/api/debug", "/api/reset-prod"]`,
    `budget:`,
    `  max_parallel_testers: ${config.budget.max_parallel_testers}`,
    `run_mode: "${runMode}"`,
    "",
  ];

  const projectYamlPath = path.join(qaDir, "project.yaml");
  fs.writeFileSync(projectYamlPath, lines.join("\n"), "utf-8");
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
    : { local_url: config.qa?.target_url ?? "http://127.0.0.1:3000", commit: "HEAD" };

  const localUrl = config.qa?.target_url ?? buildDoc.local_url ?? "http://127.0.0.1:3000";
  const runMode = loopNumber === 0 ? "audit" : "retest";
  const detectedStack = detectStackFromRepo(path.join(runDir, "repo"), config.stack);
  const projectYaml = writeQaProjectYaml(runDir, config, localUrl, runMode, detectedStack);
  const qaDir = path.join(runDir, "qa");
  const spec = buildTesterSpec(rootDir, runDir, config, detectedStack);

  const targetLines = [
    detectedStack.hasWeb || detectedStack.hasBackend ? `Target local E0 URL: ${localUrl}.` : "",
    detectedStack.hasMobile
      ? `Target mobile stack (${detectedStack.mobileFramework}): android_build="${config.qa?.android_build ?? ""}", ios_build="${config.qa?.ios_build ?? ""}", emulator="${config.qa?.emulator_id ?? ""}", simulator="${config.qa?.simulator_id ?? ""}".`
      : "",
    config.qa?.test_cmd ? `Configured QA test command: ${config.qa.test_cmd}` : "",
  ].filter(Boolean);

  const prompt = [
    `Run abould-autotest in run_mode=${runMode} using ${projectYaml}.`,
    `Platforms: ${detectedStack.platforms.join(", ")}.`,
    ...targetLines,
    runMode === "retest" ? `Scope file: ${path.join(qaDir, "scope.txt")}` : "",
    `UI MATCH (abould-design 3.7+ bar, required when design/screens.json exists): screenshot every screen at 390px/1280px (light & dark) to ${path.join(qaDir, "uimatch")}/<slug>-built.png, evaluate against ${path.join(runDir, "design")}/<screen.preview> AND ${path.join(rootDir, "modules", "design", "references", "visual-rubric.md")} (H1–H12 hard fails + D1–D8 >= 3.7), and write ${path.join(qaDir, "uimatch.json")} (raise an F-UI-* finding if < 3.7 or any H1–H12 hard fail occurs).`,
    feedback ? `Fix previous QA gate feedback:\n${feedback}` : "",
    `Write qa/merged.json and stop only when qa_stopgate.py passes.`,
  ].filter(Boolean).join("\n");

  const result = await invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_per_task,
    mockHandler: () => {
      try {
        const screensPath = path.join(runDir, "design", "screens.json");
        if (fs.existsSync(screensPath)) {
          const sc = (JSON.parse(fs.readFileSync(screensPath, "utf-8")).screens ?? []) as Array<{ name: string }>;
          fs.mkdirSync(path.join(qaDir, "uimatch"), { recursive: true });
          const rows = sc.map((s) => {
            const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
            fs.writeFileSync(path.join(qaDir, "uimatch", `${slug}-built.png`), "mock", "utf-8");
            return { name: s.name, score: 4.4, built: `uimatch/${slug}-built.png`, reference: `design/preview/${slug}.html`, findings: [], notes: "mock" };
          });
          fs.writeFileSync(path.join(qaDir, "uimatch.json"), JSON.stringify({ screens: rows }, null, 2), "utf-8");
        }
      } catch {
        // ignore if no screens
      }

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

  let verdict = result.ok ? "READY" : "NOT READY";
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
