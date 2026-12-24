import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeMetrics, EventLogger } from "../src/events.ts";
import { readLedgerEntries } from "../src/ledger.ts";
import { runAutopilot } from "../src/orchestrator.ts";
import { TaskQueue } from "../src/queue.ts";
import { loadState, saveState } from "../src/state.ts";
import type { BugRecord, DevOwner, ExecutionMode, GateResult, PlatformKind, RunState, TaskItem, TaskReport } from "../src/types.ts";
import { getEnvironmentHealth, getSkillsInventory, readSkillDocument } from "./inventory.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

function safeReadJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

export function getWorktreeDiff(runsDir: string, runId: string, owner: DevOwner): { ok: boolean; diff: string; stat: string } {
  const wtDir = path.join(runsDir, runId, "repo-wt", owner);
  if (!fs.existsSync(wtDir)) {
    return { ok: false, diff: "", stat: `Worktree not created yet (${owner})` };
  }
  try {
    const stat = execFileSync("git", ["diff", "--stat", "main..HEAD"], { cwd: wtDir, encoding: "utf-8" }).trim();
    const diff = execFileSync("git", ["diff", "main..HEAD"], { cwd: wtDir, encoding: "utf-8" }).slice(0, 24_000);
    return { ok: true, stat: stat || "No diff from main", diff: diff || "(empty diff)" };
  } catch (err) {
    return { ok: false, diff: "", stat: err instanceof Error ? err.message : String(err) };
  }
}

export function getRunSnapshot(runsDir: string, runId: string) {
  const runDir = path.join(runsDir, runId);
  if (!fs.existsSync(runDir)) return null;

  const state = safeReadJson<RunState | null>(path.join(runDir, "state.json"), null);
  const tasksDoc = safeReadJson<{ tasks: TaskItem[] }>(path.join(runDir, "tasks.json"), { tasks: [] });
  const bugsDir = path.join(runDir, "bugs");
  const bugs: BugRecord[] = [];
  if (fs.existsSync(bugsDir)) {
    for (const f of fs.readdirSync(bugsDir).sort()) {
      if (f.endsWith(".json")) {
        const b = safeReadJson<BugRecord | null>(path.join(bugsDir, f), null);
        if (b) bugs.push(b);
      }
    }
  }

  const gates: Record<string, GateResult & { diff_stats?: { reuse_pct?: number; lines_added?: number } }> = {};
  const taskCards: Record<string, string> = {};
  const taskReports: Record<string, TaskReport> = {};
  const taskLogs: Record<string, string> = {};
  for (const t of tasksDoc.tasks) {
    const gPath = path.join(runDir, "tasks", t.id, "gate.json");
    const g = safeReadJson<(GateResult & { diff_stats?: { reuse_pct?: number; lines_added?: number } }) | null>(gPath, null);
    if (g) gates[t.id] = g;
    const cPath = path.join(runDir, "tasks", t.id, "card.md");
    if (fs.existsSync(cPath)) taskCards[t.id] = fs.readFileSync(cPath, "utf-8");
    const rPath = path.join(runDir, "tasks", t.id, "report.json");
    const rep = safeReadJson<TaskReport | null>(rPath, null);
    if (rep) taskReports[t.id] = rep;
    const lPath = path.join(runDir, "tasks", t.id, "test.log");
    if (fs.existsSync(lPath)) taskLogs[t.id] = fs.readFileSync(lPath, "utf-8").slice(0, 8000);
  }

  const logger = new EventLogger(runDir);
  const events = logger.readAll();
  const metrics = computeMetrics(events);
  const reuseValues = Object.values(gates)
    .map((g) => g.diff_stats?.reuse_pct)
    .filter((n): n is number => typeof n === "number");
  const avgReusePct = reuseValues.length
    ? Math.round(reuseValues.reduce((a, b) => a + b, 0) / reuseValues.length)
    : 100;

  const decisionSheetPath = path.join(runDir, "qa", "decision-sheet.md");
  const decisionSheet = fs.existsSync(decisionSheetPath)
    ? fs.readFileSync(decisionSheetPath, "utf-8")
    : "";
  const planPath = path.join(runDir, "plan.md");
  const planMd = fs.existsSync(planPath) ? fs.readFileSync(planPath, "utf-8") : "";

  const stageGates = {
    plan: safeReadJson<GateResult | null>(path.join(runDir, "plan_gate.json"), null),
    contract: safeReadJson<GateResult | null>(path.join(runDir, "contract_gate.json"), null),
    build: safeReadJson<GateResult | null>(path.join(runDir, "build_gate.json"), null),
  };

  return {
    runId,
    state,
    tasks: tasksDoc.tasks,
    taskCards,
    taskReports,
    taskLogs,
    bugs,
    gates,
    stageGates,
    events,
    metrics: { ...metrics, avg_reuse_pct: avgReusePct },
    decisionSheet,
    planMd,
  };
}

