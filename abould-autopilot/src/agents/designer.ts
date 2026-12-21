import fs from "node:fs";
import path from "node:path";
import { invokeAgent } from "../agentRunner.ts";
import type { AgentRunResult, AgentSpec, AutopilotConfig } from "../types.ts";
import { choicePath, choicePrimary, colourOptionsPath, resolveChoice } from "../designChoices.ts";

const DEFAULT_BRAND: Record<string, string> = {
  primary: "#1C8A6A",
  secondary: "#DEA200",
  background: "#FEFEFE",
  card: "#FFFFFF",
  text: "#121212",
  text_secondary: "#737373",
};

export function resolveBrand(config: AutopilotConfig, runDir?: string): Record<string, string> {
  const preset = config.demo_mode?.enabled ? config.demo_mode?.preset_colour : undefined;
  const picked = runDir ? choicePrimary(runDir) : undefined; // owner's / researched theme colour wins
  return { ...DEFAULT_BRAND, ...(config.brand_colour ? { primary: config.brand_colour } : {}), ...(config.brand ?? {}), ...(preset ? { primary: preset } : {}), ...(picked ? { primary: picked } : {}) };
}

/** Research 6 colour themes for this product (bundled colour researcher), before the one-time ask. */
export async function runColourOptions(rootDir: string, runDir: string, config: AutopilotConfig): Promise<AgentRunResult> {
  const designDir = path.join(runDir, "design");
  fs.mkdirSync(designDir, { recursive: true });
  const spec: AgentSpec = {
    role: "designer",
    modelTier: "sonnet",
    allowedTools: ["Read", "Write", "WebSearch", "WebFetch"],
    mcpServers: [],
    cwd: runDir,
    readPaths: [path.join(runDir, "prd.md"), path.join(runDir, "plan.md")],
    writePaths: [path.join(designDir, "colour-options.json"), path.join(designDir, "colour-options.md")],
    systemPrompt: `Act as the agent in ${path.join(rootDir, "modules/design/agents/abould-color-researcher.md")}. Never ask questions.`,
  };
  const prompt = [
    `Read ${path.join(runDir, "prd.md")} and ${path.join(runDir, "plan.md")}. Research and return exactly 6 colour themes as in your instructions.`,
    `Write ${path.join(designDir, "colour-options.md")} (full report) and ${path.join(designDir, "colour-options.json")} as {"themes":[{"n":1,"name":"","brand":"#RRGGBB","why":"one line"}, ... 6 items, rank order]}.`,
    config.brand_colour ? `The owner's current brand colour is ${config.brand_colour}; do not repeat its hue as a theme unless it truly fits.` : "",
  ].filter(Boolean).join("\n");
  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: 30,
    timeoutMin: 20,
    mockHandler: () => {
      const themes = ["#1C8A6A", "#2563EB", "#7C3AED", "#DC6B19", "#0F766E", "#BE185D"].map((brand, i) => ({ n: i + 1, name: `Theme ${i + 1}`, brand, why: "sample" }));
      fs.writeFileSync(colourOptionsPath(runDir), JSON.stringify({ themes }, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "colour-options.md"), "# Colour options (mock)\n", "utf-8");
      return { ok: true, output: "mock colour options", tokens: 0, cost_usd: 0, duration_min: 0.01 };
    },
  });
}

function styleText(rootDir: string, config: AutopilotConfig): string {
  const parts = [fs.readFileSync(path.join(rootDir, "references", "design-style.md"), "utf-8")];
  if (config.design_style_file && fs.existsSync(path.resolve(config.design_style_file))) {
    parts.push("## OWNER STYLE FILE (overrides the defaults above)\n" + fs.readFileSync(path.resolve(config.design_style_file), "utf-8"));
  }
  return parts.join("\n\n");
}

