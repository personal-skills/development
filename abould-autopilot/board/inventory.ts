import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveMcpServers } from "../src/mcp.ts";

export interface SkillInventoryItem {
  id: string;
  name: string;
  description: string;
  sourcePath: string;
  existsLocally: boolean;
  installedClaude: boolean;
  installedAntigravity: boolean;
  hasHooks: boolean;
  agentsCount: number;
  category: "orchestrator" | "design" | "qa" | "ui" | "workflow";
}

export interface AgentRosterItem {
  id: string;
  name: string;
  source: string;
  installedClaude: boolean;
}

function parseFrontmatter(mdText: string): { name?: string; description?: string; hasHooks: boolean } {
  const m = mdText.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return { hasHooks: false };
  const body = m[1];
  const name = body.match(/^name:\s*["']?([^"'\n]+)["']?/m)?.[1]?.trim();
  const description = body.match(/^description:\s*["']?([^"'\n]+)["']?/m)?.[1]?.trim();
  const hasHooks = /^hooks:/m.test(body);
  return { name, description, hasHooks };
}

function commandExists(cmd: string): boolean {
  try {
    const checker = process.platform === "win32" ? "where" : "which";
    execFileSync(checker, [cmd], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function getSkillDefinitions(projectRoot: string) {
  const workspaceRoot = path.resolve(projectRoot, "..");
  return [
    {
      id: "abould-autopilot",
      dir: projectRoot,
      category: "orchestrator" as const,
      agentsDir: path.join(projectRoot, "agents"),
    },
    {
      id: "abould-autopilot-task-to-pr",
      dir: path.join(projectRoot, "skills", "abould-autopilot-task-to-pr"),
      category: "workflow" as const,
      agentsDir: "",
    },
    {
      id: "abould-design",
      dir: fs.existsSync(path.join(workspaceRoot, "Abould-Design", "SKILL.md"))
        ? path.join(workspaceRoot, "Abould-Design")
        : path.join(projectRoot, "modules", "design"),
      category: "design" as const,
      agentsDir: path.join(projectRoot, "modules", "design", "agents"),
    },
    {
      id: "abould-autotest",
      dir: fs.existsSync(path.join(workspaceRoot, "Abould-QA-Skill", "abould-autotest", "SKILL.md"))
        ? path.join(workspaceRoot, "Abould-QA-Skill", "abould-autotest")
        : path.join(projectRoot, "modules", "autotest"),
      category: "qa" as const,
      agentsDir: "",
    },
    {
      id: "personal-skills",
      dir: path.join(workspaceRoot, "personal-skills"),
      category: "ui" as const,
      agentsDir: "",
    },
  ];
}

export function getSkillsInventory(projectRoot: string): {
  skills: SkillInventoryItem[];
  agents: AgentRosterItem[];
} {
  const claudeSkillsDir = path.join(os.homedir(), ".claude", "skills");
  const geminiSkillsDir = path.join(os.homedir(), ".gemini", "config", "skills");
  const claudeAgentsDir = path.join(os.homedir(), ".claude", "agents");

  const defs = getSkillDefinitions(projectRoot);
  const skills: SkillInventoryItem[] = defs.map((def) => {
    const skillMd = fs.existsSync(path.join(def.dir, "SKILL.md"))
      ? path.join(def.dir, "SKILL.md")
      : path.join(def.dir, "GUIDE.md");
    const existsLocally = fs.existsSync(skillMd);
    const meta = existsLocally ? parseFrontmatter(fs.readFileSync(skillMd, "utf-8")) : { hasHooks: false };
    const agentsCount = def.agentsDir && fs.existsSync(def.agentsDir)
      ? fs.readdirSync(def.agentsDir).filter((f) => f.endsWith(".md")).length
      : 0;
    return {
      id: def.id,
      name: meta.name ?? def.id,
      description: meta.description ?? (existsLocally ? "Skill markdown present" : "Not cloned locally"),
      sourcePath: def.dir,
      existsLocally,
      installedClaude: fs.existsSync(path.join(claudeSkillsDir, def.id, "SKILL.md")),
      installedAntigravity: fs.existsSync(path.join(geminiSkillsDir, def.id, "SKILL.md")),
      hasHooks: meta.hasHooks,
      agentsCount,
      category: def.category,
    };
  });

  const agents: AgentRosterItem[] = [];
  const seen = new Set<string>();
  for (const def of defs) {
    if (!def.agentsDir || !fs.existsSync(def.agentsDir)) continue;
    for (const f of fs.readdirSync(def.agentsDir).sort()) {
      if (!f.endsWith(".md") || seen.has(f)) continue;
      seen.add(f);
      agents.push({
        id: f.replace(/\.md$/, ""),
        name: f.replace(/\.md$/, ""),
        source: def.id,
        installedClaude: fs.existsSync(path.join(claudeAgentsDir, f)),
      });
    }
  }

  return { skills, agents };
}

export function readSkillDocument(projectRoot: string, skillId: string): string | null {
  const match = getSkillDefinitions(projectRoot).find((d) => d.id === skillId);
  if (!match) return null;
  const skillMd = fs.existsSync(path.join(match.dir, "SKILL.md"))
    ? path.join(match.dir, "SKILL.md")
    : path.join(match.dir, "GUIDE.md");
  if (!fs.existsSync(skillMd)) return null;
  return fs.readFileSync(skillMd, "utf-8");
}

export function getEnvironmentHealth(projectRoot: string) {
  const templatesDir = path.join(projectRoot, "templates");
  const examplesDir = path.join(projectRoot, "examples");

  const templates = fs.existsSync(templatesDir)
    ? fs.readdirSync(templatesDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : [];
  const prds = fs.existsSync(examplesDir)
    ? fs.readdirSync(examplesDir).filter((f) => f.endsWith(".md")).map((f) => `examples/${f}`)
    : [];

  let claudeLoggedIn = false;
  try {
    const out = execFileSync("claude", ["auth", "status"], { encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"], timeout: 3000 });
    claudeLoggedIn = Boolean(JSON.parse(out)?.loggedIn);
  } catch {
    claudeLoggedIn = false;
  }

  const mcpServers = resolveMcpServers(["playwright", "figma"], projectRoot);

  return {
    tools: {
      node: commandExists("node"),
      python3: commandExists("python3"),
      git: commandExists("git"),
      claude: commandExists("claude"),
      claudeLoggedIn,
      flutter: commandExists("flutter"),
      adb: commandExists("adb"),
      xcrun: commandExists("xcrun"),
    },
    envKeys: {
      ANTHROPIC_API_KEY: Boolean(process.env.ANTHROPIC_API_KEY),
      GEMINI_API_KEY: Boolean(process.env.GEMINI_API_KEY),
      OPENAI_API_KEY: Boolean(process.env.OPENAI_API_KEY),
      FIGMA_ACCESS_TOKEN: Boolean(process.env.FIGMA_ACCESS_TOKEN),
      ABOULD_OPS_CONTROL_DIR: Boolean(process.env.ABOULD_OPS_CONTROL_DIR),
    },
    mcpServers: Object.keys(mcpServers),
    templates,
    prds,
  };
}
