import fs from "node:fs";
import path from "node:path";
import type { AutopilotConfig } from "./types.ts";

/** The 20-style catalogue of the bundled design module (modules/design/references/styles.md). */
export const STYLES: Array<{ key: string; name: string; signature: string }> = [
  { key: "editorial", name: "Athletic Editorial", signature: "Huge type over full-bleed photos, hairlines" },
  { key: "telemetry", name: "Instrument Telemetry", signature: "Dot-matrix numbers, segmented gauges" },
  { key: "expressive", name: "Expressive Blocks", signature: "Big tonal shapes, pill buttons" },
  { key: "bento", name: "Modular Bento", signature: "Unequal tiles, one metric per tile" },
  { key: "aura", name: "Aura Data", signature: "Borderless, grain, glow, halo rings" },
  { key: "glass", name: "Liquid Glass", signature: "Translucent capsules and sheets" },
  { key: "tactile", name: "Tactile Hardware", signature: "Raised and inset surfaces, dials" },
  { key: "organic", name: "Calm Organic", signature: "Warm light, blobs, line illustration" },
  { key: "poster", name: "Poster Collage", signature: "Hard overlaps, halftone, stickers" },
  { key: "brutalist", name: "Structural Brutalist", signature: "2px borders, offset shadows, visible grid" },
  { key: "atlas", name: "Body Atlas", signature: "Flat dark sheets around one 3D figure" },
  { key: "brief", name: "Daily Brief", signature: "One column, sentence headline with number chips" },
  { key: "chart", name: "Chart Canvas", signature: "Edge-to-edge charts with a scrubber" },
  { key: "cinematic", name: "Cinematic Coach", signature: "Full-bleed video, floating dock" },
  { key: "gallery", name: "Open Gallery", signature: "No containers, serif headings, huge light numbers" },
  { key: "timeline", name: "Day Timeline", signature: "Whole day on one time rail" },
  { key: "terrain", name: "Terrain Relief", signature: "Isometric landscape, bottom sheet" },
  { key: "companion", name: "Companion Character", signature: "Chunky cards, original soft-3D mascot" },
  { key: "still", name: "Studio Still-Life", signature: "White canvas, cut-out product photography" },
  { key: "trophy", name: "Trophy Metals", signature: "Quiet flat UI, 3D metal milestones" },
];

export interface DesignChoice {
  colour: string; // "theme-N" | "#RRGGBB" | "auto"
  style: string; // style key | "auto"
  source: "owner" | "config" | "auto";
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function choicePath(runDir: string): string {
  return path.join(runDir, "design-choice.json");
}

export function colourOptionsPath(runDir: string): string {
  return path.join(runDir, "design", "colour-options.json");
}

/** Does this run still need the owner (or auto) to pick colour/style? */
export function needsDesignAsk(config: AutopilotConfig, runDir: string): boolean {
  if (fs.existsSync(choicePath(runDir))) return false;
  const d = config.design ?? {};
  return (d.colour ?? "ask") === "ask" || (d.style ?? "ask") === "ask";
}

function cleanColour(v: unknown): string {
  const s = String(v ?? "auto").trim();
  if (HEX.test(s)) return s.toUpperCase();
  const m = /^theme-?([1-6])$/i.exec(s) ?? /^([1-6])$/.exec(s);
  return m ? `theme-${m[1]}` : "auto";
}

function cleanStyle(v: unknown): string {
  const s = String(v ?? "auto").trim().toLowerCase();
  if (STYLES.some((x) => x.key === s)) return s;
  const byName = STYLES.find((x) => x.name.toLowerCase() === s);
  return byName ? byName.key : "auto";
}

/** Reads the owner's answer, or resolves one from config/auto and writes it down. */
export function resolveChoice(config: AutopilotConfig, runDir: string): DesignChoice {
  const file = choicePath(runDir);
  if (fs.existsSync(file)) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf-8"));
      return { colour: cleanColour(raw.colour), style: cleanStyle(raw.style), source: "owner" };
    } catch {
      /* fall through to config/auto */
    }
  }
  const d = config.design ?? {};
  const configured = (d.colour ?? "ask") !== "ask" || (d.style ?? "ask") !== "ask";
  const choice: DesignChoice = {
    colour: (d.colour ?? "ask") === "ask" ? "auto" : cleanColour(d.colour),
    style: (d.style ?? "ask") === "ask" ? "auto" : cleanStyle(d.style),
    source: configured ? "config" : "auto",
  };
  fs.writeFileSync(file, JSON.stringify(choice, null, 2), "utf-8");
  return choice;
}