export function buildDesignerSpec(rootDir: string, runDir: string, config?: AutopilotConfig): AgentSpec {
  const designDir = path.join(runDir, "design");
  return {
    role: "designer",
    modelTier: "skill-default",
    allowedTools: ["Read", "Write", "Bash", "WebSearch", "Agent"],
    mcpServers: ["figma"],
    cwd: runDir,
    readPaths: [path.join(runDir, "prd.md"), path.join(runDir, "plan.md")],
    writePaths: [
      path.join(designDir, "handoff.md"),
      path.join(designDir, "tokens.json"),
      path.join(designDir, "screens.json"),
      path.join(designDir, "sample-data.json"),
    ],
    systemPrompt: [
      `Follow ${path.join(rootDir, "modules/design/GUIDE.md")} non-interactively.`,
      config ? `Brand palette (use exactly, client theme wins): ${JSON.stringify(resolveBrand(config, runDir))}${config.single_palette ? ". SINGLE PALETTE: every chromatic colour must be a shade of the primary hue." : ""}` : "",
      config ? "House design style:\n" + styleText(rootDir, config) : "",
      `Read ${path.join(runDir, "prd.md")} and ${path.join(runDir, "plan.md")}.`,
      `Write all outputs under ${designDir}/ including handoff.md, sample-data.json, tokens.json, and screens.json.`,
    ].filter(Boolean).join("\n"),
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

  // Pre-baked design support (recommended in PDF section 10 for the 10-min stage demo)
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
  const style = choice.style !== "auto" ? choice.style : config.demo_mode?.enabled ? (config.demo_mode.preset_style ?? "bento") : "bento";
  const prompt = [
    `Run the design module (${path.join(rootDir, "modules/design/GUIDE.md")}) non-interactively, following its Autopilot bridge. The owner's pick is in ${choicePath(runDir)} (colour "${choice.colour}", style "${choice.style}"); resolved primary colour: "${colour}"${choice.style === "auto" ? "; style is auto: choose the best-fitting style from the 20-style catalogue and record why in style-spec.md" : `; style key: "${style}"`}.`,
    `Input: ${path.join(runDir, "prd.md")} and ${path.join(runDir, "plan.md")}.`,
    `Figma is optional. If Figma tools are present use them; if not (the normal case), draw the design locally with AI as the Figma substitute: per screen a self-contained ${path.join(designDir, "preview")}/<slug>.html in the chosen style (tokens inlined, real sample data, light and dark), a board ${path.join(designDir, "preview", "index.html")}, and PNG shots in ${path.join(designDir, "shots")} via the Playwright tools when available. Write ${path.join(designDir, "style-spec.md")} (the chosen style's recipe: surfaces, radius, type, navigation, signature element, per-screen layout) and ${path.join(designDir, "foundations.md")}. Developers will build to these previews, so make them exact.`,
    `Write ${path.join(designDir, "tokens.json")} and ${path.join(designDir, "screens.json")}; each screen entry also has "preview": "preview/<slug>.html".`,
    `tokens.json shape: {brand, style, light{bg,surface,text,muted,primary,primary_strong,border}, dark{...same keys}, spacing{}, radius{}}. screens.json: {"screens":[{"name","route","requirements":["R1"]}]}. handoff.md must describe loading, empty, error and success states for each screen.`,
    gateFeedback ? `Fix these gate_design.py failures:\n${gateFeedback}` : "",
  ].filter(Boolean).join("\n");

  return invokeAgent(config.execution_mode, spec, prompt, {
    maxTurns: config.budget.max_turns_per_task,
    timeoutMin: config.budget.max_minutes_design,
    mockHandler: () => {
      const prdText = fs.existsSync(path.join(runDir, "prd.md")) ? fs.readFileSync(path.join(runDir, "prd.md"), "utf-8") : "";
      const reqIds = Array.from(new Set(prdText.match(/\bR\d+\b/g) ?? ["R1"]));
      const tokens = {
        brand: colour,
        style,
        light: {
          bg: brand.background,
          surface: brand.card,
          text: brand.text,
          muted: brand.text_secondary,
          primary: colour,
          primary_strong: "#146B52",
          border: "#E6E9E8",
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
        judges: {
          defect: { passStreak: 2 },
          visual: { passStreak: 2, average: 4.1 },
          ux: { passStreak: 2 },
        },
        openFindings: [],
        prototypeUrl: "https://www.figma.com/proto/mock-abould-autopilot",
      };

      fs.mkdirSync(path.join(designDir, "preview"), { recursive: true });
      for (const sc of screens.screens as Array<Record<string, unknown>>) {
        const slug = String(sc.name).toLowerCase().replace(/[^a-z0-9]+/g, "-");
        sc.preview = `preview/${slug}.html`;
        fs.writeFileSync(path.join(designDir, "preview", `${slug}.html`), `<!doctype html><html><body style="margin:0;background:${brand.background};color:${brand.text};font-family:system-ui"><h1 style="padding:24px;color:${colour}">${String(sc.name)}</h1></body></html>`, "utf-8");
      }
      fs.writeFileSync(path.join(designDir, "preview", "index.html"), `<!doctype html><html><body><h1>${style} - all screens</h1></body></html>`, "utf-8");
      fs.writeFileSync(path.join(designDir, "style-spec.md"), `# Style spec\n\nStyle: ${style}\nPrimary: ${colour}\nSurfaces, radius, type and navigation follow tokens.json; one signature element per screen.\n`, "utf-8");
      fs.writeFileSync(path.join(designDir, "foundations.md"), `# Foundations\n\nSpacing 4/8/16/24/32, radius 6/10/14, AA contrast.\n`, "utf-8");
      fs.writeFileSync(path.join(designDir, "mode.json"), JSON.stringify({ mode: "local" }), "utf-8");
      fs.writeFileSync(path.join(designDir, "tokens.json"), JSON.stringify(tokens, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "screens.json"), JSON.stringify(screens, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "sample-data.json"), JSON.stringify({ items: [{ id: "m1", name: "Masala Chai", priceInr: 20 }] }, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "state.json"), JSON.stringify(designState, null, 2), "utf-8");
      fs.writeFileSync(path.join(designDir, "handoff.md"), `# Design Handoff\n\n- Brand: ${colour}\n- Style: ${style}\n- Every screen has loading, empty, error and success states.\n- Buttons: brand fill, bold 16px labels; links use primary_strong.\n`, "utf-8");

      return { ok: true, output: "Designer produced tokens.json, screens.json, handoff.md", tokens: 2100, cost_usd: 0.04, duration_min: 0.04 };
    },
  });
}