export function listRuns(runsDir: string) {
  if (!fs.existsSync(runsDir)) return [];
  const entries = fs.readdirSync(runsDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("."));
  return entries
    .map((d) => {
      const state = safeReadJson<RunState | null>(path.join(runsDir, d.name, "state.json"), null);
      const tasksDoc = safeReadJson<{ tasks: TaskItem[] }>(path.join(runsDir, d.name, "tasks.json"), { tasks: [] });
      const doneCount = tasksDoc.tasks.filter((t) => t.status === "done").length;
      const mtime = fs.statSync(path.join(runsDir, d.name)).mtimeMs;
      return {
        id: d.name,
        stage: state?.stage ?? "UNKNOWN",
        project: state?.project ?? d.name,
        usd: state?.budget?.usd ?? 0,
        tokens: state?.budget?.tokens ?? 0,
        awaiting_human: state?.awaiting_human ?? null,
        agents: state?.agents ?? {},
        tasksTotal: tasksDoc.tasks.length,
        tasksDone: doneCount,
        stack: state?.stack ?? null,
        mtime,
      };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(json);
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, `Malformed URL encoding: ${raw}`);
  }
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;
    req.on("data", (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > 1_000_000) {
        settled = true;
        reject(new HttpError(413, "Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString("utf-8"));
    });
    req.on("error", (err) => {
      if (settled) return;
      settled = true;
      reject(new HttpError(400, err.message));
    });
  });
}

async function parseJsonBody<T extends Record<string, unknown>>(req: http.IncomingMessage): Promise<T> {
  const raw = await readBody(req);
  if (!raw.trim()) return {} as T;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new HttpError(400, "JSON body must be an object");
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, `Invalid JSON body: ${(err as Error).message}`);
  }
}

