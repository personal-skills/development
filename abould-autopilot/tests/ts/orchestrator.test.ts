import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createBoardServer } from "../../board/server.ts";
import { runViaAntigravity } from "../../src/adapters/antigravity.ts";
import { loadConfig } from "../../src/config.ts";
import { computeMetrics, scrubSecrets } from "../../src/events.ts";
import { appendLedgerEntry, readLedgerEntries } from "../../src/ledger.ts";
import { runAutopilot } from "../../src/orchestrator.ts";
import { buildFixTasksFromBugs, TaskQueue } from "../../src/queue.ts";
import type { BugRecord, TaskItem } from "../../src/types.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

test("loadConfig parses autopilot.yaml.example", () => {
  const cfg = loadConfig(path.join(REPO_ROOT, "autopilot.yaml.example"));
  assert.equal(cfg.project, "campus-canteen");
  assert.equal(cfg.budget.max_parallel_dev_agents, 3);
  assert.equal(cfg.budget.max_fix_loops_per_bug, 3);
  assert.deepEqual(cfg.human_checkpoints, ["release"]);
});

test("scrubSecrets redacts API keys", () => {
  const raw = "token=sk-ant-api03-abcdefghijklmnopqrstuvwxyz123456";
  const cleaned = scrubSecrets(raw);
  assert.ok(!cleaned.includes("sk-ant-"));
  assert.ok(cleaned.includes("[REDACTED]"));
});

test("TaskQueue respects dependencies and designReady gating", () => {
  const tasks: TaskItem[] = [
    { id: "T01", title: "DB", owner: "data", owns: ["db/**"], reqs: ["R1"], depends_on: [], done_when: ["ok"], status: "queued" },
    { id: "T02", title: "API", owner: "backend", owns: ["api/**"], reqs: ["R1"], depends_on: ["T01"], done_when: ["ok"], status: "queued" },
    { id: "T03", title: "UI", owner: "frontend", owns: ["web/**"], reqs: ["R1"], depends_on: ["T01"], done_when: ["ok"], status: "queued" },
  ];
  const q = new TaskQueue({ tasks });
  assert.equal(q.nextReadyForOwner("backend", true), undefined);
  assert.equal(q.nextReadyForOwner("data", false)?.id, "T01");

  q.setStatus("T01", "done");
  assert.equal(q.nextReadyForOwner("backend", false)?.id, "T02");
  // Frontend still waits until designReady=true
  assert.equal(q.nextReadyForOwner("frontend", false), undefined);
  assert.equal(q.nextReadyForOwner("frontend", true)?.id, "T03");
});

test("buildFixTasksFromBugs puts critical bugs ahead of non-critical", () => {
  const bugs: BugRecord[] = [
    {
      id: "B01", finding: "F-01", severity: "high", where: "/orders",
      steps: ["s"], expected: "e", actual: "a", evidence: [],
      suspect_files: ["api/orders/list.ts"], owner: "backend", loop: 1, status: "sent",
    },
    {
      id: "B02", finding: "F-02", severity: "critical", where: "/auth",
      steps: ["s"], expected: "e", actual: "a", evidence: [],
      suspect_files: ["api/auth/login.ts"], owner: "backend", loop: 1, status: "sent",
    },
  ];
  const fixTasks = buildFixTasksFromBugs(bugs, []);
  assert.equal(fixTasks[0].id, "B02");
  assert.deepEqual(fixTasks[1].depends_on, ["B02"]);
});

