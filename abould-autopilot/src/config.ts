import fs from "node:fs";
import path from "node:path";
import type { AutopilotConfig, BudgetConfig } from "./types.ts";

const DEFAULT_BUDGET: BudgetConfig = {
  max_parallel_dev_agents: 3,
  max_turns_per_task: 60,
  max_minutes_per_task: 30,
  max_fix_loops_per_bug: 3,
  max_total_loops: 5,
  max_parallel_testers: 2,
  max_usd_per_run: 40,
  max_usd_design: 25,
  max_minutes_design: 60,
};

function stripInlineComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === "#" && !inSingle && !inDouble) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line.trimEnd();
}

function parseScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === "" || s === "null" || s === "~") return null;
  if (s === "true") return true;
  if (s === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  if (s.startsWith("[") && s.endsWith("]")) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(",").map((part) => parseScalar(part));
  }
  if (s.startsWith("{") && s.endsWith("}")) {
    const inner = s.slice(1, -1).trim();
    const obj: Record<string, unknown> = {};
    if (!inner) return obj;
    for (const pair of inner.split(",")) {
      const idx = pair.indexOf(":");
      if (idx !== -1) {
        obj[pair.slice(0, idx).trim()] = parseScalar(pair.slice(idx + 1));
      }
    }
    return obj;
  }
  return s;
}

/**
 * Lightweight deterministic YAML subset parser (supports maps, lists, inline objects/arrays, scalars).
 * Avoids external runtime dependencies while parsing autopilot.yaml cleanly.
 */
export function parseSimpleYaml(text: string): Record<string, unknown> {
  const rawLines = text.split(/\r?\n/);
  const lines: Array<{ indent: number; content: string }> = [];
  for (const raw of rawLines) {
    const cleaned = stripInlineComment(raw);
    if (!cleaned.trim()) continue;
    const indent = cleaned.length - cleaned.trimStart().length;
    lines.push({ indent, content: cleaned.trimStart() });
  }

  let idx = 0;

  function parseBlock(minIndent: number): unknown {
    if (idx >= lines.length) return {};
    if (lines[idx].content.startsWith("- ")) {
      const arr: unknown[] = [];
      while (idx < lines.length && lines[idx].indent === minIndent && lines[idx].content.startsWith("- ")) {
        const itemText = lines[idx].content.slice(2).trim();
        idx++;
        if (!itemText) {
          arr.push(parseBlock(minIndent + 2));
        } else if (itemText.includes(":") && !itemText.startsWith('"') && !itemText.startsWith("'")) {
          const obj: Record<string, unknown> = {};
          const colon = itemText.indexOf(":");
          const k = itemText.slice(0, colon).trim();
          const v = itemText.slice(colon + 1).trim();
          obj[k] = v ? parseScalar(v) : {};
          arr.push(obj);
        } else {
          arr.push(parseScalar(itemText));
        }
      }
      return arr;
    }

    const obj: Record<string, unknown> = {};
    while (idx < lines.length && lines[idx].indent >= minIndent) {
      const cur = lines[idx];
      if (cur.indent > minIndent) break;
      if (cur.content.startsWith("- ")) break;
      const colon = cur.content.indexOf(":");
      if (colon === -1) {
        idx++;
        continue;
      }
      const key = cur.content.slice(0, colon).trim();
      const rest = cur.content.slice(colon + 1).trim();
      idx++;
      if (rest !== "") {
        obj[key] = parseScalar(rest);
      } else if (idx < lines.length && lines[idx].indent > cur.indent) {
        obj[key] = parseBlock(lines[idx].indent);
      } else {
        obj[key] = {};
      }
    }
    return obj;
  }

  const parsed = parseBlock(0);
  return (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed))
    ? (parsed as Record<string, unknown>)
    : {};
}

export function loadConfig(configPath: string, overrides?: Partial<AutopilotConfig>): AutopilotConfig {
  const absPath = path.resolve(configPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Config file not found: ${absPath}`);
  }
  const rawText = fs.readFileSync(absPath, "utf-8");
  const raw = rawText.trim().startsWith("{")
    ? (JSON.parse(rawText) as Record<string, unknown>)
    : parseSimpleYaml(rawText);

  const rawBudget = (raw.budget as Partial<BudgetConfig> | undefined) ?? {};
  const budget: BudgetConfig = {
    max_parallel_dev_agents: Math.min(5, Math.max(1, Number(rawBudget.max_parallel_dev_agents ?? DEFAULT_BUDGET.max_parallel_dev_agents))),
    max_turns_per_task: Number(rawBudget.max_turns_per_task ?? DEFAULT_BUDGET.max_turns_per_task),
    max_minutes_per_task: Number(rawBudget.max_minutes_per_task ?? DEFAULT_BUDGET.max_minutes_per_task),
    max_fix_loops_per_bug: Number(rawBudget.max_fix_loops_per_bug ?? DEFAULT_BUDGET.max_fix_loops_per_bug),
    max_total_loops: Number(rawBudget.max_total_loops ?? DEFAULT_BUDGET.max_total_loops),
    max_parallel_testers: Math.min(5, Math.max(1, Number(rawBudget.max_parallel_testers ?? DEFAULT_BUDGET.max_parallel_testers))),
    max_usd_per_run: Number(rawBudget.max_usd_per_run ?? DEFAULT_BUDGET.max_usd_per_run),
    max_usd_design: Number(rawBudget.max_usd_design ?? DEFAULT_BUDGET.max_usd_design),
    max_minutes_design: Number(rawBudget.max_minutes_design ?? DEFAULT_BUDGET.max_minutes_design),
  };

  const config: AutopilotConfig = {
    project: String(overrides?.project ?? raw.project ?? "abould-app"),
    prd_path: String(overrides?.prd_path ?? raw.prd_path ?? ""),
    execution_mode: (overrides?.execution_mode ?? raw.execution_mode ?? "cli") as AutopilotConfig["execution_mode"],
    design_dir: overrides?.design_dir ?? (raw.design_dir ? String(raw.design_dir) : undefined),
    brand_colour: raw.brand_colour ? String(raw.brand_colour) : "#1C8A6A",
    brand_logo: raw.brand_logo ? String(raw.brand_logo) : undefined,
    brand: (raw.brand as Record<string, string> | undefined) ?? undefined,
    single_palette: Boolean(raw.single_palette),
    design_style_file: raw.design_style_file ? String(raw.design_style_file) : undefined,
    design: {
      colour: String((raw.design as Record<string, unknown> | undefined)?.colour ?? "ask"),
      style: String((raw.design as Record<string, unknown> | undefined)?.style ?? "ask"),
    },
    ask_timeout_min: raw.ask_timeout_min === undefined ? 45 : Number(raw.ask_timeout_min),
    budget,
    human_checkpoints: Array.isArray(raw.human_checkpoints)
      ? (raw.human_checkpoints as Array<"plan" | "release">)
      : ["release"],
    demo_mode: (raw.demo_mode as AutopilotConfig["demo_mode"]) ?? {},
    notify: (raw.notify as AutopilotConfig["notify"]) ?? {
      notify_on: ["human_wait", "bug", "stuck", "release_ready"],
    },
    stack_override: (raw.stack_override as Record<string, string> | undefined) ?? undefined,
    env_file: raw.env_file ? String(raw.env_file) : undefined,
  };

  if (!config.prd_path) {
    throw new Error("autopilot.yaml must specify prd_path (or pass --prd)");
  }
  return config;
}
