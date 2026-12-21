import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { STYLES, choicePrimary, needsDesignAsk, resolveChoice, designAskText } from "../../src/designChoices.ts";
import { resolveBrand } from "../../src/agents/designer.ts";
import type { AutopilotConfig } from "../../src/types.ts";

const cfg = (design?: { colour?: string; style?: string }) =>
  ({ project: "t", prd_path: "x", execution_mode: "cli", brand_colour: "#1C8A6A", design } as unknown as AutopilotConfig);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "dc-"));

test("catalogue has 20 unique styles", () => {
  assert.equal(STYLES.length, 20);
  assert.equal(new Set(STYLES.map((s) => s.key)).size, 20);
});

test("asks by default, not when fixed or already answered", () => {
  const d = tmp();
  assert.equal(needsDesignAsk(cfg(), d), true);
  assert.equal(needsDesignAsk(cfg({ colour: "auto", style: "glass" }), d), false);
  fs.writeFileSync(path.join(d, "design-choice.json"), JSON.stringify({ colour: "theme-2", style: "glass" }));
  assert.equal(needsDesignAsk(cfg(), d), false);
});

test("owner's theme-N resolves to that theme's brand colour and wins", () => {
  const d = tmp();
  fs.mkdirSync(path.join(d, "design"));
  fs.writeFileSync(path.join(d, "design", "colour-options.json"), JSON.stringify({ themes: [{ n: 1, brand: "#111111" }, { n: 2, brand: "#2563EB" }] }));
  fs.writeFileSync(path.join(d, "design-choice.json"), JSON.stringify({ colour: "theme-2", style: "Liquid Glass" }));
  assert.equal(choicePrimary(d), "#2563EB");
  assert.equal(resolveBrand(cfg(), d).primary, "#2563EB");
  assert.deepEqual(resolveChoice(cfg(), d), { colour: "theme-2", style: "glass", source: "owner" });
});

test("no answer: auto picks theme 1 and the designer picks the style; never blocks", () => {
  const d = tmp();
  fs.mkdirSync(path.join(d, "design"));
  fs.writeFileSync(path.join(d, "design", "colour-options.json"), JSON.stringify({ themes: [{ n: 1, brand: "#0F766E" }] }));
  const c = resolveChoice(cfg(), d);
  assert.deepEqual(c, { colour: "auto", style: "auto", source: "auto" });
  assert.equal(choicePrimary(d), "#0F766E");
  assert.match(designAskText(cfg(), d), /20 to choose from/);
});

test("bad hex or unknown style falls back to auto", () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, "design-choice.json"), JSON.stringify({ colour: "#12", style: "nope" }));
  const c = resolveChoice(cfg(), d);
  assert.equal(c.colour, "auto");
  assert.equal(c.style, "auto");
});
