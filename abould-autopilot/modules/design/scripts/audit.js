// Read-only quality check. Stand-alone (do not prepend lib.js); changes nothing. CFG: {font, pages:[names], space:[0,4,8,12,16,20,24,32,40,48,64], radius:[0,2,4,8,12,16,24,32], mobileTarget:44, webTarget:32, expectScreens:[names], checkLinks:false (true after prototype wiring), skipPages:[names that are not designs]}
const SPACE = CFG.space || [0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 56, 64, 80, 96];
const errors = {}, warnings = {};
const add = (bag, kind, node, note) => { const b = bag[kind] || (bag[kind] = { count: 0, examples: [] }); b.count++; if (b.examples.length < 12) b.examples.push((node ? node.id + ' ' + node.name : '') + (note ? ' — ' + note : '')); };
const lum = c => { const f = x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
const over = (top, a, under) => ({ r: top.r * a + under.r * (1 - a), g: top.g * a + under.g * (1 - a), b: top.b * a + under.b * (1 - a) });
const visibleFills = n => Array.isArray(n.fills) ? n.fills.filter(f => f.visible !== false && (f.opacity === undefined || f.opacity > 0)) : [];
const inside = (outer, box) => outer && box && outer.x <= box.x + 0.5 && outer.y <= box.y + 0.5 && outer.x + outer.width >= box.x + box.width - 0.5 && outer.y + outer.height >= box.y + box.height - 0.5;
const same = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.01;
const BACKDROP = ['RECTANGLE', 'ELLIPSE', 'FRAME', 'INSTANCE', 'COMPONENT'];
// Nearest ancestor (or the node itself) below the screen that matches.
const up = (n, screen, test) => { for (let a = n; a && a !== screen; a = a.parent) if (test(a)) return a; return null; };
// Background colour behind a node: covering sibling shapes and parent fills. null when it sits on an image, gradient or scrim.
const behind = (n, screen, fg) => {
  const box = n.absoluteBoundingBox, icon = up(n, screen, x => /icon/i.test(x.name));
  for (let child = n, p = n.parent; p && p.type !== 'PAGE'; child = p, p = p.parent) {
    for (const k of p.children.slice(0, Math.max(0, p.children.indexOf(child))).reverse()) {
      if (k.visible === false || !BACKDROP.includes(k.type) || !inside(k.absoluteBoundingBox, box)) continue;
      const f = visibleFills(k); if (!f.length) continue;
      if (f.some(x => x.type !== 'SOLID') || k.name === 'Scrim') return null;
      const top = f[f.length - 1], o = (top.opacity === undefined ? 1 : top.opacity) * (k.opacity === undefined ? 1 : k.opacity);
      if (o < 0.95) continue;
      if (fg && icon && up(k, screen, x => x === icon) && same(top.color, fg)) continue; // parts of one icon
      return top.color;
    }
    const f = visibleFills(p); if (f.some(x => x.type !== 'SOLID')) return null;
    if (f.length) { const top = f[f.length - 1]; const o = top.opacity === undefined ? 1 : top.opacity; if (o >= 0.95) return top.color; const u = behind(p, screen); return u ? over(top.color, o, u) : null; }
    if (p === screen) break;
  }
  return { r: 1, g: 1, b: 1 };
};
// True when a full-screen scrim is painted above the node, so the node is dimmed behind a dialog or sheet.
const under = (n, scrim) => {
  const path = x => { const out = []; for (; x && x.type !== 'PAGE'; x = x.parent) out.unshift(x); return out; };
  const a = path(n), b = path(scrim); let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return i > 0 && i < a.length && i < b.length && a[i - 1].children.indexOf(a[i]) < a[i - 1].children.indexOf(b[i]);
};
const fade = (n, screen) => { let o = 1; for (let a = n; a && a !== screen; a = a.parent) if (a.opacity !== undefined) o *= a.opacity; return o; };
const ratio = (fg, bg, layer = 1) => { const o = (fg.opacity === undefined ? 1 : fg.opacity) * layer; const x = lum(over(fg.color, o, bg)), y = lum(bg); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// Desktop console checks: stretched tables, copied data, repeated photos, missing back, blank panels, unlabelled charts, loud destructive buttons.
const consoleChecks = (s, all, hasScrim) => {
  const sb = s.absoluteBoundingBox; if (!sb || sb.width < 1200) return;
  const bounds = n => (n.type === 'TEXT' && n.absoluteRenderBounds) || n.absoluteBoundingBox;
  const shown = (n, root) => { for (let a = n; a && a !== root; a = a.parent) if (a.visible === false) return false; return true; };
  const imageOf = n => Array.isArray(n.fills) && (n.fills.find(f => f.type === 'IMAGE' && f.visible !== false) || {}).imageHash;
  const leaf = n => n.type === 'TEXT' || n.type === 'INSTANCE' || !!imageOf(n) || !('children' in n);
  const content = root => root.findAll(n => shown(n, root) && leaf(n) && bounds(n));
  // Largest blank run between merged intervals.
  const blank = list => { list.sort((a, b) => a[0] - b[0]); let end = list.length ? list[0][1] : 0, gap = 0; for (const [a, b] of list) { if (a - end > gap) gap = a - end; if (b > end) end = b; } return gap; };
  for (const g of [s, ...all]) {
    if (!('children' in g) || g.children.length < 4) continue;
    const boxes = g.children.filter(k => k.visible !== false && 'children' in k && k.absoluteBoundingBox && k.absoluteBoundingBox.width >= 400 && k.absoluteBoundingBox.height >= 24 && k.absoluteBoundingBox.height <= 120);
    if (boxes.length < 4) continue;
    const w = boxes[0].absoluteBoundingBox.width, rows = boxes.filter(k => Math.abs(k.absoluteBoundingBox.width - w) <= 2);
    if (rows.length < 4) continue;
    let stretched = 0, worst = 0; const numbers = new Map(), photos = new Map();
    for (const row of rows) {
      const leaves = content(row);
      const gap = blank(leaves.map(n => [bounds(n).x, bounds(n).x + bounds(n).width]));
      if (gap > w * 0.3) { stretched++; worst = Math.max(worst, gap); }
      const texts = leaves.flatMap(n => n.type === 'TEXT' ? [n] : n.findAll ? n.findAll(k => k.type === 'TEXT') : []);
      // The record's name is everything in the leftmost text column; its data is the rest.
      const minX = Math.min(...texts.map(t => bounds(t).x)), lead = [], rest = [];
      for (const t of texts.sort((a, b) => bounds(a).y - bounds(b).y || bounds(a).x - bounds(b).x)) (bounds(t).x <= minX + 8 ? lead : rest).push(t);
      const nums = rest.sort((a, b) => bounds(a).x - bounds(b).x).map(t => t.characters).join(' | ').match(/\d[\d,.]*/g) || [];
      const who = lead.map(t => t.characters).join(' / ');
      if (nums.length >= 2) { const key = nums.join('|'); if (numbers.has(key) && numbers.get(key) !== who) add(errors, 'records with identical numbers', row, who + ' = ' + numbers.get(key) + ' (' + key + ') in ' + s.name); else numbers.set(key, who); }
      for (const h of new Set([row, ...row.findAll(n => shown(n, row))].map(imageOf).filter(Boolean))) photos.set(h, (photos.get(h) || 0) + 1);
    }
    if (stretched >= rows.length / 2) add(errors, 'table or row stretched with a blank middle', g, Math.round(worst) + ' of ' + Math.round(w) + ' px in ' + s.name);
    for (const n of photos.values()) if (n >= 3) add(errors, 'same photo on several records', g, n + ' rows in ' + s.name);
  }
  if (/detail|editor/i.test(s.name) && !hasScrim && !all.some(n => /breadcrumb|back/i.test(n.name))) add(errors, 'sub-page without back or breadcrumb', s);
  const inNav = n => { for (let a = n; a && a !== s; a = a.parent) if (/side ?bar|\bnav|rail/i.test(a.name)) return true; return false; };
  for (const p of all) {
    const b = p.absoluteBoundingBox;
    if (/chart|graph|sparkline/i.test(p.name) && !/icon/i.test(p.name) && !(p.findAll && p.findAll(k => k.type === 'TEXT').length >= 2)) add(warnings, 'chart without labels', p, s.name);
    if (!b || b.height < 300 || b.width < 300 || !('children' in p) || p.type === 'INSTANCE' && inNav(p) || inNav(p) || imageOf(p)) continue;
    if (!(Array.isArray(p.fills) && p.fills.some(f => f.visible !== false)) && !(p.strokes && p.strokes.length)) continue;
    const spans = content(p).map(n => [bounds(n).y, bounds(n).y + bounds(n).height]).sort((x, y) => x[0] - y[0]); if (!spans.length) continue;
    if (spans[0][0] - b.y > b.height * 0.2) continue; // centred on purpose
    const band = blank([...spans, [b.y + b.height, b.y + b.height]]);
    if (band > b.height * 0.4) add(warnings, 'panel mostly blank', p, Math.round(band) + ' of ' + Math.round(b.height) + ' px in ' + s.name);
  }
  if (!hasScrim) for (const n of all) {
    if (!/button|delete|unpublish|remove|deactivate/i.test(n.name) || n.type === 'TEXT') continue;
    const f = Array.isArray(n.fills) && n.fills.find(x => x.type === 'SOLID' && x.visible !== false && (x.opacity === undefined || x.opacity > 0.8));
    if (f && f.color.r > 0.6 && f.color.g < 0.45 && f.color.b < 0.45) add(errors, 'solid destructive button outside a dialog', n, s.name);
  }
};
let fingerprint = 0; const found = [];
for (const p of figma.root.children) {
  if (CFG.pages.includes(p.name) || (CFG.skipPages || []).includes(p.name) || /^(Components|Thumbnail|Options|Rough|Page \d+)$|v\d+\.\d+|Not in plan/i.test(p.name)) continue;
  await p.loadAsync(); if (p.children.some(n => n.type === 'FRAME' || n.type === 'SECTION')) add(errors, 'design page not audited', null, p.name);
}
// A theme copy must hold the same screens as its source page.
for (const name of CFG.pages) {
  const m = name.match(/^(.*) — (Light|Dark)$/); if (!m) continue;
  const a = figma.root.children.find(x => x.name === m[1]), b = figma.root.children.find(x => x.name === name); if (!a || !b) continue;
  await a.loadAsync(); await b.loadAsync();
  const names = p => p.findAll(n => n.type === 'FRAME' && /^(iPhone|Browser) · /.test(n.name)).map(n => n.name);
  const have = names(b); for (const n of names(a)) if (!have.includes(n)) add(errors, 'screen missing in theme copy', null, n + ' in ' + name);
}
for (const name of CFG.pages) {
  const p = figma.root.children.find(x => x.name === name); if (!p) { add(errors, 'missing page', null, name); continue; }
  await p.loadAsync();
  const isWeb = /Admin|Web|Site/i.test(name);
  const overlaps = list => { for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) add(errors, 'overlapping frames', a, 'with ' + b.id + ' ' + b.name); } };
  overlaps(p.children.filter(n => 'width' in n));
  for (const n of p.children) { if (n.type === 'SECTION') overlaps(n.children.filter(k => 'width' in k)); else if (n.type !== 'FRAME') add(errors, 'loose layer on page', n, name); }
  const screens = p.findAll(n => n.type === 'FRAME' && (n.parent.type === 'SECTION' || n.parent.type === 'PAGE' || /^(iPhone|Browser) · /.test(n.parent.name)) && !/^(iPhone|Browser) · /.test(n.name));
  const ctas = {};
  for (const s of screens) {
    found.push(s.name); const sb = s.absoluteBoundingBox;
    if (!/^(iPhone|Browser) · /.test(s.parent.name)) add(errors, 'screen without device frame', s);
    const all = s.findAll(n => { let a = n; while (a !== s) { if (a.visible === false) return false; a = a.parent; } return true; });
    fingerprint += all.length;
    let lowest = 0, primaries = 0; const logos = new Map();
    const scrims = all.filter(n => n.name === 'Scrim' && n.absoluteBoundingBox && n.absoluteBoundingBox.width >= sb.width * 0.9 && n.absoluteBoundingBox.height >= sb.height * 0.9);
    consoleChecks(s, all, scrims.length > 0);
    const dimmed = n => scrims.some(x => under(n, x));
    // Text on text, and components partly covering each other.
    for (const box of [s, ...all]) {
      if (!box.children || box.type === 'BOOLEAN_OPERATION') continue;
      const kids = box.children.filter(k => k.visible !== false && (k.type === 'TEXT' || k.type === 'INSTANCE') && k.absoluteBoundingBox && !dimmed(k));
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const a = kids[i].absoluteBoundingBox, b = kids[j].absoluteBoundingBox;
        if (Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) <= 1 || Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) <= 1) continue;
        if (kids[i].type === 'TEXT' && kids[j].type === 'TEXT') add(errors, 'overlapping text', kids[i], 'with ' + kids[j].id + ' in ' + s.name);
        else if (!inside(a, b) && !inside(b, a) && kids[i].layoutPositioning !== 'ABSOLUTE' && kids[j].layoutPositioning !== 'ABSOLUTE') add(warnings, 'overlapping components', kids[i], 'with ' + kids[j].id + ' in ' + s.name);
      }
    }
    const hits = (x, y) => x && y && Math.min(x.x + x.width, y.x + y.width) - Math.max(x.x, y.x) > 1 && Math.min(x.y + x.height, y.y + y.height) - Math.max(x.y, y.y) > 1;
    const within = (n, o) => !!up(n, s, x => x === o);
    const controls = all.filter(n => /^(Button(?! area)|Social( button|\/)|Icon button|Textfield|Tab bar)/i.test(n.name) && !dimmed(n));
    for (const o of all.filter(n => /^(Toast|Banner|Snackbar)/i.test(n.name) && !dimmed(n)))
      for (const c of controls) if (!within(c, o) && !within(o, c) && hits(o.absoluteBoundingBox, c.absoluteBoundingBox)) add(errors, 'overlay covers a control', o, c.name + ' in ' + s.name);
    const texts = all.filter(n => n.type === 'TEXT');
    const words = n => (n.type === 'TEXT' ? [n] : n.findAll ? n.findAll(k => k.type === 'TEXT') : []).map(t => t.characters).join(' ');
    for (const n of all) {
      if (!/checkbox|toggle|switch|radio/i.test(n.name) || !n.componentProperties) continue;
      const on = Object.entries(n.componentProperties).some(([k, v]) => v.value === true ? /checked|selected|^on/i.test(k) : /^(checked|selected|on|true|yes)$/i.test(String(v.value)));
      if (on && /terms|consent|marketing|newsletter|offers|promotion|subscribe|i agree|add-on/i.test(words(n.parent))) add(errors, 'consent or paid option already ticked', n, s.name);
    }
    const choice = re => all.find(n => n.type === 'INSTANCE' && /button/i.test(n.name) && re.test(words(n).trim()));
    const accept = choice(/^(accept|allow)( all)?( cookies)?$/i);
    if (accept && texts.some(t => /cookie/i.test(t.characters))) {
      const reject = choice(/^(reject|decline)( all)?( cookies)?$/i), v = n => n && n.componentProperties.Variant && n.componentProperties.Variant.value;
      if (!reject || v(reject) !== v(accept)) add(errors, 'reject is not as easy as accept', accept, s.name);
    }
    // Images: missing file, or too small for its box.
    for (const n of [s, ...all]) for (const f of visibleFills(n)) {
      if (f.type !== 'IMAGE') continue;
      const img = f.imageHash && figma.getImageByHash(f.imageHash);
      if (!img) { add(errors, 'missing image', n, s.name); continue; }
      const size = await img.getSizeAsync();
      if (f.scaleMode === 'FILL' && (size.width < n.width - 1 || size.height < n.height - 1)) add(warnings, 'image too small for its box', n, size.width + 'x' + size.height + ' in ' + s.name);
    }
    for (const n of [s, ...all]) {
      const b = n.absoluteBoundingBox; if (!b) continue;
      if (n.parent === s && b.y + b.height - sb.y > lowest) lowest = b.y + b.height - sb.y;
      if (n.parent === s && (b.x < sb.x - 1 || b.x + b.width > sb.x + sb.width + 1 || b.y + b.height > sb.y + sb.height + 1) && n.name !== 'Scrim') add(errors, 'layer outside screen', n, s.name);
      let inst = false; { let a = n.parent; while (a && a !== s) { if (a.type === 'INSTANCE') inst = true; a = a.parent; } }
      if (n.type === 'TEXT') {
        if (!inst && (n.textStyleId === '' || n.textStyleId === figma.mixed)) add(errors, 'text without style', n, s.name);
        if (n.fontName !== figma.mixed && CFG.font && n.fontName.family !== CFG.font) add(errors, 'wrong font', n, n.fontName.family);
        if (n.fontSize !== figma.mixed && n.fontSize < 12) add(errors, 'text under 12', n, s.name);
        if (/lorem|ipsum|\bTODO\b|^(Label|Title|Text|Item title|Screen title|Say what to do next\.|One line of detail)$|\[[A-Za-z][^\]]*\]|\{\{.*\}\}/i.test(n.characters)) add(errors, 'placeholder text', n, n.characters.slice(0, 40));
        if (n.textTruncation === 'ENDING') add(up(n, s, x => /button|title|price|error/i.test(x.name)) ? errors : warnings, 'text ends in an ellipsis', n, s.name);
        if (n.textTruncation === 'DISABLED' && n.textAutoResize === 'NONE') add(warnings, 'fixed size text box', n, s.name);
      }
      for (const k of ['fills', 'strokes']) {
        const list = n[k]; if (!Array.isArray(list)) continue; const logo = /logo/i.test(n.name) || /logo/i.test(n.parent.name);
        for (const f of list) if (f.type === 'SOLID' && f.visible !== false && (f.opacity === undefined || f.opacity > 0) && !(f.boundVariables && f.boundVariables.color) && !logo && !inst) add(errors, 'colour not from a variable', n, s.name);
      }
      // Contrast of text, icons and logos. Dimmed, disabled and skeleton layers are exempt.
      const isText = n.type === 'TEXT';
      const isIcon = ['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'POLYGON'].includes(n.type) || (['ELLIPSE', 'RECTANGLE', 'LINE'].includes(n.type) && !!up(n, s, x => /icon|logo/i.test(x.name)));
      const inBoolean = !!(n !== s && up(n.parent, s, x => x.type === 'BOOLEAN_OPERATION'));
      const disabled = !!up(n, s, x => /Disabled|Skeleton/i.test(x.name) || (x.type === 'INSTANCE' && x.componentProperties.Variant && x.componentProperties.Variant.value === 'Disabled'));
      if ((isText || isIcon) && n.name !== 'Scrim' && !inBoolean && !disabled && !dimmed(n)) {
        const paints = visibleFills(n).concat(!isText && Array.isArray(n.strokes) ? n.strokes.filter(f => f.visible !== false) : []).filter(f => f.type === 'SOLID');
        if (paints.length) {
          const logo = isText ? null : up(n, s, x => /logo/i.test(x.name));
          const bg = behind(n, s, paints[0].color);
          if (!bg) add(warnings, 'on image or gradient: check by eye', n, s.name);
          else {
            const r = Math.max(...paints.map(f => ratio(f, bg, fade(n, s))));
            // A logo may use pale colours, but at least one part must be visible.
            if (logo) logos.set(logo, Math.max(r, logos.get(logo) || 0));
            else { const min = isText && n.fontSize < 24 || isText && n.fontSize === figma.mixed ? 4.5 : 3; if (r < min - 0.005) add(errors, isText ? 'low text contrast' : 'low icon contrast', n, s.name + ' ' + r.toFixed(2)); }
          }
        }
      }
      if (isText) {
        for (let a = n.parent; a && a !== s; a = a.parent) {
          const c = a.clipsContent && a.absoluteBoundingBox; if (!c) continue;
          if (a.overflowDirection && a.overflowDirection !== 'NONE') break;
          if (b.y < c.y - 1 || b.y + b.height > c.y + c.height + 1) { add(errors, 'text cut off', n, s.name); break; }
          if (b.x < c.x - 1 || b.x + b.width > c.x + c.width + 1) { add(warnings, 'text cut off at the side', n, s.name); break; }
        }
      }
      if ((n.type === 'FRAME' || n.type === 'INSTANCE') && !inst && n.layoutMode && n.layoutMode !== 'NONE') {
        for (const v of [n.itemSpacing, n.paddingTop, n.paddingLeft, n.paddingRight, n.paddingBottom]) if (!SPACE.includes(v) && n.primaryAxisAlignItems !== 'SPACE_BETWEEN') { add(warnings, 'spacing off scale', n, v + ' in ' + s.name); break; }
        if (CFG.radius && typeof n.cornerRadius === 'number' && n !== s && n.cornerRadius < 99 && !CFG.radius.includes(n.cornerRadius)) add(warnings, 'radius off scale', n, n.cornerRadius + ' in ' + s.name);
      }
      if ((/^(Button(?! area)|Social( button|\/)|Icon button|Tab |back|Chip(?!s| row)|Toggle|Switch(?! row)|Checkbox(?! row)|Radio(?! group)|Link)/i.test(n.name) || (n !== s && n.type !== 'TEXT' && n.reactions && n.reactions.length)) && !dimmed(n)) {
        const min = isWeb ? (CFG.webTarget || 32) : (CFG.mobileTarget || 44);
        const size = Math.min(b.height, b.width), hit = up(n, s, x => /hit area/i.test(x.name) && x.height >= min && x.width >= min);
        if (size < min - 0.5 && !hit) add(errors, 'touch target too small', n, Math.round(b.width) + 'x' + Math.round(b.height) + ' in ' + s.name);
        if (CFG.checkLinks && /^(Button(?! area)|Social( button|\/)|Icon button|back)/i.test(n.name) && !disabled && !up(n, s, x => x.reactions && x.reactions.length)) add(errors, 'button leads nowhere', n, s.name);
      }
      if (n.type === 'INSTANCE' && n.componentProperties.Variant && n.componentProperties.Variant.value === 'Primary' && !dimmed(n)) { primaries++; if (!isWeb && sb.y + sb.height - (b.y + b.height) < 200) ctas[s.name] = { gap: Math.round(sb.y + sb.height - (b.y + b.height)), group: (/^(iPhone|Browser)/.test(s.parent.name) ? s.parent.parent : s.parent).name, node: n }; }
    }
    if (primaries > 1) add(errors, 'more than one primary button', s);
    const main = all.find(n => n.type === 'INSTANCE' && ((n.componentProperties.Variant && n.componentProperties.Variant.value === 'Primary') || /^Button[ \/]primary/i.test(n.name)) && !dimmed(n));
    if (main) for (const n of all) if (/^(Social( button|\/| \/)|Continue with (Google|Apple))/i.test(n.name) && (n.type === 'INSTANCE' || n.type === 'FRAME') && !dimmed(n) && n.absoluteBoundingBox.y < main.absoluteBoundingBox.y) add(errors, 'social sign-in above the main button', n, s.name);
    for (const [logo, r] of logos) if (r < 1.5) add(errors, 'logo not visible', logo, s.name + ' ' + r.toFixed(2));
    if (lowest && lowest < sb.height * 0.65) add(warnings, 'large empty area at bottom', s, Math.round(sb.height - lowest) + 'px');
  }
  const groups = {}; for (const [k, v] of Object.entries(ctas)) (groups[v.group] = groups[v.group] || []).push(v);
  for (const g of Object.values(groups)) { const counts = {}; g.forEach(v => counts[v.gap] = (counts[v.gap] || 0) + 1); const common = +Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0]; for (const v of g) if (Math.abs(v.gap - common) > 16) add(warnings, 'primary button position differs from siblings', v.node, v.gap + ' vs ' + common); }
}
if (CFG.checkLinks) for (const name of CFG.pages) {
  const p = figma.root.children.find(x => x.name === name); if (!p) continue;
  const targets = new Set((p.flowStartingPoints || []).map(f => f.nodeId));
  for (const n of p.findAll(x => x.reactions && x.reactions.length)) for (const r of n.reactions) for (const a of r.actions || (r.action ? [r.action] : [])) if (a && a.destinationId) targets.add(a.destinationId);
  for (const f of p.findAll(x => x.type === 'FRAME' && /^(iPhone|Browser) · /.test(x.name))) if (!targets.has(f.id) && !f.children.some(c => targets.has(c.id))) add(warnings, 'no way to reach this screen', f, name);
}
for (const n of CFG.expectScreens || []) if (!found.includes(n)) add(errors, 'planned screen missing', null, n);
const total = o => Object.values(o).reduce((a, b) => a + b.count, 0);
return { pass: total(errors) === 0, errorCount: total(errors), warningCount: total(warnings), screens: found.length, fingerprint, errors, warnings };