test("runAutopilot executes full end-to-end pipeline including bug loop and notifications", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "abould_e2e_"));
  process.env.ABOULD_LEDGER_DIR = path.join(tmpDir, "ledger");
  try {
    const cfgPath = path.join(tmpDir, "autopilot.yaml");
    fs.writeFileSync(
      cfgPath,
      [
        `project: canteen-demo`,
        `prd_path: ${path.join(REPO_ROOT, "examples", "canteen-prd.md")}`,
        `execution_mode: mock`,
        `budget:`,
        `  max_parallel_dev_agents: 3`,
        `  max_turns_per_task: 20`,
        `  max_minutes_per_task: 10`,
        `  max_fix_loops_per_bug: 3`,
        `  max_total_loops: 5`,
        `  max_parallel_testers: 2`,
        `  max_usd_per_run: 40`,
        `human_checkpoints: [plan, release]`,
        `notify:`,
        `  notify_on: [human_wait, bug, stuck, release_ready]`,
      ].join("\n"),
      "utf-8",
    );

    const { runDir, state } = await runAutopilot({
      configPath: cfgPath,
      runsBaseDir: path.join(tmpDir, "runs"),
      autoApprove: true,
    });

    assert.equal(state.stage, "RELEASE");
    assert.equal(state.awaiting_human, "release_approval");
    assert.equal(state.verdict, "READY");
    assert.equal(state.loop, 1); // 1 bug loop fixed F-ORD-001 -> B01
    assert.equal(state.bugs.B01?.status, "confirmed_fixed");

    // Verify notifications written to the run log
    const notes = fs.readFileSync(path.join(runDir, "notifications.log"), "utf-8").trim().split("\n");
    assert.ok(notes.length >= 3, `Expected >=3 notifications, got ${notes.length}`);

    // Verify metrics from events.jsonl
    const eventsLines = fs.readFileSync(path.join(runDir, "events.jsonl"), "utf-8").trim().split("\n").map((l) => JSON.parse(l));
    const metrics = computeMetrics(eventsLines);
    assert.equal(metrics.bugs_found, 1);
    assert.equal(metrics.bugs_fixed, 1);
    assert.equal(metrics.human_prompts, 1);

    // Verify STOP kill-switch + resume works cleanly
    fs.writeFileSync(path.join(runDir, "STOP"), "halt", "utf-8");
    const stopped = await runAutopilot({ resumeDir: runDir });
    assert.equal(stopped.state.stage, "RELEASE");

    // Verify CSV ledger captured tasks
    const ledger = readLedgerEntries(path.join(tmpDir, "ledger"));
    assert.ok(ledger.length >= 5, `Expected >=5 ledger entries, got ${ledger.length}`);
  } finally {
    delete process.env.ABOULD_LEDGER_DIR;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Ledger scrubs secrets and Antigravity adapter completes dispatch roundtrip", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "abould_ag_"));
  try {
    appendLedgerEntry(
      {
        run_id: "r1",
        started: new Date().toISOString(),
        project: "demo",
        adapter: "antigravity",
        stage: "BUILD",
        agent: "frontend",
        task: "T01 sk-ant-secret1234567890abcdef",
        cost_usd: 0.05,
        turns: 1,
        agent_min: 0.2,
        tokens: 1000,
        reuse_pct: 95,
        tests: "pass",
        level: "full",
        model: "sonnet",
      },
      tmpDir,
    );
    const rows = readLedgerEntries(tmpDir);
    assert.equal(rows.length, 1);
    assert.ok(!rows[0].task.includes("sk-ant-"));
    assert.ok(rows[0].task.includes("[REDACTED]"));

    const dispatchPromise = runViaAntigravity(
      {
        role: "frontend",
        modelTier: "sonnet",
        allowedTools: ["Read"],
        mcpServers: [],
        cwd: tmpDir,
        readPaths: [],
        writePaths: [],
        systemPrompt: "test",
      },
      "hello",
      5000,
    );
    await new Promise((r) => setTimeout(r, 50));
    const dispatchDir = path.join(tmpDir, ".abould-dispatch");
    const reqFile = fs.readdirSync(dispatchDir).find((f) => f.endsWith(".request.json"))!;
    const reqObj = JSON.parse(fs.readFileSync(path.join(dispatchDir, reqFile), "utf-8")) as { responsePath: string };
    fs.writeFileSync(reqObj.responsePath, JSON.stringify({ ok: true, output: "done", tokens: 500, cost_usd: 0.01 }));
    const res = await dispatchPromise;
    assert.equal(res.ok, true);
    assert.equal(res.tokens, 500);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Board server serves UI, state API, SSE stream, approve and STOP controls", async () => {
  const tmpRuns = fs.mkdtempSync(path.join(os.tmpdir(), "abould_board_"));
  const runId = "demo-20261221-1800";
  const runDir = path.join(tmpRuns, runId);
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(
    path.join(runDir, "state.json"),
    JSON.stringify({
      run: runId,
      project: "demo",
      stage: "APPROVE",
      loop: 0,
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      agents: { frontend: { status: "idle" } },
      tasks: {},
      bugs: {},
      budget: { usd: 0.1, minutes: 0.2, tokens: 1000 },
      awaiting_human: "plan_approval",
      blocked: null,
    }),
  );
  fs.writeFileSync(path.join(runDir, "events.jsonl"), JSON.stringify({ t: "18:00:00", type: "stage", stage: "APPROVE" }) + "\n");

  const server = createBoardServer(tmpRuns);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.ok((await htmlRes.text()).includes("Abould Autopilot"));

    const runsRes = await fetch(`${baseUrl}/api/runs`);
    const runsData = (await runsRes.json()) as { runs: Array<{ id: string }> };
    assert.equal(runsData.runs[0].id, runId);

    const approveRes = await fetch(`${baseUrl}/api/runs/${runId}/approve`, { method: "POST" });
    assert.equal(approveRes.status, 200);
    assert.ok(fs.existsSync(path.join(runDir, "APPROVED")));

    const stopRes = await fetch(`${baseUrl}/api/runs/${runId}/stop`, { method: "POST" });
    assert.equal(stopRes.status, 200);
    assert.ok(fs.existsSync(path.join(runDir, "STOP")));

    // Verify bug re-route & ledger endpoints
    fs.mkdirSync(path.join(runDir, "bugs"), { recursive: true });
    fs.writeFileSync(
      path.join(runDir, "bugs", "B01.json"),
      JSON.stringify({ id: "B01", finding: "F-01", severity: "high", where: "/orders", steps: [], expected: "", actual: "", evidence: [], suspect_files: [], owner: "backend", loop: 1, status: "sent" }),
    );
    const rerouteRes = await fetch(`${baseUrl}/api/runs/${runId}/bugs/B01/reroute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner: "frontend" }),
    });
    assert.equal(rerouteRes.status, 200);
    const rerouted = JSON.parse(fs.readFileSync(path.join(runDir, "bugs", "B01.json"), "utf-8")) as { owner: string };
    assert.equal(rerouted.owner, "frontend");

    const ledgerRes = await fetch(`${baseUrl}/api/ledger`);
    assert.equal(ledgerRes.status, 200);

    // Verify SSE endpoint returns initial snapshot
    const ctrl = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/events?run=${runId}`, { signal: ctrl.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body!.getReader();
    const chunk = await reader.read();
    const text = new TextDecoder().decode(chunk.value);
    assert.ok(text.includes("event: snapshot"));
    ctrl.abort();
  } finally {
    server.close();
    fs.rmSync(tmpRuns, { recursive: true, force: true });
  }
});
