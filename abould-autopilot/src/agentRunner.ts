import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { runViaAntigravity } from "./adapters/antigravity.ts";
import { runViaDirectApi } from "./adapters/directApi.ts";
import type { AgentRunResult, AgentSpec, ExecutionMode } from "./types.ts";

const MODEL_MAP: Record<AgentSpec["modelTier"], string> = {
  opus: process.env.ABOULD_MODEL_OPUS ?? "claude-opus-5-5",
  sonnet: process.env.ABOULD_MODEL_SONNET ?? "claude-sonnet-5-5",
  haiku: process.env.ABOULD_MODEL_HAIKU ?? "claude-haiku-5-5",
  "skill-default": process.env.ABOULD_MODEL_SONNET ?? "claude-sonnet-5-5",
};

/**
 * MCP servers for headless agents. Built-ins: playwright (npx @playwright/mcp) and figma
 * (only when ABOULD_FIGMA_MCP_URL is set, e.g. the Figma desktop MCP URL). Anything in
 * ~/.config/abould-autopilot/mcp.json ({"mcpServers": {...}}) is merged in and wins.
 */
export function buildMcpServers(names: string[]): Record<string, unknown> {
  const builtin: Record<string, unknown> = {
    playwright: { command: "npx", args: ["-y", "@playwright/mcp@latest", "--headless"] },
  };
  if (process.env.ABOULD_FIGMA_MCP_URL) {
    builtin.figma = { type: "http", url: process.env.ABOULD_FIGMA_MCP_URL };
  }
  let user: Record<string, unknown> = {};
  const userPath = path.join(process.env.HOME ?? "", ".config", "abould-autopilot", "mcp.json");
  try {
    if (fs.existsSync(userPath)) {
      user = (JSON.parse(fs.readFileSync(userPath, "utf-8")).mcpServers ?? {}) as Record<string, unknown>;
    }
  } catch {
    user = {};
  }
  const out: Record<string, unknown> = {};
  for (const n of names) {
    const cfg = user[n] ?? builtin[n];
    if (cfg) out[n] = cfg;
  }
  return out;
}

/** Allowed-tool list with MCP servers allowed at server level (mcp__<name>). */
function toolList(spec: AgentSpec, servers: Record<string, unknown>): string[] {
  const tools = spec.allowedTools.filter((t) => !/MCP$/.test(t));
  for (const n of Object.keys(servers)) tools.push(`mcp__${n}`);
  return Array.from(new Set(tools));
}

