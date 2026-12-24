import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { invokeAgent, loadPromptWithSafety } from "../agentRunner.ts";
import { choicePath, choicePrimary, colourOptionsPath, resolveChoice } from "../designChoices.ts";
import { formatStackSummary } from "../stack.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig } from "../types.ts";

const DEFAULT_BRAND: Record<string, string> = {
  primary: "#1C8A6A",
  secondary: "#DEA200",
  background: "#FEFEFE",
  card: "#FFFFFF",
  text: "#121212",
  text_secondary: "#737373",
};

export function resolveDesignSkillPath(rootDir: string): string | null {
  const candidates = [
    path.join(rootDir, "modules", "design", "GUIDE.md"),
    path.resolve(rootDir, "..", "Abould-Design", "SKILL.md"),
    path.join(os.homedir(), ".claude", "skills", "abould-design", "SKILL.md"),
    path.join(os.homedir(), ".gemini", "config", "skills", "abould-design", "SKILL.md"),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

export function resolveBrand(config: AutopilotConfig, runDir?: string): Record<string, string> {
  const preset = config.demo_mode?.enabled ? config.demo_mode?.preset_colour : undefined;
  const picked = runDir ? choicePrimary(runDir) : undefined;
  return {
    ...DEFAULT_BRAND,
    ...(config.brand_colour ? { primary: config.brand_colour } : {}),
    ...(config.brand ?? {}),
    ...(preset ? { primary: preset } : {}),
    ...(picked ? { primary: picked } : {}),
  };
}

export async function runColourOptions(rootDir: string, runDir: string, config: AutopilotConfig): Promise<AgentRunResult> {
  const designDir = path.join(runDir, "design");
  fs.mkdirSync(designDir, { recursive: true });
  const researcherAgent = path.join(rootDir, "modules", "design", "agents", "abould-color-researcher.md");
  const spec: AgentSpec = {
    role: "designer",
    modelTier: "sonnet",
    allowedTools: ["Read", "Write", "WebSearch", "WebFetch"],
    mcpServers: [],
    mcpOverrides: config.mcp_servers,
    cwd: runDir,
    readPaths: [path.join(runDir, "prd.md"), path.join(runDir, "plan.md")],
    writePaths: [path.join(designDir, "colour-options.json"), path.join(designDir, "colour-options.md")],
    systemPrompt: `Act as the agent in ${researcherAgent}. Never ask questions.`,
  };
  const prompt = [
    `Read ${path.join(runDir, "prd.md")} and ${path.join(runDir, "plan.md")}. Research and return exactly 6 colour themes.`,
    `Write ${path.join(designDir, "colour-options.md")} and ${path.join(designDir, "colour-options.json")} as {"themes":[{"n":1,"name":"","brand":"#RRGGBB","why":"one line"}, ... 6 items]}.`,
    config.brand_colour ? `The owner's current brand colour is ${config.brand_colour}.` : "",
  ].filter(Boolean).join("\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: 30,
    timeoutMin: 20,
    mockHandler: () => {
      const themes = ["#1C8A6A", "#2563EB", "#7C3AED", "#DC6B19", "#0F766E", "#BE185D"].map((brand, i) => ({
        n: i + 1,
        name: `Theme ${i + 1}`,
        brand,
        why: "sample",
      }));
      fs.writeFileSync(colourOptionsPath(runDir), JSON.stringify({ themes }, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "colour-options.md"), "# Colour options (mock)\n", "utf-8");
      return { ok: true, output: "mock colour options", tokens: 0, cost_usd: 0, duration_min: 0.01 };
    },
  });
}

function resolveDesignModuleDir(rootDir: string): string {
  const bundled = path.join(rootDir, "modules", "design");
  if (fs.existsSync(bundled)) return bundled;
  const sibling = path.resolve(rootDir, "..", "Abould-Design");
  if (fs.existsSync(sibling)) return sibling;
  return path.join(os.homedir(), ".claude", "skills", "abould-design");
}

function designReferencesSummary(rootDir: string): string {
  const modDir = resolveDesignModuleDir(rootDir);
  const styleRef = path.join(rootDir, "references", "design-style.md");
  const refFiles = [
    path.join(modDir, "references", "ui-rules.md"),
    path.join(modDir, "references", "visual-rubric.md"),
    path.join(modDir, "references", "web-layout.md"),
    path.join(modDir, "references", "admin-layout.md"),
    path.join(modDir, "references", "mobile-layout.md"),
    path.join(modDir, "references", "components.md"),
    path.join(modDir, "references", "fix-loop.md"),
  ];
  const parts: string[] = [];
  if (fs.existsSync(styleRef)) parts.push(fs.readFileSync(styleRef, "utf-8"));
  const existingRefs = refFiles.filter((p) => fs.existsSync(p));
  if (existingRefs.length > 0) {
    parts.push("## Bundled abould-design References & Agents (READ & APPLY)\n" + existingRefs.map((p) => `- ${p}`).join("\n"));
  }
  const agentsDir = path.join(modDir, "agents");
  if (fs.existsSync(agentsDir)) {
    parts.push(`Subagents folder: ${agentsDir} (use abould-color-researcher, abould-style-researcher, abould-foundation-researcher, abould-design-reviewer, abould-visual-judge, abould-ux-judge).`);
  }
  return parts.join("\n\n");
}

export function buildDesignerSpec(rootDir: string, runDir: string, config?: AutopilotConfig): AgentSpec {
  const designDir = path.join(runDir, "design");
  const skillPath = resolveDesignSkillPath(rootDir);
  const designerPrompt = loadPromptWithSafety(rootDir, "designer.md", { run_dir: runDir });
  const styleContract = config && config.design_style_file && fs.existsSync(path.resolve(config.design_style_file))
    ? "## OWNER STYLE FILE (overrides defaults)\n" + fs.readFileSync(path.resolve(config.design_style_file), "utf-8")
    : "";

  const base = [
    designerPrompt,
    skillPath ? `Primary design guide: Follow ${skillPath} (14-step workflow + Autopilot bridge) non-interactively.` : "Invoke `abould-design` non-interactively.",
    config?.stack ? `Target stack: ${formatStackSummary(config.stack)}.` : "",
    config ? `Brand palette (client theme wins): ${JSON.stringify(resolveBrand(config, runDir))}${config.single_palette ? ". SINGLE PALETTE: every chromatic colour must be a shade of the primary hue." : ""}` : "",
    designReferencesSummary(rootDir),
    styleContract,
    `Read ${path.join(runDir, "prd.md")}, ${path.join(runDir, "plan.md")}, ${path.join(runDir, "stack.json")}, and ${choicePath(runDir)}.`,
    `Write all outputs under ${designDir}/: tokens.json, screens.json, style-spec.md, foundations.md, quality-bar.md, sample-data.json, state.json, handoff.md, and preview/*.html + shots/*.png.`,
  ].filter(Boolean).join("\n\n");

  return {
    role: "designer",
    modelTier: "skill-default",
    allowedTools: ["Read", "Write", "Bash", "WebSearch", "WebFetch", "Agent", "FigmaMCP", "PlaywrightMCP"],
    mcpServers: ["figma", "playwright"],
    mcpOverrides: config?.mcp_servers,
    cwd: runDir,
    readPaths: [
      path.join(runDir, "prd.md"),
      path.join(runDir, "plan.md"),
      path.join(runDir, "stack.json"),
      choicePath(runDir),
      resolveDesignModuleDir(rootDir),
    ],
    writePaths: [
      path.join(designDir, "handoff.md"),
      path.join(designDir, "tokens.json"),
      path.join(designDir, "screens.json"),
      path.join(designDir, "sample-data.json"),
      path.join(designDir, "style-spec.md"),
      path.join(designDir, "foundations.md"),
      path.join(designDir, "quality-bar.md"),
      path.join(designDir, "state.json"),
      path.join(designDir, "mode.json"),
      path.join(designDir, "preview"),
      path.join(designDir, "shots"),
    ],
    systemPrompt: base,
  };
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(srcPath, destPath);
    else fs.copyFileSync(srcPath, destPath);
  }
}

