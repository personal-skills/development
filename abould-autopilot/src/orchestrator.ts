import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runArchitect } from "./agents/architect.ts";
import { resolveBrand, runColourOptions, runDesigner } from "./agents/designer.ts";
import { runDevTask } from "./agents/dev.ts";
import { runIntegrator, triageUnclearBug } from "./agents/integrator.ts";
import { runPlanner } from "./agents/planner.ts";
import { dispatchNotification } from "./agents/reporter.ts";
import { runRequirementsLister, runStackSelector } from "./agents/stack.ts";
import { runTester } from "./agents/tester.ts";
import { checkBudgetAndStop, recordSpend } from "./budget.ts";
import { loadConfig } from "./config.ts";
import { designAskText, needsDesignAsk, resolveChoice } from "./designChoices.ts";
import { computeMetrics, EventLogger } from "./events.ts";
import { appendLedgerEntry } from "./ledger.ts";
import { buildFixTasksFromBugs, TaskQueue } from "./queue.ts";
import { detectStackFromRepo, formatStackSummary, regressionCommandFor, selectTemplateForStack } from "./stack.ts";
import { createInitialState, formatRunId, loadState, normalizePrdWithReqIds, saveState, setStage } from "./state.ts";
import { renderTaskCard } from "./taskCard.ts";
import type { AutopilotConfig, BugRecord, DevOwner, GateResult, PlatformKind, RunState, StackConfig } from "./types.ts";
import { createAgentWorktrees, getHeadCommit } from "./worktrees.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "..");

