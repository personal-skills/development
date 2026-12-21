// Answer the one planned ask from the terminal:  npm run answer [-- <run-dir>]
// Lists the colour themes and 20 styles, writes design-choice.json (and stack-override.json) and REQUIREMENTS_DONE.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { STYLES, readThemes } from "./designChoices.ts";

const root = path.resolve(import.meta.dirname ?? ".", "..");
function waitingRuns(): string[] {
  const base = path.join(root, "runs");
  if (!fs.existsSync(base)) return [];
  return fs.readdirSync(base).map((d) => path.join(base, d)).filter((d) => fs.existsSync(path.join(d, "requirements-ask.md")) && !fs.existsSync(path.join(d, "REQUIREMENTS_DONE")));
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let run = process.argv[2] ? path.resolve(process.argv[2]) : waitingRuns().sort().pop();
if (!run) {
  console.log("No run is waiting for an answer.");
  process.exit(0);
}
console.log(fs.readFileSync(path.join(run, "requirements-ask.md"), "utf-8"));
const themes = readThemes(run);
const colour = (await rl.question(`Colour (1-${themes.length || 6} for a theme, #RRGGBB for your own, Enter = auto): `)).trim();
const style = (await rl.question("Style (key or number 1-20, Enter = auto): ")).trim();
const stackChange = (await rl.question('Change the stack? JSON like {"mobile":"flutter"} or Enter to keep: ')).trim();
rl.close();
const styleKey = /^\d+$/.test(style) ? (STYLES[Number(style) - 1]?.key ?? "auto") : style || "auto";
const colourVal = /^[1-6]$/.test(colour) ? `theme-${colour}` : colour || "auto";
fs.writeFileSync(path.join(run, "design-choice.json"), JSON.stringify({ colour: colourVal, style: styleKey }, null, 2));
if (stackChange) fs.writeFileSync(path.join(run, "stack-override.json"), stackChange);
console.log("\nKeys: put them in the project's .env first (never paste them here). Anything missing is mocked and flagged.");
fs.writeFileSync(path.join(run, "REQUIREMENTS_DONE"), new Date().toISOString());
console.log("Done. The run continues.");