export async function runDesigner(
  rootDir: string,
  runDir: string,
  config: AutopilotConfig,
  gateFeedback?: string,
): Promise<AgentRunResult> {
  const designDir = path.join(runDir, "design");
  fs.mkdirSync(path.join(designDir, "shots"), { recursive: true });

  if (config.design_dir && fs.existsSync(path.resolve(config.design_dir))) {
    copyDirRecursive(path.resolve(config.design_dir), designDir);
    return {
      ok: true,
      output: `Copied pre-built design artifacts from ${config.design_dir}`,
      tokens: 0,
      cost_usd: 0,
      duration_min: 0.01,
    };
  }

  const spec = buildDesignerSpec(rootDir, runDir, config);
  const brand = resolveBrand(config, runDir);
  const colour = brand.primary;
  const choice = resolveChoice(config, runDir);
  const configuredStyle = config.demo_mode?.enabled && config.demo_mode.preset_style ? config.demo_mode.preset_style : "auto";
  const style = choice.style !== "auto" ? choice.style : configuredStyle;

  const prompt = [
    `Run the bundled abould-design workflow non-interactively using ${resolveDesignModuleDir(rootDir)}.`,
    `Owner design-choice in ${choicePath(runDir)}: colour="${choice.colour}" (resolved primary "${colour}"), style="${style}".`,
    style === "auto"
      ? `Because style="auto", run abould-style-researcher against modules/design/references/styles.md and pick the strongest structural direction for this PRD; lock it in design/style-spec.md.`
      : `Build using structural direction "${style}" from modules/design/references/styles.md and lock its full screen-by-screen recipe in design/style-spec.md.`,
    config.stack ? `Target stack: ${formatStackSummary(config.stack)}.` : "",
    `Inputs: ${path.join(runDir, "prd.md")}, ${path.join(runDir, "plan.md")}, ${path.join(runDir, "stack.json")}.`,
    `Execution rules: Run Pilot Gate on the 3 hardest screens first (fresh abould-visual-judge + abould-ux-judge >= 3.7, zero H1-H12 hard fails) before building the full set.`,
    `If Figma MCP tools are available, run scripts/tokens.js, components.js, admin.js, generate.js, audit.js (0 errors) and 2 passing rounds of independent reviewers/judges.`,
    `If Figma MCP is absent, write ${path.join(designDir, "mode.json")} ({"mode":"local"}) and craft full-resolution interactive HTML screens in ${path.join(designDir, "preview")}/<slug>.html + index.html (with light/dark tokens, loading/empty/error/success states, split auth, 8/4 admin grid where applicable) + Playwright PNGs in ${path.join(designDir, "shots")}/ and judge them to >= 3.7.`,
    `Mandatory deliverables in ${designDir}/: tokens.json, screens.json, style-spec.md, foundations.md, quality-bar.md, sample-data.json, state.json, and handoff.md.`,
    gateFeedback ? `Fix these gate_design.py failures (do NOT lower the 3.7 bar):\n${gateFeedback}` : "",
  ].filter(Boolean).join("\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: Math.max(config.budget.max_minutes_design ?? config.budget.max_minutes_per_task, 45),
    mockHandler: () => {
      const prdText = fs.existsSync(path.join(runDir, "prd.md")) ? fs.readFileSync(path.join(runDir, "prd.md"), "utf-8") : "";
      const reqIds = Array.from(new Set(prdText.match(/\bR\d+\b/g) ?? ["R1"]));
      const effectiveStyle = style === "auto" ? "bento" : style;

      const tokens = {
        brand: colour,
        style: effectiveStyle,
        light: {
          bg: brand.background,
          surface: brand.card,
          text: brand.text,
          muted: brand.text_secondary,
          primary: colour,
          primary_strong: "#136650",
          border: "#DCE5E1",
        },
        dark: {
          bg: "#0F1412",
          surface: "#171D1A",
          text: "#F2F5F4",
          muted: "#A3ADA9",
          primary: colour,
          primary_strong: "#5FD0AE",
          border: "#27302C",
        },
        spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
        radius: { sm: 6, md: 10, lg: 14 },
      };

      const screens = {
        screens: [
          { name: "Login", nodeId: "1:10", route: "/login", requirements: reqIds.slice(0, 2) },
          { name: "Menu", nodeId: "1:20", route: "/", requirements: reqIds },
          { name: "Cart", nodeId: "1:30", route: "/cart", requirements: reqIds },
          { name: "Orders", nodeId: "1:40", route: "/orders", requirements: reqIds },
          { name: "Admin", nodeId: "1:50", route: "/admin", requirements: reqIds },
        ],
      };

      const designState = {
        step: 14,
        auditErrors: 0,
        pilotGate: { web: "passed" },
        judges: {
          defect: { passStreak: 2 },
          visual: { passStreak: 2, average: 4.2 },
          ux: { passStreak: 2 },
        },
        openFindings: [],
        prototypeUrl: "https://www.figma.com/proto/mock-abould-autopilot",
      };

      fs.mkdirSync(path.join(designDir, "preview"), { recursive: true });
      const previewCss = `:root{--bg:${brand.background};--surface:${brand.card};--text:${brand.text};--muted:${brand.text_secondary};--primary:${colour};--primary-strong:#136650;--border:#DCE5E1}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:Poppins,Inter,sans-serif;padding:24px}.shell{display:grid;grid-template-columns:248px 1fr;gap:24px}.card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:18px}`;
      for (const sc of screens.screens as Array<Record<string, unknown>>) {
        const slug = String(sc.name).toLowerCase().replace(/[^a-z0-9]+/g, "-");
        sc.preview = `preview/${slug}.html`;
        fs.writeFileSync(
          path.join(designDir, "preview", `${slug}.html`),
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${sc.name} — ${effectiveStyle}</title><style>${previewCss}</style></head><body><div class="shell"><aside class="card"><strong>${config.project}</strong><p>Style: ${effectiveStyle}</p></aside><main class="card"><h1>${sc.name}</h1><p>States: loading | empty | error | success</p></main></div></body></html>\n`,
          "utf-8",
        );
      }
      fs.writeFileSync(
        path.join(designDir, "preview", "index.html"),
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Design Gallery (${effectiveStyle})</title><style>${previewCss}</style></head><body><h1>Abould Design Gallery (${effectiveStyle})</h1><p>Light/Dark Tokens · 4 States · >=3.7 Visual Bar</p></body></html>\n`,
        "utf-8",
      );
      fs.writeFileSync(path.join(designDir, "mode.json"), JSON.stringify({ mode: "local" }, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "tokens.json"), JSON.stringify(tokens, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "screens.json"), JSON.stringify(screens, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "sample-data.json"), JSON.stringify({ items: [{ id: "m1", name: "Masala Chai", priceInr: 20 }] }, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "state.json"), JSON.stringify(designState, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "style-spec.md"), `# Style Spec (${effectiveStyle})\n\n- Brand: ${colour}\n- Layout recipes: Split auth, Sidebar 8/4 admin overview, 12-col web grid\n- States: loading, empty, error, success\n`, "utf-8");
      fs.writeFileSync(path.join(designDir, "foundations.md"), `# Foundations\n\n- Contrast >= 4.5:1 (3:1 bold 16px+ CTA)\n- Spacing: 4/8 grid (4, 8, 16, 24, 32)\n- Type scale: 5 levels + tabular-nums\n`, "utf-8");
      fs.writeFileSync(path.join(designDir, "quality-bar.md"), `# Quality Bar (abould-design)\n\n- Minimum DESIGN average: 3.7 / 5.0\n- Zero H1–H12 hard fails across light and dark modes\n`, "utf-8");
      fs.writeFileSync(path.join(designDir, "handoff.md"), `# Design Handoff\n\n- Brand: ${colour}\n- Style: ${effectiveStyle}\n- Visual Score: 4.2 / 5.0 (2 consecutive independent rounds passed)\n- States: loading, empty, error, success covered per screen.\n`, "utf-8");

      return { ok: true, output: "abould-design produced tokens, foundations, style-spec, previews, state.json (>=3.7), and handoff.md", tokens: 2100, cost_usd: 0.04, duration_min: 0.04 };
    },
  });
}
