/**
 * Abould Autopilot local automation (no cloud): watches an inbox folder on this machine and runs
 * the full pipeline for every PRD dropped into it, one run at a time, with no commands typed.
 *
 *   inbox/                 drop a PRD here (.md .txt .pdf .docx); optional <name>.yaml next to it overrides the config
 *   inbox/processing/      PRD being built
 *   inbox/done/  inbox/failed/   finished PRDs (with a .result.json: runDir, stage, verdict)
 *
 * Start: npm run daemon -- --config autopilot.yaml [--inbox ./inbox] [--runs ./runs] [--board]
 * Install as a login service (macOS launchd / Linux systemd): sh scripts/install-service.sh
 * Unfinished runs (waiting for keys or release sign-off) are resumed automatically after a restart.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { runAutopilot, REPO_ROOT } from "./orchestrator.ts";

const PRD_EXT = new Set([".md", ".txt", ".pdf", ".docx", ".doc", ".rtf", ".odt"]);

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const configPath = path.resolve(arg("--config", path.join(REPO_ROOT, "autopilot.yaml")));
const inbox = path.resolve(arg("--inbox", path.join(REPO_ROOT, "inbox")));
const runsBase = path.resolve(arg("--runs", path.join(REPO_ROOT, "runs")));
const pollMs = Number(arg("--poll-seconds", "10")) * 1000;

for (const d of [inbox, path.join(inbox, "processing"), path.join(inbox, "done"), path.join(inbox, "failed"), runsBase]) {
  fs.mkdirSync(d, { recursive: true });
}

function log(msg: string): void {
  const line = `${new Date().toISOString()} ${msg}`;
  console.log(line);
  fs.appendFileSync(path.join(inbox, "daemon.log"), line + "\n", "utf-8");
}

/** A file is ready once its size stops changing (copy finished). */
function isStable(file: string): boolean {
  try {
    const a = fs.statSync(file).size;
    const t = Date.now();
    while (Date.now() - t < 1500) { /* short settle wait */ }
    return a > 0 && fs.statSync(file).size === a;
  } catch {
    return false;
  }
}

async function processOne(file: string): Promise<void> {
  const base = path.basename(file);
  const stem = base.replace(/\.[^.]+$/, "");
  const working = path.join(inbox, "processing", base);
  fs.renameSync(file, working);
  const perPrdConfig = path.join(inbox, `${stem}.yaml`);
  const cfg = fs.existsSync(perPrdConfig) ? perPrdConfig : configPath;
  log(`START ${base} (config ${path.basename(cfg)})`);
  try {
    const { runDir, state } = await runAutopilot({ configPath: cfg, prdPath: working, runsBaseDir: runsBase });
    const ok = state.stage === "RELEASE";
    const dest = path.join(inbox, ok ? "done" : "failed", base);
    fs.renameSync(working, dest);
    fs.writeFileSync(`${dest}.result.json`, JSON.stringify({ runDir, stage: state.stage, verdict: state.verdict, blocked: state.blocked ?? null }, null, 2));
    log(`${ok ? "DONE" : "STOPPED"} ${base} -> ${state.stage} ${state.verdict ?? ""} (${runDir})`);
  } catch (err) {
    const dest = path.join(inbox, "failed", base);
    if (fs.existsSync(working)) fs.renameSync(working, dest);
    fs.writeFileSync(`${dest}.result.json`, JSON.stringify({ error: String(err) }, null, 2));
    log(`FAILED ${base}: ${String(err).slice(0, 300)}`);
  }
}

/** Resume runs that were mid-way when the machine or service restarted. */
async function resumeUnfinished(): Promise<void> {
  if (!fs.existsSync(runsBase)) return;
  for (const name of fs.readdirSync(runsBase)) {
    const runDir = path.join(runsBase, name);
    const stateFile = path.join(runDir, "state.json");
    if (!fs.existsSync(stateFile) || fs.existsSync(path.join(runDir, "STOP"))) continue;
    try {
      const st = JSON.parse(fs.readFileSync(stateFile, "utf-8")) as { stage?: string };
      if (st.stage && !["RELEASE", "STOPPED", "FAILED"].includes(st.stage)) {
        log(`RESUME ${name} at ${st.stage}`);
        await runAutopilot({ configPath: path.join(runDir, "autopilot.yaml"), resumeDir: runDir, runsBaseDir: runsBase });
      }
    } catch (err) {
      log(`RESUME FAILED ${name}: ${String(err).slice(0, 200)}`);
    }
  }
}

async function main(): Promise<void> {
  if (!fs.existsSync(configPath)) {
    log(`No config at ${configPath}. Copy autopilot.yaml.example to autopilot.yaml first.`);
    process.exit(2);
  }
  if (process.argv.includes("--board")) {
    const board = spawn(process.execPath, ["--no-warnings", "--experimental-strip-types", path.join(REPO_ROOT, "board", "server.ts")], {
      stdio: "inherit",
      cwd: REPO_ROOT,
    });
    board.on("exit", (code) => log(`board exited ${code}`));
  }
  log(`Autopilot daemon watching ${inbox} (runs in ${runsBase})`);
  await resumeUnfinished();
  let busy = false;
  const tick = async () => {
    if (busy) return;
    const next = fs
      .readdirSync(inbox)
      .filter((f) => PRD_EXT.has(path.extname(f).toLowerCase()) && !f.startsWith("."))
      .map((f) => path.join(inbox, f))
      .filter((f) => fs.statSync(f).isFile())
      .sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs)[0];
    if (!next || !isStable(next)) return;
    busy = true;
    try {
      await processOne(next);
    } finally {
      busy = false;
    }
  };
  setInterval(() => void tick(), pollMs);
  void tick();
}

void main();