export function createBoardServer(runsDir = path.join(PROJECT_ROOT, "runs")): http.Server {
  fs.mkdirSync(runsDir, { recursive: true });
  const htmlPath = path.join(__dirname, "public", "index.html");

  return http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const pathname = url.pathname;

    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      if (!fs.existsSync(htmlPath)) {
        res.writeHead(404);
        res.end("Board HTML missing");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.readFileSync(htmlPath, "utf-8"));
      return;
    }

    if (req.method === "GET" && pathname === "/api/runs") {
      sendJson(res, 200, { runs: listRuns(runsDir) });
      return;
    }

    if (req.method === "GET" && pathname === "/api/skills") {
      sendJson(res, 200, getSkillsInventory(PROJECT_ROOT));
      return;
    }

    if (req.method === "GET" && pathname === "/api/skills/doc") {
      const id = url.searchParams.get("id") || "";
      const content = readSkillDocument(PROJECT_ROOT, id);
      if (content === null) {
        sendJson(res, 404, { error: "Skill document not found" });
        return;
      }
      sendJson(res, 200, { id, content });
      return;
    }

    if (req.method === "POST" && pathname === "/api/skills/install") {
      try {
        const output = execFileSync("sh", [path.join(PROJECT_ROOT, "install.sh")], {
          cwd: PROJECT_ROOT,
          encoding: "utf-8",
          timeout: 30_000,
        });
        sendJson(res, 200, { ok: true, output, ...getSkillsInventory(PROJECT_ROOT) });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    if (req.method === "GET" && pathname === "/api/environment") {
      sendJson(res, 200, getEnvironmentHealth(PROJECT_ROOT));
      return;
    }

    if (req.method === "GET" && pathname === "/api/ledger") {
      sendJson(res, 200, { entries: readLedgerEntries() });
      return;
    }

    if (req.method === "GET" && pathname === "/api/state") {
      const runId = url.searchParams.get("run") || listRuns(runsDir)[0]?.id;
      if (!runId) {
        sendJson(res, 200, {
          runId: null, state: null, tasks: [], taskCards: {}, taskReports: {}, taskLogs: {},
          bugs: [], gates: {}, stageGates: {}, events: [], metrics: null,
        });
        return;
      }
      const snap = getRunSnapshot(runsDir, runId);
      if (!snap) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      sendJson(res, 200, snap);
      return;
    }

    if (req.method === "GET" && pathname === "/api/diff") {
      const runId = url.searchParams.get("run") || listRuns(runsDir)[0]?.id;
      const owner = (url.searchParams.get("owner") || "frontend") as DevOwner;
      if (!runId || !["frontend", "backend", "data"].includes(owner)) {
        sendJson(res, 400, { error: "Valid run and owner (frontend|backend|data) required" });
        return;
      }
      sendJson(res, 200, getWorktreeDiff(runsDir, runId, owner));
      return;
    }

    if (req.method === "GET" && pathname === "/api/events") {
      const runId = url.searchParams.get("run") || listRuns(runsDir)[0]?.id;
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });

      if (!runId || !fs.existsSync(path.join(runsDir, runId))) {
        res.write(`event: snapshot\ndata: ${JSON.stringify({ runId: null, events: [] })}\n\n`);
        const heartbeat = setInterval(() => res.write(": keepalive\n\n"), 5000);
        req.on("close", () => clearInterval(heartbeat));
        return;
      }

      const snap = getRunSnapshot(runsDir, runId);
      let sentCount = snap?.events.length ?? 0;
      let lastStateJson = JSON.stringify(snap?.state ?? null);
      res.write(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`);

      const timer = setInterval(() => {
        const nextSnap = getRunSnapshot(runsDir, runId);
        if (!nextSnap) return;
        while (sentCount < nextSnap.events.length) {
          res.write(`event: run_event\ndata: ${JSON.stringify(nextSnap.events[sentCount])}\n\n`);
          sentCount += 1;
        }
        const nextStateJson = JSON.stringify(nextSnap.state ?? null);
        if (nextStateJson !== lastStateJson) {
          lastStateJson = nextStateJson;
          res.write(`event: snapshot\ndata: ${JSON.stringify(nextSnap)}\n\n`);
        }
      }, 300);

      req.on("close", () => clearInterval(timer));
      return;
    }

    const approveMatch = pathname.match(/^\/api\/runs\/([^/]+)\/approve$/);
    if (req.method === "POST" && approveMatch) {
      let runId: string;
      try { runId = safeDecode(approveMatch[1]); } catch (err) {
        sendJson(res, 400, { error: (err as Error).message }); return;
      }
      const runDir = path.join(runsDir, runId);
      if (!fs.existsSync(runDir)) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      fs.writeFileSync(path.join(runDir, "APPROVED"), new Date().toISOString(), "utf-8");
      try {
        const st = loadState(runDir);
        st.awaiting_human = null;
        saveState(runDir, st);
      } catch {
        // ignore if state not ready
      }
      sendJson(res, 200, { ok: true, runId });
      return;
    }

    const releaseMatch = pathname.match(/^\/api\/runs\/([^/]+)\/release$/);
    if (req.method === "POST" && releaseMatch) {
      let runId: string;
      try { runId = safeDecode(releaseMatch[1]); } catch (err) {
        sendJson(res, 400, { error: (err as Error).message }); return;
      }
      const runDir = path.join(runsDir, runId);
      if (!fs.existsSync(runDir)) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      fs.writeFileSync(path.join(runDir, "RELEASED"), new Date().toISOString(), "utf-8");
      try {
        const st = loadState(runDir);
        st.awaiting_human = null;
        saveState(runDir, st);
        new EventLogger(runDir).emit("human_ok", { what: "release_approval" });
      } catch {
        // ignore
      }
      sendJson(res, 200, { ok: true, runId });
      return;
    }

    const stopMatch = pathname.match(/^\/api\/runs\/([^/]+)\/stop$/);
    if (req.method === "POST" && stopMatch) {
      let runId: string;
      try { runId = safeDecode(stopMatch[1]); } catch (err) {
        sendJson(res, 400, { error: (err as Error).message }); return;
      }
      const runDir = path.join(runsDir, runId);
      if (!fs.existsSync(runDir)) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      fs.writeFileSync(path.join(runDir, "STOP"), `Requested from board at ${new Date().toISOString()}\n`, "utf-8");
      sendJson(res, 200, { ok: true, runId });
      return;
    }

    const resumeMatch = pathname.match(/^\/api\/runs\/([^/]+)\/resume$/);
    if (req.method === "POST" && resumeMatch) {
      let runId: string;
      try { runId = safeDecode(resumeMatch[1]); } catch (err) {
        sendJson(res, 400, { error: (err as Error).message }); return;
      }
      const runDir = path.join(runsDir, runId);
      if (!fs.existsSync(runDir)) {
        sendJson(res, 404, { error: "Run not found" });
        return;
      }
      const stopFile = path.join(runDir, "STOP");
      if (fs.existsSync(stopFile)) fs.unlinkSync(stopFile);
      try {
        const st = loadState(runDir);
        if (st.stage === "STOPPED" || st.stage === "FAILED") {
          st.blocked = null;
          st.stage = fs.existsSync(path.join(runDir, "tasks.json")) ? "BUILD" : "PLAN";
          saveState(runDir, st);
        }
      } catch {
        // ignore
      }
      void runAutopilot({ resumeDir: runDir, pollIntervalMs: 150 }).catch((err) => {
        console.error(`[abould-board] resume failed for ${runId}:`, err instanceof Error ? err.message : err);
      });
      sendJson(res, 202, { ok: true, runId });
      return;
    }

    const taskStatusMatch = pathname.match(/^\/api\/runs\/([^/]+)\/tasks\/([^/]+)\/status$/);
    if (req.method === "POST" && taskStatusMatch) {
      let runId: string;
      let taskId: string;
      try {
        runId = safeDecode(taskStatusMatch[1]);
        taskId = safeDecode(taskStatusMatch[2]);
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message }); return;
      }
      const runDir = path.join(runsDir, runId);
      const tasksPath = path.join(runDir, "tasks.json");
      if (!fs.existsSync(tasksPath)) {
        sendJson(res, 404, { error: "tasks.json not found" });
        return;
      }
      let body: { status?: TaskItem["status"]; owner?: DevOwner };
      try {
        body = await parseJsonBody<{ status?: TaskItem["status"]; owner?: DevOwner }>(req);
      } catch (err) {
        const status = err instanceof HttpError ? err.status : 400;
        sendJson(res, status, { error: (err as Error).message });
        return;
      }
      const q = TaskQueue.fromFile(tasksPath);
      const task = q.getById(taskId);
      if (!task) {
        sendJson(res, 404, { error: "Task not found" });
        return;
      }
      if (body.status && ["queued", "in_progress", "done", "failed", "blocked", "parked"].includes(body.status)) {
        q.setStatus(taskId, body.status);
      }
      if (body.owner && ["frontend", "backend", "data"].includes(body.owner)) {
        task.owner = body.owner;
      }
      q.save(tasksPath);
      try {
        const st = loadState(runDir);
        st.tasks[taskId] = task.status;
        saveState(runDir, st);
      } catch {
        // ignore
      }
      new EventLogger(runDir).emit("task_updated", { task: taskId, status: task.status, owner: task.owner });
      sendJson(res, 200, { ok: true, task });
      return;
    }

    const rerouteMatch = pathname.match(/^\/api\/runs\/([^/]+)\/bugs\/([^/]+)\/reroute$/);
    if (req.method === "POST" && rerouteMatch) {
      let runId: string;
      let bugId: string;
      try {
        runId = safeDecode(rerouteMatch[1]);
        bugId = safeDecode(rerouteMatch[2]);
      } catch (err) {
        sendJson(res, 400, { error: (err as Error).message }); return;
      }
      const bugPath = path.join(runsDir, runId, "bugs", `${bugId}.json`);
      if (!fs.existsSync(bugPath)) {
        sendJson(res, 404, { error: "Bug not found" });
        return;
      }
      let body: { owner?: DevOwner };
      try {
        body = await parseJsonBody<{ owner?: DevOwner }>(req);
      } catch (err) {
        const status = err instanceof HttpError ? err.status : 400;
        sendJson(res, status, { error: (err as Error).message });
        return;
      }
      if (!body.owner || !["frontend", "backend", "data"].includes(body.owner)) {
        sendJson(res, 400, { error: "Invalid owner" });
        return;
      }
      const bug = JSON.parse(fs.readFileSync(bugPath, "utf-8")) as BugRecord;
      bug.owner = body.owner;
      bug.routing_reason = "Manually re-routed from control board";
      fs.writeFileSync(bugPath, JSON.stringify(bug, null, 2), "utf-8");
      new EventLogger(path.join(runsDir, runId)).emit("bug_rerouted", { id: bugId, owner: body.owner });
      sendJson(res, 200, { ok: true, bug });
      return;
    }

    if (req.method === "POST" && pathname === "/api/runs/start") {
      try {
        const bodyRaw = await readBody(req);
        const body = bodyRaw
          ? (JSON.parse(bodyRaw) as {
              configPath?: string;
              prdPath?: string;
              prdText?: string;
              project?: string;
              executionMode?: ExecutionMode;
              platforms?: PlatformKind[];
              mobile?: string;
              autoApprove?: boolean;
            })
          : {};

        let configPath = body.configPath
          ? path.resolve(PROJECT_ROOT, body.configPath)
          : path.join(PROJECT_ROOT, "autopilot.yaml.example");
        let prdPath = body.prdPath
          ? path.resolve(PROJECT_ROOT, body.prdPath)
          : path.join(PROJECT_ROOT, "examples", "canteen-prd.md");

        if (body.prdText && body.prdText.trim()) {
          const customDir = path.join(runsDir, ".custom-launch");
          fs.mkdirSync(customDir, { recursive: true });
          prdPath = path.join(customDir, `prd-${Date.now()}.md`);
          fs.writeFileSync(prdPath, body.prdText, "utf-8");
        }
        if (body.project && body.project.trim()) {
          const baseCfg = fs.readFileSync(configPath, "utf-8");
          const customCfgDir = path.join(runsDir, ".custom-launch");
          fs.mkdirSync(customCfgDir, { recursive: true });
          const customCfgPath = path.join(customCfgDir, `cfg-${Date.now()}.yaml`);
          const replaced = baseCfg.replace(/^project:.*$/m, `project: ${body.project.trim()}`);
          fs.writeFileSync(customCfgPath, replaced, "utf-8");
          configPath = customCfgPath;
        }

        const stack = body.platforms?.length || body.mobile
          ? {
              ...(body.platforms?.length ? { platforms: body.platforms } : {}),
              ...(body.mobile ? { mobile: body.mobile } : {}),
            }
          : undefined;

        void runAutopilot({
          configPath,
          prdPath,
          runsBaseDir: runsDir,
          executionMode: body.executionMode,
          stack,
          autoApprove: body.autoApprove ?? false,
          pollIntervalMs: 150,
        }).catch((err) => {
          console.error("[abould-board] runAutopilot error:", err instanceof Error ? err.message : err);
        });
        sendJson(res, 202, { ok: true, message: "Autopilot run started" });
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
      }
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT ?? 3400);
  const server = createBoardServer();
  server.listen(port, "127.0.0.1", () => {
    console.log(`[abould-board] Interactive control board listening at http://127.0.0.1:${port}`);
  });
}