function runPythonGate(scriptName: string, args: string[]): { exitCode: number; result: GateResult | null; raw: string } {
  const scriptPath = path.join(REPO_ROOT, "gates", scriptName);
  try {
    const out = execFileSync("python3", [scriptPath, ...args], {
      cwd: REPO_ROOT,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { exitCode: 0, result: JSON.parse(out) as GateResult, raw: out };
  } catch (err) {
    const execErr = err as { status?: number; stdout?: string; stderr?: string; message?: string };
    const stdout = String(execErr.stdout ?? "");
    let parsed: GateResult | null = null;
    try {
      parsed = JSON.parse(stdout) as GateResult;
    } catch {
      parsed = null;
    }
    return {
      exitCode: execErr.status ?? 1,
      result: parsed,
      raw: stdout || String(execErr.stderr ?? execErr.message ?? ""),
    };
  }
}

function runTextGate(scriptName: string, args: string[]): { exitCode: number; raw: string } {
  const scriptPath = path.join(REPO_ROOT, "gates", scriptName);
  try {
    const out = execFileSync("python3", ["-I", scriptPath, ...args], {
      cwd: REPO_ROOT,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { exitCode: 0, raw: out };
  } catch (err) {
    const execErr = err as { status?: number; stdout?: string; stderr?: string; message?: string };
    return {
      exitCode: execErr.status ?? 1,
      raw: String(execErr.stdout ?? "") || String(execErr.stderr ?? execErr.message ?? ""),
    };
  }
}

function resolveEnvFile(runDir: string, config: AutopilotConfig): string {
  if (config.env_file) {
    return config.env_file.startsWith("~/")
      ? path.join(process.env.HOME ?? "", config.env_file.slice(2))
      : path.resolve(config.env_file);
  }
  const candidates = [path.join(runDir, "repo", ".env"), path.resolve(".env")];
  return candidates.find((c) => fs.existsSync(c)) ?? path.resolve(".env");
}

function stackAskText(runDir: string): string {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(runDir, "stack.json"), "utf-8")) as {
      shape?: string;
      layers?: Record<string, string>;
      reasons?: Record<string, string>;
    };
    const rows = Object.entries(s.layers ?? {})
      .filter(([, v]) => v && v !== "none")
      .map(([k, v]) => `- **${k}**: ${v}${s.reasons?.[k] ? ` (${s.reasons[k]})` : ""}`);
    return `## Chosen stack (shape ${s.shape ?? "?"})\n${rows.join("\n")}\n\nTo override a layer before building, create \`stack-override.json\` in the run folder.`;
  } catch {
    return "";
  }
}

function readPrdText(prdAbs: string): string {
  const ext = path.extname(prdAbs).toLowerCase();
  try {
    if (ext === ".pdf") {
      return execFileSync("pdftotext", ["-layout", prdAbs, "-"], { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
    }
    if ([".docx", ".doc", ".rtf", ".odt"].includes(ext)) {
      return execFileSync("pandoc", [prdAbs, "-t", "gfm"], { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
    }
  } catch (err) {
    throw new Error(
      `Could not convert ${prdAbs} to text (${ext}). Install ${ext === ".pdf" ? "poppler (pdftotext)" : "pandoc"} or pass a .md PRD. ${err instanceof Error ? err.message : ""}`,
    );
  }
  return fs.readFileSync(prdAbs, "utf-8");
}

export interface OrchestratorOptions {
  configPath?: string;
  prdPath?: string;
  resumeDir?: string;
  runsBaseDir?: string;
  autoApprove?: boolean;
  pollIntervalMs?: number;
  executionMode?: AutopilotConfig["execution_mode"];
  stack?: StackConfig;
}

async function waitForPlanApproval(
  runDir: string,
  state: RunState,
  config: AutopilotConfig,
  events: EventLogger,
  autoApproveNow: boolean,
  pollMs: number,
): Promise<boolean> {
  if (!config.human_checkpoints.includes("plan") || autoApproveNow) {
    state.awaiting_human = null;
    saveState(runDir, state);
    events.emit("human_ok", { what: "plan_approval", mode: "auto" });
    return true;
  }

  const demoAutoMin = config.demo_mode?.enabled ? Number(config.demo_mode.auto_approve_plan_after_min ?? 15) : 0;
  const approveFile = path.join(runDir, "APPROVED");
  const deadline = demoAutoMin > 0 ? Date.now() + demoAutoMin * 60_000 : Number.POSITIVE_INFINITY;

  while (Date.now() < deadline) {
    if (!checkBudgetAndStop(runDir, state, config.budget).ok) {
      return false;
    }
    if (fs.existsSync(approveFile)) {
      state.awaiting_human = null;
      saveState(runDir, state);
      events.emit("human_ok", { what: "plan_approval", mode: "human" });
      return true;
    }
    const fresh = loadState(runDir);
    if (fresh.awaiting_human === null) {
      state.awaiting_human = null;
      events.emit("human_ok", { what: "plan_approval", mode: "board" });
      return true;
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }

  state.awaiting_human = null;
  saveState(runDir, state);
  events.emit("human_ok", { what: "plan_approval", mode: "demo_timeout" });
  return true;
}

async function executeTaskQueue(
  runDir: string,
  state: RunState,
  config: AutopilotConfig,
  events: EventLogger,
  queue: TaskQueue,
  worktrees: Record<DevOwner, string>,
  designReadyFn: () => boolean,
  bugsById: Map<string, BugRecord>,
): Promise<{ ok: boolean; reason?: string }> {
  const owners: DevOwner[] = (["frontend", "backend", "data"] as DevOwner[]).slice(
    0,
    Math.max(1, config.budget.max_parallel_dev_agents),
  );
  const baseCommits: Record<DevOwner, string> = {
    frontend: getHeadCommit(worktrees.frontend),
    backend: getHeadCommit(worktrees.backend),
    data: getHeadCommit(worktrees.data),
  };

  const activePromises = new Map<DevOwner, Promise<void>>();

  const runOneOwnerLoop = async (owner: DevOwner) => {
    while (true) {
      const budgetCheck = checkBudgetAndStop(runDir, state, config.budget);
      if (!budgetCheck.ok) return;

      const task = queue.nextReadyForOwner(owner, designReadyFn());
      if (!task) return;

      queue.setStatus(task.id, "in_progress");
      state.tasks[task.id] = "in_progress";
      state.agents[owner] = { status: "busy", task: task.id };
      saveState(runDir, state);
      events.emit("agent_start", { agent: owner, task: task.id, title: task.title });

      const bug = task.bug_id ? bugsById.get(task.bug_id) : undefined;
      const cardPath = renderTaskCard(runDir, task, bug);
      const baseSha = baseCommits[owner];
      let gateFeedback: string | undefined;
      let passed = false;

      for (let attempt = 1; attempt <= 3; attempt++) {
        const bCheck = checkBudgetAndStop(runDir, state, config.budget);
        if (!bCheck.ok) break;

        state.task_attempts = state.task_attempts ?? {};
        state.task_attempts[task.id] = attempt;

        const devRes = await runDevTask(REPO_ROOT, runDir, worktrees[owner], config, task, cardPath, gateFeedback);
        recordSpend(state, devRes.tokens, devRes.cost_usd, devRes.duration_min);
        saveState(runDir, state);

        const reportPath = path.join(runDir, "tasks", task.id, "report.json");
        const gateOutPath = path.join(runDir, "tasks", task.id, "gate.json");
        const gateArgs = [
          "--task", task.id,
          "--tasks", path.join(runDir, "tasks.json"),
          "--report", reportPath,
          "--worktree", worktrees[owner],
          "--base-commit", baseSha,
          "--out", gateOutPath,
        ];
        if (task.regression_test && config.execution_mode !== "mock") {
          const detectedStack = detectStackFromRepo(path.join(runDir, "repo"), config.stack);
          gateArgs.push("--regression-test", regressionCommandFor(task.regression_test, detectedStack));
        }

        const gateRun = runPythonGate("gate_task.py", gateArgs);
        events.emit("gate", {
          gate: "task",
          target: task.id,
          owner,
          attempt,
          pass: gateRun.exitCode === 0,
          feedback: gateRun.result?.feedback ?? "",
        });

        if (gateRun.exitCode === 0) {
          passed = true;
          baseCommits[owner] = getHeadCommit(worktrees[owner]);
          const diffStats = (gateRun.result as unknown as { diff_stats?: { reuse_pct?: number } })?.diff_stats;
          const reusePct = Number(diffStats?.reuse_pct ?? 100);
          events.emit("agent_done", {
            agent: owner,
            task: task.id,
            tokens: devRes.tokens,
            usd: devRes.cost_usd,
            min: devRes.duration_min,
            reuse_pct: reusePct,
          });
          appendLedgerEntry({
            run_id: state.run,
            started: state.started_at,
            project: state.project,
            adapter: config.execution_mode,
            stage: state.stage,
            agent: owner,
            task: task.id,
            cost_usd: devRes.cost_usd,
            turns: attempt,
            agent_min: devRes.duration_min,
            tokens: devRes.tokens,
            reuse_pct: reusePct,
            tests: "pass",
            level: config.level ?? "full",
            model: "sonnet",
          });
          break;
        }
        gateFeedback = gateRun.result?.feedback ?? gateRun.raw;
      }

      if (passed) {
        queue.setStatus(task.id, "done");
        state.tasks[task.id] = "done";
        if (bug) {
          bug.status = "fixed";
          fs.writeFileSync(path.join(runDir, "bugs", `${bug.id}.json`), JSON.stringify(bug, null, 2), "utf-8");
          events.emit("bug_fixed", { id: bug.id, owner, finding: bug.finding });
        }
      } else {
        queue.setStatus(task.id, "parked");
        state.tasks[task.id] = "parked";
        const stuckEv = events.emit("stuck", { id: task.id, owner, loops: 3, feedback: gateFeedback ?? "gate failed" });
        dispatchNotification(runDir, config, stuckEv);
      }

      state.agents[owner] = { status: "idle", task: null };
      queue.save(path.join(runDir, "tasks.json"));
      saveState(runDir, state);
    }
  };

  while (!queue.isAllFinished()) {
    const budgetCheck = checkBudgetAndStop(runDir, state, config.budget);
    if (!budgetCheck.ok) {
      return { ok: false, reason: budgetCheck.reason };
    }

    let launched = false;
    for (const owner of owners) {
      if (!activePromises.has(owner) && queue.nextReadyForOwner(owner, designReadyFn())) {
        launched = true;
        const p = runOneOwnerLoop(owner).finally(() => {
          activePromises.delete(owner);
        });
        activePromises.set(owner, p);
      }
    }

    if (activePromises.size === 0 && !launched) {
      break;
    }
    await Promise.race(activePromises.values());
  }

  await Promise.all(activePromises.values());
  return { ok: true };
}

export async function runAutopilot(opts: OrchestratorOptions): Promise<{ runDir: string; state: RunState }> {
  const pollMs = opts.pollIntervalMs ?? 250;
  let runDir: string;
  let config: AutopilotConfig;
  let state: RunState;
  let events: EventLogger;

  if (opts.resumeDir) {
    runDir = path.resolve(opts.resumeDir);
    config = loadConfig(path.join(runDir, "autopilot.yaml"));
    state = loadState(runDir);
    events = new EventLogger(runDir);
    events.emit("resume", { stage: state.stage, loop: state.loop });
  } else {
    if (!opts.configPath) throw new Error("Either --config or --resume is required");
    config = loadConfig(opts.configPath, {
      ...(opts.prdPath ? { prd_path: opts.prdPath } : {}),
      ...(opts.executionMode ? { execution_mode: opts.executionMode } : {}),
      ...(opts.stack ? { stack: opts.stack } : {}),
    });

    const missingKeys = (config.required_env_keys ?? []).filter((k) => !process.env[k]);
    if (missingKeys.length > 0 && config.execution_mode !== "mock") {
      throw new Error(`Missing required environment keys (set in shell before starting): ${missingKeys.join(", ")}`);
    }

    const runId = formatRunId(config.project);
    const baseRuns = opts.runsBaseDir ? path.resolve(opts.runsBaseDir) : path.join(REPO_ROOT, "runs");
    runDir = path.join(baseRuns, runId);
    fs.mkdirSync(runDir, { recursive: true });
    let cfgCopy = fs.readFileSync(path.resolve(opts.configPath), "utf-8");
    if (opts.executionMode) {
      cfgCopy = /^execution_mode:/m.test(cfgCopy)
        ? cfgCopy.replace(/^execution_mode:.*$/m, `execution_mode: ${opts.executionMode}`)
        : `${cfgCopy.trimEnd()}\nexecution_mode: ${opts.executionMode}\n`;
    }
    fs.writeFileSync(path.join(runDir, "autopilot.yaml"), cfgCopy, "utf-8");

    const prdAbs = path.resolve(config.prd_path);
    if (!fs.existsSync(prdAbs)) throw new Error(`PRD file not found: ${prdAbs}`);
    const normalized = normalizePrdWithReqIds(readPrdText(prdAbs));
    fs.writeFileSync(path.join(runDir, "prd.md"), normalized.text, "utf-8");

    state = createInitialState(runId, config.project);
    if (config.stack) state.stack = config.stack;
    events = new EventLogger(runDir);
    events.emit("stage", {
      stage: "INTAKE",
      reqs: normalized.reqIds.length,
      mode: config.execution_mode,
      stack: formatStackSummary(config.stack),
      missing_env_keys: missingKeys,
    });
    setStage(runDir, state, "PLAN");
  }

  const blockers: string[] = [];
  const halt = (reason: string, targetStage: "STOPPED" | "FAILED" = "STOPPED") => {
    state.blocked = reason;
    setStage(runDir, state, targetStage);
    events.emit("halted", { stage: targetStage, reason });
    return { runDir, state };
  };
  const releaseWithBlockers = (reason: string) => {
    blockers.push(reason);
    state.verdict = "READY WITH CONDITIONS";
    setStage(runDir, state, "RELEASE");
  };

  // Stage: PLAN
  if (state.stage === "PLAN") {
    const bCheck = checkBudgetAndStop(runDir, state, config.budget);
    if (!bCheck.ok) return halt(bCheck.reason ?? "stopped");

    events.emit("stage", { stage: "PLAN" });
    state.agents.planner = { status: "busy", task: "plan" };
    saveState(runDir, state);

    let feedback: string | undefined;
    let planOk = false;
    let taskCount = 0;

    for (let round = 1; round <= 3; round++) {
      const pRes = await runPlanner(REPO_ROOT, runDir, config, feedback);
      recordSpend(state, pRes.tokens, pRes.cost_usd, pRes.duration_min);
      const gateRun = runPythonGate("gate_plan.py", [
        "--prd", path.join(runDir, "prd.md"),
        "--tasks", path.join(runDir, "tasks.json"),
        "--plan", path.join(runDir, "plan.md"),
        "--out", path.join(runDir, "plan_gate.json"),
      ]);
      taskCount = Number((gateRun.result as unknown as { tasks?: number })?.tasks ?? 0);
      events.emit("gate", { gate: "plan", round, pass: gateRun.exitCode === 0, tasks: taskCount });
      if (gateRun.exitCode === 0) {
        planOk = true;
        break;
      }
      feedback = gateRun.result?.feedback ?? gateRun.raw;
    }

    state.agents.planner = { status: planOk ? "done" : "failed", task: null };
    if (!planOk) {
      return halt(`Plan gate failed after 3 attempts: ${feedback}`, "FAILED");
    }

    const q = TaskQueue.fromFile(path.join(runDir, "tasks.json"));
    for (const t of q.all()) state.tasks[t.id] = t.status;
    setStage(runDir, state, "STACK");
  }

  // Stage: STACK
  if (state.stage === "STACK") {
    const bCheck = checkBudgetAndStop(runDir, state, config.budget);
    if (!bCheck.ok) return halt(bCheck.reason ?? "stopped");

    events.emit("stage", { stage: "STACK" });
    let feedback: string | undefined;
    let stackOk = false;
    for (let round = 1; round <= 3; round++) {
      const sRes = await runStackSelector(REPO_ROOT, runDir, config, feedback);
      recordSpend(state, sRes.tokens, sRes.cost_usd, sRes.duration_min);
      const g = runTextGate("gate_stack.py", [path.join(runDir, "stack.json")]);
      events.emit("gate", { gate: "stack", round, pass: g.exitCode === 0 });
      if (g.exitCode === 0) {
        stackOk = true;
        break;
      }
      feedback = g.raw || sRes.error;
    }
    if (!stackOk) {
      return halt(`Stack stage failed after 3 attempts: ${feedback}`, "FAILED");
    }
    setStage(runDir, state, "REQUIREMENTS");
  }

  // Stage: REQUIREMENTS
  if (state.stage === "REQUIREMENTS") {
    const bCheck = checkBudgetAndStop(runDir, state, config.budget);
    if (!bCheck.ok) return halt(bCheck.reason ?? "stopped");

    events.emit("stage", { stage: "REQUIREMENTS" });
    const reqPath = path.join(runDir, "requirements.json");
    if (!fs.existsSync(reqPath)) {
      const rRes = await runRequirementsLister(REPO_ROOT, runDir, config);
      recordSpend(state, rRes.tokens, rRes.cost_usd, rRes.duration_min);
    }

    const askDesign = needsDesignAsk(config, runDir) && !config.design_dir;
    if (askDesign && !fs.existsSync(path.join(runDir, "design", "colour-options.json"))) {
      const cRes = await runColourOptions(REPO_ROOT, runDir, config);
      recordSpend(state, cRes.tokens, cRes.cost_usd, cRes.duration_min);
    }

    const envFile = resolveEnvFile(runDir, config);
    let check = runTextGate("check_requirements.py", [reqPath, "--env", envFile]);
    const readMissing = (): string[] => {
      try {
        return JSON.parse(fs.readFileSync(path.join(runDir, "requirements-status.json"), "utf-8")).missing ?? [];
      } catch {
        return [];
      }
    };

    if ((check.exitCode === 10 || askDesign) && config.execution_mode !== "mock" && !opts.autoApprove) {
      const doneFile = path.join(runDir, "REQUIREMENTS_DONE");
      state.awaiting_human = "requirements";
      saveState(runDir, state);
      fs.writeFileSync(
        path.join(runDir, "requirements-ask.md"),
        `# Needed before the build continues\n\n${stackAskText(runDir)}\n${askDesign ? designAskText(config, runDir) : ""}\n## Keys and accounts\n${check.exitCode === 10 ? check.raw : "No keys are missing."}\n\nPut keys in ${envFile} (never in chat), then create ${doneFile}. Anything still missing is mocked and flagged.\n`,
        "utf-8",
      );
      const waitEv = events.emit("human_wait", {
        what: "requirements",
        missing: readMissing(),
        env_file: envFile,
        done_file: "REQUIREMENTS_DONE",
      });
      dispatchNotification(runDir, config, waitEv);
      const deadline = config.ask_timeout_min ? Date.now() + config.ask_timeout_min * 60_000 : Number.POSITIVE_INFINITY;
      while (!fs.existsSync(doneFile)) {
        if (Date.now() > deadline) {
          fs.appendFileSync(path.join(runDir, "assumptions.md"), `\n\n## The planned ask was not answered in ${config.ask_timeout_min} min\nContinued with automatic design and mocked keys.\n`, "utf-8");
          break;
        }
        if (!checkBudgetAndStop(runDir, state, config.budget).ok) return halt("Stopped while waiting for requirements");
        const fresh = loadState(runDir);
        if (fresh.awaiting_human === null) break;
        await new Promise((r) => setTimeout(r, pollMs));
      }
      const ovPath = path.join(runDir, "stack-override.json");
      if (fs.existsSync(ovPath)) {
        try {
          config.stack_override = { ...(config.stack_override ?? {}), ...JSON.parse(fs.readFileSync(ovPath, "utf-8")) };
          for (let round = 1; round <= 2; round++) {
            const sRes = await runStackSelector(REPO_ROOT, runDir, config, `Keep owner overrides: ${JSON.stringify(config.stack_override)}`);
            recordSpend(state, sRes.tokens, sRes.cost_usd, sRes.duration_min);
            if (runTextGate("gate_stack.py", [path.join(runDir, "stack.json")]).exitCode === 0) break;
          }
          fs.rmSync(reqPath, { force: true });
          const rRes = await runRequirementsLister(REPO_ROOT, runDir, config);
          recordSpend(state, rRes.tokens, rRes.cost_usd, rRes.duration_min);
        } catch (e) {
          fs.appendFileSync(path.join(runDir, "assumptions.md"), `\n\n## stack-override.json could not be used: ${(e as Error).message}\n`, "utf-8");
        }
      }
      check = runTextGate("check_requirements.py", [reqPath, "--env", envFile]);
    }

    resolveChoice(config, runDir);
    const mocked = check.exitCode === 0 ? [] : readMissing();
    const wasAsked = state.awaiting_human === "requirements";
    state.awaiting_human = null;
    (state as unknown as Record<string, unknown>).mocked_services = mocked;
    saveState(runDir, state);
    if (wasAsked) events.emit("human_ok", { what: "requirements", mocked });
    if (mocked.length > 0) {
      fs.appendFileSync(path.join(runDir, "assumptions.md"), `\n\n## Not live yet (mocked, key missing)\n${mocked.map((m) => `- ${m}`).join("\n")}\n`, "utf-8");
    }

    if (config.human_checkpoints.includes("plan")) {
      state.awaiting_human = "plan_approval";
      const waitEv = events.emit("human_wait", { what: "plan_approval", tasks: Object.keys(state.tasks).length });
      dispatchNotification(runDir, config, waitEv);
    }
    setStage(runDir, state, "APPROVE");
  }

  // Stage: APPROVE
  if (state.stage === "APPROVE") {
    const approved = await waitForPlanApproval(
      runDir,
      state,
      config,
      events,
      Boolean(opts.autoApprove),
      pollMs,
    );
    if (!approved) {
      return halt("Stopped while waiting for plan approval");
    }
    setStage(runDir, state, "DESIGN_CONTRACT");
  }

  const designReadyFn = () =>
    fs.existsSync(path.join(runDir, "design", "handoff.md")) &&
    fs.existsSync(path.join(runDir, "design", "tokens.json"));

  // Stage: DESIGN || CONTRACT (runs Designer + Architect in parallel)
  if (state.stage === "DESIGN_CONTRACT") {
    const bCheck = checkBudgetAndStop(runDir, state, config.budget);
    if (!bCheck.ok) return halt(bCheck.reason ?? "stopped");

    events.emit("stage", { stage: "DESIGN_CONTRACT" });
    const refDir = path.join(runDir, "design", "reference");
    const videoExts = [".mp4", ".mov", ".webm"];
    const refVideos: string[] = [];
    for (const scanDir of [runDir, refDir]) {
      if (!fs.existsSync(scanDir)) continue;
      for (const entry of fs.readdirSync(scanDir)) {
        if (videoExts.includes(path.extname(entry).toLowerCase())) {
          refVideos.push(path.join(scanDir, entry));
        }
      }
    }
    if (refVideos.length > 0 && !fs.existsSync(path.join(refDir, "frames.json"))) {
      const vf = runTextGate("extract_video_frames.py", ["--video", refVideos[0], "--out", refDir, "--fps", "0.8", "--max-frames", "12"]);
      events.emit("gate", { gate: "video_frames", pass: vf.exitCode === 0 });
    }
    state.agents.designer = { status: "busy", task: "abould-design" };
    state.agents.architect = { status: "busy", task: "contracts" };
    saveState(runDir, state);

    const designPromise = (async () => {
      let dFeedback: string | undefined;
      let last: Awaited<ReturnType<typeof runDesigner>> | undefined;
      let designUsd = 0;
      const maxDesignUsd = config.budget.max_usd_design ?? 12;
      for (let attempt = 1; attempt <= 3; attempt++) {
        last = await runDesigner(REPO_ROOT, runDir, config, dFeedback);
        recordSpend(state, last.tokens, last.cost_usd, last.duration_min);
        designUsd += last.cost_usd;
        const brand = resolveBrand(config, runDir);
        const dg = runPythonGate("gate_design.py", [
          "--run", runDir,
          "--brand", JSON.stringify(brand),
          ...(config.single_palette ? ["--single-palette"] : []),
        ]);
        events.emit("gate", { gate: "design", attempt, pass: dg.exitCode === 0 });
        if (dg.exitCode === 0) {
          state.agents.designer = { status: "done", task: null };
          events.emit("agent_done", { agent: "designer", task: "abould-design", tokens: last.tokens, usd: last.cost_usd });
          saveState(runDir, state);
          return { ...last, ok: true };
        }
        dFeedback = dg.result?.feedback ?? dg.raw ?? last.error;
        if (designUsd >= maxDesignUsd) {
          fs.appendFileSync(path.join(runDir, "assumptions.md"), `\n\n## Design cap reached ($${designUsd.toFixed(2)} of $${maxDesignUsd})\n`, "utf-8");
          break;
        }
      }
      state.agents.designer = { status: "failed", task: null };
      fs.appendFileSync(path.join(runDir, "assumptions.md"), `\n\n## Design gate not fully passed\n${dFeedback ?? ""}\n`, "utf-8");
      saveState(runDir, state);
      return { ...(last as NonNullable<typeof last>), ok: designReadyFn() };
    })();

    const contractPromise = (async () => {
      const schemaSelection = selectTemplateForStack(REPO_ROOT, config.stack);
      let cFeedback: string | undefined;
      for (let attempt = 1; attempt <= 3; attempt++) {
        const aRes = await runArchitect(REPO_ROOT, runDir, config, cFeedback);
        recordSpend(state, aRes.tokens, aRes.cost_usd, aRes.duration_min);
        const schemaCandidate = path.join(runDir, "contracts", schemaSelection.schemaFile);
        const gateRun = runPythonGate("gate_contract.py", [
          "--openapi", path.join(runDir, "contracts", "openapi.yaml"),
          "--tasks", path.join(runDir, "tasks.json"),
          "--schema", schemaCandidate,
          "--out", path.join(runDir, "contract_gate.json"),
        ]);
        events.emit("gate", { gate: "contract", attempt, pass: gateRun.exitCode === 0 });
        if (gateRun.exitCode === 0) {
          state.agents.architect = { status: "done", task: null };
          events.emit("agent_done", { agent: "architect", task: "contracts", tokens: aRes.tokens, usd: aRes.cost_usd });
          saveState(runDir, state);
          return true;
        }
        cFeedback = gateRun.result?.feedback ?? gateRun.raw;
      }
      state.agents.architect = { status: "failed", task: null };
      saveState(runDir, state);
      return false;
    })();

    const [dRes, contractOk] = await Promise.all([designPromise, contractPromise]);
    if (!dRes.ok || !contractOk) {
      return halt("Design or Contract stage failed", "FAILED");
    }
    setStage(runDir, state, "BUILD");
  }

  const repoDir = path.join(runDir, "repo");
  const worktrees = createAgentWorktrees(runDir, repoDir);

  // Stage: BUILD
  if (state.stage === "BUILD") {
    events.emit("stage", { stage: "BUILD" });
    const queue = TaskQueue.fromFile(path.join(runDir, "tasks.json"));
    const buildRes = await executeTaskQueue(
      runDir,
      state,
      config,
      events,
      queue,
      worktrees,
      designReadyFn,
      new Map(),
    );
    if (!buildRes.ok) {
      return halt(buildRes.reason ?? "Build halted");
    }
    const left = queue.all().filter((t) => t.status === "queued");
    for (const t of left) {
      queue.setStatus(t.id, "blocked");
      state.tasks[t.id] = "blocked";
      blockers.push(`Task ${t.id} not built: blocked on upstream parked task`);
    }
    if (left.length > 0) {
      queue.save(path.join(runDir, "tasks.json"));
      saveState(runDir, state);
    }
    setStage(runDir, state, "INTEGRATE");
  }

  // Loop: INTEGRATE -> TEST -> (FIX -> INTEGRATE -> TEST)* -> RELEASE
  while (state.stage === "INTEGRATE" || state.stage === "TEST" || state.stage === "FIX") {
    const bCheck = checkBudgetAndStop(runDir, state, config.budget);
    if (!bCheck.ok) return halt(bCheck.reason ?? "stopped");

    if (state.stage === "INTEGRATE") {
      events.emit("stage", { stage: "INTEGRATE", loop: state.loop });
      state.agents.integrator = { status: "busy", task: "merge+review" };
      saveState(runDir, state);

      if (fs.existsSync(path.join(repoDir, ".git"))) {
        runTextGate("checkpoint_stage.py", ["tag", "--repo", repoDir, "--run", state.run, "--stage", `integrate-${state.loop}`]);
      }

      const intRes = await runIntegrator(REPO_ROOT, runDir, config);
      recordSpend(state, intRes.tokens, intRes.cost_usd, intRes.duration_min);
      if (!intRes.ok) {
        state.agents.integrator = { status: "failed", task: null };
        saveState(runDir, state);
        return halt(intRes.error ?? "Integration merge conflict", "FAILED");
      }

      const buildGate = runPythonGate("gate_build.py", [
        "--repo", repoDir,
        "--review", path.join(runDir, "review.json"),
        "--build", path.join(runDir, "build.json"),
        "--out", path.join(runDir, "build_gate.json"),
      ]);
      events.emit("gate", { gate: "build", pass: buildGate.exitCode === 0 });
      state.agents.integrator = { status: buildGate.exitCode === 0 ? "done" : "failed", task: null };
      if (buildGate.exitCode !== 0) {
        return halt(`Build gate failed: ${buildGate.result?.feedback ?? buildGate.raw}`, "FAILED");
      }
      if (config.execution_mode !== "mock") {
        const nt = runTextGate("check_native_tools.py", ["--repo", repoDir, "--strict"]);
        try {
          fs.writeFileSync(path.join(runDir, "native_tools.json"), nt.raw, "utf-8");
        } catch {
          // non-fatal telemetry write
        }
        events.emit("gate", { gate: "native_tools", pass: nt.exitCode === 0 });
        if (nt.exitCode !== 0) {
          return halt(`Native static/security checks failed: ${nt.raw.slice(-300)}`, "FAILED");
        }

        const hqArgs = ["--repo", repoDir];
        try {
          const buildPath = path.join(runDir, "build.json");
          if (fs.existsSync(buildPath)) {
            const bdoc = JSON.parse(fs.readFileSync(buildPath, "utf-8")) as { health_url?: string; base_url?: string };
            const rawUrl = bdoc.base_url || bdoc.health_url || "";
            if (rawUrl) {
              const u = new URL(rawUrl);
              hqArgs.push("--base-url", u.origin, "--strict");
            }
          }
        } catch {
          // non-fatal build.json parse
        }
        const hq = runTextGate("check_heavy_qa.py", hqArgs);
        try {
          fs.writeFileSync(path.join(runDir, "heavy_qa.json"), hq.raw, "utf-8");
        } catch {
          // non-fatal telemetry write
        }
        events.emit("gate", { gate: "heavy_qa", pass: hq.exitCode === 0 });
        if (hq.exitCode !== 0) {
          return halt(`Heavy QA gate failed: ${hq.raw.slice(-300)}`, "FAILED");
        }
      }
      setStage(runDir, state, "TEST");
    }

    if (state.stage === "TEST") {
      events.emit("stage", { stage: "TEST", loop: state.loop });
      state.agents.tester = { status: "busy", task: state.loop === 0 ? "full-qa" : "retest" };
      saveState(runDir, state);

      let { result: testRes, verdict } = await runTester(REPO_ROOT, runDir, config, state.loop);
      recordSpend(state, testRes.tokens, testRes.cost_usd, testRes.duration_min);
      if (fs.existsSync(path.join(runDir, "design", "screens.json"))) {
        const umArgs = ["--run", runDir];
        if (config.execution_mode !== "mock") {
          umArgs.push("--strict-images");
          if (fs.existsSync(path.join(runDir, "design", "reference", "frames.json"))) {
            umArgs.push("--min-similarity", "0.55");
          }
        }
        const um = runPythonGate("check_uimatch.py", umArgs);
        events.emit("gate", { gate: "uimatch", pass: um.exitCode === 0 });
        if (um.exitCode !== 0) {
          const again = await runTester(REPO_ROOT, runDir, config, state.loop, um.result?.feedback ?? um.raw);
          recordSpend(state, again.result.tokens, again.result.cost_usd, again.result.duration_min);
          testRes = again.result;
          verdict = again.verdict;
        }
      }
      state.agents.tester = { status: testRes.ok ? "done" : "failed", task: null };
      state.verdict = verdict;
      events.emit("agent_done", { agent: "tester", task: state.loop === 0 ? "full-qa" : "retest", verdict, tokens: testRes.tokens, usd: testRes.cost_usd });

      if (verdict === "READY" || verdict === "READY WITH CONDITIONS") {
        for (const [bid, binfo] of Object.entries(state.bugs)) {
          if (binfo.status !== "parked") {
            binfo.status = "confirmed_fixed";
            events.emit("bug_fixed", { id: bid, owner: binfo.owner, confirmed: true });
          }
        }
        setStage(runDir, state, "RELEASE");
        break;
      }

      setStage(runDir, state, "FIX");
    }

    if (state.stage === "FIX") {
      state.loop += 1;
      const loopCheck = checkBudgetAndStop(runDir, state, config.budget);
      if (!loopCheck.ok) {
        if ((loopCheck.reason ?? "").startsWith("Max total fix loops")) {
          releaseWithBlockers(`${loopCheck.reason}. Open bugs are listed in bugs/ and qa/merged.json.`);
          break;
        }
        return halt(loopCheck.reason ?? "Budget/loop cap hit");
      }

      events.emit("stage", { stage: "FIX", loop: state.loop });

      const bugsDir = path.join(runDir, "bugs");
      const routeOut = runPythonGate("route_bug.py", [
        "--merged", path.join(runDir, "qa", "merged.json"),
        "--tasks", path.join(runDir, "tasks.json"),
        "--bugs-dir", bugsDir,
        "--scope-out", path.join(runDir, "qa", "scope.txt"),
        "--loop", String(state.loop),
        "--out", path.join(runDir, "route_summary.json"),
      ]);
      const routedSummary = JSON.parse(routeOut.raw) as { bugs: BugRecord[] };
      const activeBugs: BugRecord[] = [];
      const bugsById = new Map<string, BugRecord>();

      for (const rawBug of routedSummary.bugs) {
        const bug = rawBug.owner === "unclear"
          ? await triageUnclearBug(REPO_ROOT, runDir, config, rawBug)
          : rawBug;

        if (bug.loop > config.budget.max_fix_loops_per_bug) {
          bug.status = "parked";
          fs.writeFileSync(path.join(bugsDir, `${bug.id}.json`), JSON.stringify(bug, null, 2), "utf-8");
          state.bugs[bug.id] = { owner: bug.owner, loops: bug.loop, severity: bug.severity, status: "parked", title: bug.title };
          const stuckEv = events.emit("stuck", { id: bug.id, owner: bug.owner, loops: bug.loop });
          dispatchNotification(runDir, config, stuckEv);
          continue;
        }

        state.bugs[bug.id] = { owner: bug.owner, loops: bug.loop, severity: bug.severity, status: "sent", title: bug.title };
        const bugEv = events.emit("bug", {
          id: bug.id,
          sev: bug.severity,
          owner: bug.owner,
          title: bug.title ?? bug.finding,
        });
        dispatchNotification(runDir, config, bugEv);
        activeBugs.push(bug);
        bugsById.set(bug.id, bug);
      }

      if (activeBugs.length === 0) {
        const parked = Object.entries(state.bugs)
          .filter(([, b]) => b.status === "parked")
          .map(([id, b]) => `${id} (${b.severity}) ${b.title ?? ""}`);
        releaseWithBlockers(`Remaining bugs exceeded max_fix_loops_per_bug: ${parked.join("; ")}`);
        break;
      }

      const mainQueue = TaskQueue.fromFile(path.join(runDir, "tasks.json"));
      const detectedStack = detectStackFromRepo(repoDir, config.stack);
      const fixTasks = buildFixTasksFromBugs(activeBugs, mainQueue.all(), detectedStack);
      const combinedDoc = { tasks: [...mainQueue.all().filter((t) => !t.bug_id), ...fixTasks] };
      fs.writeFileSync(path.join(runDir, "tasks.json"), JSON.stringify(combinedDoc, null, 2), "utf-8");
      const fixQueue = new TaskQueue({ tasks: fixTasks });

      for (const ft of fixTasks) state.tasks[ft.id] = ft.status;
      saveState(runDir, state);

      const fixRes = await executeTaskQueue(
        runDir,
        state,
        config,
        events,
        fixQueue,
        worktrees,
        designReadyFn,
        bugsById,
      );
      if (!fixRes.ok) {
        if ((fixRes.reason ?? "").startsWith("Budget cap") || (fixRes.reason ?? "").startsWith("Kill switch")) {
          return halt(fixRes.reason ?? "stopped");
        }
        releaseWithBlockers(`Fix execution halted: ${fixRes.reason}`);
        break;
      }

      setStage(runDir, state, "INTEGRATE");
    }
  }

  // Stage: RELEASE
  if (state.stage === "RELEASE") {
    const parkedTasks = Object.entries(state.tasks)
      .filter(([, st]) => st === "parked" || st === "blocked")
      .map(([id, st]) => `Task ${id} is ${st}`);
    const allBlockers = [...blockers, ...parkedTasks];
    if (allBlockers.length > 0) {
      if (!state.verdict || state.verdict === "READY") state.verdict = "READY WITH CONDITIONS";
      fs.writeFileSync(
        path.join(runDir, "release-blockers.md"),
        `# Needs your attention before release\n\n${allBlockers.map((b) => `- ${b}`).join("\n")}\n`,
        "utf-8",
      );
    }
    state.awaiting_human = "release_approval";
    saveState(runDir, state);
    const tel = runTextGate("telemetry_summary.py", ["--run", runDir]);
    if (tel.exitCode === 0 && tel.raw.trim().startsWith("{")) {
      try {
        fs.writeFileSync(path.join(runDir, "telemetry.json"), tel.raw, "utf-8");
      } catch {
        // non-fatal telemetry write
      }
    }
    const metrics = computeMetrics(events.readAll());
    const relEv = events.emit("release_ready", {
      verdict: state.verdict ?? "READY",
      metrics,
    });
    dispatchNotification(runDir, config, relEv);
  }

  return { runDir, state };
}

export function parseCliArgs(argv: string[]): OrchestratorOptions {
  const opts: OrchestratorOptions = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--config" && argv[i + 1]) opts.configPath = argv[++i];
    else if (arg === "--prd" && argv[i + 1]) opts.prdPath = argv[++i];
    else if (arg === "--resume" && argv[i + 1]) opts.resumeDir = argv[++i];
    else if (arg === "--runs-dir" && argv[i + 1]) opts.runsBaseDir = argv[++i];
    else if (arg === "--mode" && argv[i + 1]) opts.executionMode = argv[++i] as AutopilotConfig["execution_mode"];
    else if (arg === "--platforms" && argv[i + 1]) {
      const platforms = argv[++i].split(",").map((s) => s.trim()).filter(Boolean) as PlatformKind[];
      opts.stack = { ...(opts.stack ?? {}), platforms };
    } else if (arg === "--mobile" && argv[i + 1]) {
      opts.stack = { ...(opts.stack ?? {}), mobile: argv[++i] };
    } else if (arg === "--auto-approve") opts.autoApprove = true;
  }
  return opts;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const cliOpts = parseCliArgs(process.argv.slice(2));
  runAutopilot(cliOpts)
    .then(({ runDir, state }) => {
      console.log(JSON.stringify({ runDir, stage: state.stage, verdict: state.verdict, budget: state.budget }, null, 2));
    })
    .catch((err) => {
      console.error("[abould-autopilot] fatal:", err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
