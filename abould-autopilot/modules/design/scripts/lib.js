// Shared helpers. A use_figma call = `const CFG={...};` + this file + one step file.
const FAM = CFG.font || 'Inter';
const STYLES = (await figma.listAvailableFontsAsync()).filter(f => f.fontName.family === FAM).map(f => f.fontName.style);
if (!STYLES.length) throw new Error('Font not available in Figma: ' + FAM);
const WEIGHT = s => [s, s.replace(/([a-z])([A-Z])/, '$1 $2'), s.replace(' ', ''), 'Medium', 'Regular'].find(x => STYLES.includes(x)) || STYLES[0];
for (const s of ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold']) await figma.loadFontAsync({ family: FAM, style: WEIGHT(s) });

const V = {}, ST = {};
const reload = async () => {
  for (const v of await figma.variables.getLocalVariablesAsync('COLOR')) V[v.name] = v;
  for (const s of await figma.getLocalTextStylesAsync()) ST[s.name] = s;
};
await reload();

const hex = h => { const n = parseInt(h.replace('#', ''), 16); return { r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255 }; };
// Bound paint with the resolved colour as its base, or it can render black.
const paint = (name, node) => {
  const v = V[name]; if (!v) throw new Error('Missing colour variable ' + name);
  const c = v.resolveForConsumer(node).value;
  return figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: c.r, g: c.g, b: c.b }, opacity: c.a === undefined ? 1 : c.a }, 'color', v);
};
const page = async name => {
  let p = figma.root.children.find(x => x.name === name);
  if (!p) { p = figma.createPage(); p.name = name; }
  await p.loadAsync(); return p;
};
// Auto layout frame. o: dir 'row'|'col', gap, p, px, py, r, w, h ('fill'|'hug'|number), bg, line, main, cross, at
const box = (parent, name, o = {}) => {
  const f = figma.createFrame(); f.name = name; f.fills = [];
  if (o.at !== undefined) parent.insertChild(o.at, f); else parent.appendChild(f);
  f.layoutMode = o.dir === 'row' ? 'HORIZONTAL' : 'VERTICAL';
  f.itemSpacing = o.gap === undefined ? 8 : o.gap;
  f.paddingTop = f.paddingBottom = o.py !== undefined ? o.py : (o.p || 0);
  f.paddingLeft = f.paddingRight = o.px !== undefined ? o.px : (o.p || 0);
  f.cornerRadius = o.r || 0;
  if (o.main) f.primaryAxisAlignItems = o.main;
  if (o.cross) f.counterAxisAlignItems = o.cross;
  if (o.bg) f.fills = [paint(o.bg, f)];
  if (o.line) { f.strokes = [paint('border/default', f)]; f.strokeWeight = 1; }
  size(f, o.w === undefined ? (parent.layoutMode && parent.layoutMode !== 'NONE' ? 'fill' : 'hug') : o.w, o.h === undefined ? 'hug' : o.h);
  return f;
};
const size = (n, w, h) => {
  const auto = n.parent && n.parent.layoutMode && n.parent.layoutMode !== 'NONE';
  if (typeof w === 'number' || typeof h === 'number') n.resize(typeof w === 'number' ? w : Math.max(n.width, 1), typeof h === 'number' ? h : Math.max(n.height, 1));
  const set = (k, v) => { const mode = typeof v === 'number' ? 'FIXED' : v.toUpperCase(); if (mode === 'FILL' && !auto) return; if (mode === 'HUG' && n.type !== 'TEXT' && n.layoutMode === 'NONE') return; n[k] = mode; };
  set('layoutSizingHorizontal', w); set('layoutSizingVertical', h);
};
// A screen of fixed size. Always create screens with this: setting auto layout after resize makes a frame collapse to its content.
const screen = (parent, name, w = 390, h = 844, bg = 'bg/app') => {
  const f = figma.createFrame(); f.name = name; parent.appendChild(f);
  f.layoutMode = 'VERTICAL'; f.itemSpacing = 0; f.resize(w, h); f.primaryAxisSizingMode = 'FIXED'; f.counterAxisSizingMode = 'FIXED';
  f.fills = [paint(bg, f)]; f.clipsContent = true; return f;
};
const text = async (parent, chars, style, colour = 'text/primary', o = {}) => {
  const s = ST[style]; if (!s) throw new Error('Missing text style ' + style);
  await figma.loadFontAsync(s.fontName);
  const t = figma.createText(); t.fontName = s.fontName; t.characters = String(chars);
  await t.setTextStyleIdAsync(s.id); parent.appendChild(t); t.fills = [paint(colour, t)];
  if (o.fill) { t.layoutSizingHorizontal = 'FILL'; t.textAutoResize = 'HEIGHT'; }
  if (o.center) t.textAlignHorizontal = 'CENTER';
  return t;
};
const component = async name => {
  const p = await page('Components');
  const c = p.findOne(n => (n.type === 'COMPONENT' || n.type === 'COMPONENT_SET') && n.name === name);
  if (!c) throw new Error('Component not built yet: ' + name); return c;
};
// use(parent, 'Button', {Variant:'Primary'}, {Label:'Save'})
const use = async (parent, name, variant = {}, props = {}) => {
  const c = await component(name);
  const main = c.type === 'COMPONENT_SET' ? (c.children.find(k => Object.entries(variant).every(([a, b]) => k.name.includes(a + '=' + b))) || c.defaultVariant) : c;
  const i = main.createInstance(); parent.appendChild(i);
  const keys = Object.keys(i.componentProperties), set = {};
  for (const [k, v] of Object.entries(props)) { const key = keys.find(x => x === k || x.startsWith(k + '#')); if (key) set[key] = String(v); }
  if (Object.keys(set).length) i.setProperties(set);
  return i;
};
const icon = async (parent, name, colour = 'text/primary', px = 20) => {
  const i = (await component('Icon/' + name)).createInstance(); parent.appendChild(i);
  if (px !== i.width) i.rescale(px / i.width);
  recolour(i, colour); return i;
};
const recolour = (node, colour) => {
  for (const d of node.findAll(() => true)) {
    if ('strokes' in d && d.strokes.length) d.strokes = [paint(colour, d)];
    if ('fills' in d && Array.isArray(d.fills) && d.fills.some(q => q.visible !== false && q.type === 'SOLID')) d.fills = [paint(colour, d)];
  }
};
// Re-read every bound colour for the node's current mode (needed after switching modes).
const refresh = root => {
  let n = 0;
  for (const d of [root, ...root.findAll(() => true)]) for (const k of ['fills', 'strokes']) {
    const list = d[k]; if (!Array.isArray(list) || !list.length) continue;
    let changed = false;
    const next = list.map(q => {
      const id = q.boundVariables && q.boundVariables.color && q.boundVariables.color.id;
      const v = id && Object.values(V).find(x => x.id === id); if (!v) return q;
      const c = v.resolveForConsumer(d).value; changed = true;
      return figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: c.r, g: c.g, b: c.b }, opacity: c.a === undefined ? 1 : c.a }, 'color', v);
    });
    if (changed) { try { d[k] = next; n++; } catch (e) {} }
  }
  return n;
};