interface Theme { n: number; name?: string; brand?: string; why?: string }

export function readThemes(runDir: string): Theme[] {
  try {
    const j = JSON.parse(fs.readFileSync(colourOptionsPath(runDir), "utf-8"));
    return Array.isArray(j.themes) ? (j.themes as Theme[]) : [];
  } catch {
    return [];
  }
}

/** Primary colour the choice resolves to, or undefined when the designer decides. */
export function choicePrimary(runDir: string): string | undefined {
  const f = choicePath(runDir);
  if (!fs.existsSync(f)) return undefined;
  let c: string;
  try {
    c = cleanColour(JSON.parse(fs.readFileSync(f, "utf-8")).colour);
  } catch {
    return undefined;
  }
  if (HEX.test(c)) return c;
  const themes = readThemes(runDir);
  const n = c === "auto" ? 1 : Number(c.replace("theme-", ""));
  const t = themes.find((x) => Number(x.n) === n) ?? themes[n - 1];
  return t?.brand && HEX.test(t.brand) ? t.brand : undefined;
}

/** Markdown block added to requirements-ask.md. */
export function designAskText(config: AutopilotConfig, runDir: string): string {
  const themes = readThemes(runDir);
  const lines: string[] = ["## Design: pick once, then the run never asks again", ""];
  const d = config.design ?? {};
  if ((d.colour ?? "ask") === "ask") {
    lines.push("### Colour theme (6 researched for this product)");
    if (themes.length) {
      for (const t of themes) lines.push(`${t.n}. ${t.name ?? "Theme"} ${t.brand ?? ""} - ${t.why ?? ""}`.trim());
      lines.push("Full light and dark palettes: design/colour-options.md");
    } else lines.push("(options could not be researched; the designer will choose and record why)");
    lines.push("", `Or keep your own brand colour: ${config.brand_colour ?? "#1C8A6A"} (put that hex in the answer).`, "");
  }
  if ((d.style ?? "ask") === "ask") {
    lines.push("### Style (20 to choose from)");
    STYLES.forEach((s, i) => lines.push(`${i + 1}. ${s.key}: ${s.name} - ${s.signature}`));
    lines.push("");
  }
  lines.push(
    `Answer by creating ${choicePath(runDir)} like {"colour": "theme-2", "style": "glass"}.`,
    'Use "auto" for either field to let the designer decide. If you skip this, the run chooses automatically when you create REQUIREMENTS_DONE.',
    "",
  );
  return lines.join("\n");
}

/** Short, readable summary of the chosen stack for the ask (read-only unless the owner overrides). */
export function stackAskText(runDir: string): string {
  try {
    const st = JSON.parse(fs.readFileSync(path.join(runDir, "stack.json"), "utf-8"));
    const layers = Object.entries(st.layers ?? {}).map(([k, v]) => `- ${k}: ${v}`).join("\n");
    return `## Tech stack and architecture (chosen automatically; full reasoning in stack.md)

Shape: ${st.shape ?? "?"}
${layers}

Happy with it? Do nothing. To change a layer, create ${path.join(runDir, "stack-override.json")} like {"mobile":"flutter","db":"firebase"}; the stack and the key list are then redone once.
`;
  } catch {
    return "";
  }
}