export function loadPromptWithSafety(rootDir: string, promptFile: string, vars: Record<string, string> = {}): string {
  const promptPath = path.join(rootDir, "prompts", promptFile);
  const safetyPath = path.join(rootDir, "prompts", "safety_block.md");
  let text = fs.existsSync(promptPath) ? fs.readFileSync(promptPath, "utf-8") : "";
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{${k}}`, v);
  }
  if (fs.existsSync(safetyPath)) {
    text += "\n\n## SAFETY BLOCK\n" + fs.readFileSync(safetyPath, "utf-8");
  }
  return text;
}

async function runViaSdk(spec: AgentSpec, prompt: string, maxTurns: number, timeoutMs: number): Promise<AgentRunResult> {
  const started = Date.now();
  try {
    // Dynamic import so repo works even if @anthropic-ai/claude-agent-sdk is not installed
    const sdk = (await import("@anthropic-ai/claude-agent-sdk")) as unknown as {
      query?: (opts: Record<string, unknown>) => AsyncIterable<Record<string, unknown>>;
    };
    if (typeof sdk.query !== "function") {
      throw new Error("Claude Agent SDK query() function not found");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let output = "";
    let tokens = 0;
    let costUsd = 0;

    try {
      for await (const msg of sdk.query({
        prompt,
        options: {
          cwd: spec.cwd,
          model: MODEL_MAP[spec.modelTier],
          systemPrompt: { type: "preset", preset: "claude_code", append: spec.systemPrompt },
          allowedTools: toolList(spec, buildMcpServers(spec.mcpServers)),
          mcpServers: buildMcpServers(spec.mcpServers),
          settingSources: ["user", "project"],
          maxTurns,
          abortController: controller,
        },
      })) {
        if (msg.type === "result") {
          output = String(msg.result ?? output);
          const usage = (msg.usage as Record<string, number> | undefined) ?? {};
          tokens = Number(usage.input_tokens ?? 0) + Number(usage.output_tokens ?? 0);
          costUsd = Number(msg.total_cost_usd ?? 0);
        }
      }
    } finally {
      clearTimeout(timer);
    }

    return {
      ok: true,
      output,
      tokens,
      cost_usd: costUsd,
      duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
    };
  } catch (err) {
    return {
      ok: false,
      output: "",
      tokens: 0,
      cost_usd: 0,
      duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runViaCli(spec: AgentSpec, prompt: string, maxTurns: number, timeoutMs: number): Promise<AgentRunResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    const args = [
      "-p",
      prompt,
      "--output-format",
      "json",
      "--model",
      MODEL_MAP[spec.modelTier],
      "--max-turns",
      String(maxTurns),
    ];
    if (spec.systemPrompt) {
      // Role instructions + safety block must reach the headless agent.
      args.push("--append-system-prompt", spec.systemPrompt);
    }
    const servers = buildMcpServers(spec.mcpServers);
    if (Object.keys(servers).length > 0) {
      fs.mkdirSync(spec.cwd, { recursive: true });
      const mcpPath = path.join(spec.cwd, `.mcp-${spec.role}.json`);
      fs.writeFileSync(mcpPath, JSON.stringify({ mcpServers: servers }, null, 2), "utf-8");
      args.push("--mcp-config", mcpPath);
    }
    const tools = toolList(spec, servers);
    if (tools.length > 0) {
      args.push("--allowedTools", tools.join(","));
    }

    const child = spawn("claude", args, {
      cwd: spec.cwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, CI: "true" },
    });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
    }, timeoutMs);

    child.stdout.on("data", (d: Buffer) => {
      stdout += d.toString("utf-8");
    });
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString("utf-8");
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        output: "",
        tokens: 0,
        cost_usd: 0,
        duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
        error: err.message,
      });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      let tokens = 0;
      let costUsd = 0;
      let resultText = stdout;
      try {
        const parsed = JSON.parse(stdout) as Record<string, unknown>;
        resultText = String(parsed.result ?? stdout);
        const usage = (parsed.usage as Record<string, number> | undefined) ?? {};
        tokens = Number(usage.input_tokens ?? 0) + Number(usage.output_tokens ?? 0);
        costUsd = Number(parsed.total_cost_usd ?? 0);
      } catch {
        // plain output fallback
      }
      resolve({
        ok: code === 0,
        output: resultText,
        tokens,
        cost_usd: costUsd,
        duration_min: Number(((Date.now() - started) / 60000).toFixed(3)),
        error: code === 0 ? undefined : stderr || `claude exited ${code}`,
      });
    });
  });
}

export async function invokeAgent(
  mode: ExecutionMode,
  spec: AgentSpec,
  prompt: string,
  options: { maxTurns: number; timeoutMin: number; mockHandler?: () => Promise<AgentRunResult> | AgentRunResult },
): Promise<AgentRunResult> {
  if (mode === "mock") {
    if (options.mockHandler) {
      return await options.mockHandler();
    }
    return { ok: true, output: `[mock] ${spec.role} completed`, tokens: 1200, cost_usd: 0.01, duration_min: 0.02 };
  }
  const timeoutMs = Math.max(10_000, options.timeoutMin * 60_000);
  if (mode === "sdk") {
    return runViaSdk(spec, prompt, options.maxTurns, timeoutMs);
  }
  if (mode === "antigravity") {
    return runViaAntigravity(spec, prompt, timeoutMs);
  }
  if (mode === "direct-api") {
    return runViaDirectApi(spec, prompt, timeoutMs);
  }
  return runViaCli(spec, prompt, options.maxTurns, timeoutMs);
}
