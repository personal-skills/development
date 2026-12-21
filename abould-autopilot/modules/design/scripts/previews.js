// Use for colour theme picking only. Styles are shown as real screens: see references/style-presentation.md.
// Draws choice previews on an "Options" page: colour themes or visual styles, same home screen each.
// Stand-alone (no lib.js, no variables). Returns node ids; the script also screenshots each group of up to 5.
// CFG: {platform:'mobile'|'web', title:'Colour themes', font, content:{greeting,name,heroTitle,heroSub,cta,stats:[[value,label]],rows:[[title,sub]],tabs:[..]},
// columns: previews per row (default 5)
//       options:[{n:1, name, theme:{brand,onBrand,bg,card,text,sub}, style:'<key below>', font}], theme:{..shared when options are styles}, shot:[from,to]}
const PRESETS = { // the 20 catalogue styles: radius, card treatment, hero, nav, case, spacing, fonts to try
  editorial: { r: 4, card: 'line', hero: 'photo', nav: 'bar', up: true, gap: 20, font: ['Barlow Condensed', 'Anton'] },
  telemetry: { r: 8, card: 'border', hero: 'gauge', nav: 'bar', gap: 8, font: ['Geist Mono', 'IBM Plex Mono'] },
  expressive: { r: 32, card: 'solid', hero: 'block', nav: 'pill', gap: 12, font: ['Figtree'] },
  bento: { r: 24, card: 'flat', hero: 'block', nav: 'dock', gap: 12, font: ['Manrope'] },
  aura: { r: 24, card: 'none', hero: 'glow', nav: 'bar', gap: 16, font: ['Sora', 'Outfit'] },
  glass: { r: 24, card: 'glass', hero: 'glow', nav: 'dock', gap: 12, font: ['Inter'] },
  tactile: { r: 20, card: 'raised', hero: 'gauge', nav: 'dock', gap: 16, font: ['Space Grotesk'] },
  organic: { r: 32, card: 'shadow', hero: 'blob', nav: 'bar', gap: 16, font: ['Nunito', 'Figtree'] },
  poster: { r: 2, card: 'solid', hero: 'photo', nav: 'bar', up: true, gap: 4, font: ['Bricolage Grotesque'] },
  brutalist: { r: 0, card: 'brutal', hero: 'block', nav: 'bar', up: true, gap: 12, font: ['Archivo Black', 'Space Grotesk'] },
  atlas: { r: 20, card: 'flat', hero: 'figure', nav: 'bar', gap: 12, font: ['Geist', 'Inter'] },
  brief: { r: 16, card: 'line', hero: 'sentence', nav: 'bar', gap: 16, font: ['Instrument Sans'] },
  chart: { r: 12, card: 'none', hero: 'chart', nav: 'bar', gap: 12, font: ['Inter'] },
  cinematic: { r: 16, card: 'glass', hero: 'full', nav: 'dock', gap: 8, font: ['Manrope'] },
  gallery: { r: 0, card: 'none', hero: 'number', nav: 'bar', gap: 32, font: ['Figtree', 'Newsreader'] },
  timeline: { r: 16, card: 'shadow', hero: 'timeline', nav: 'bar', gap: 12, font: ['Plus Jakarta Sans'] },
  terrain: { r: 24, card: 'flat', hero: 'chart', nav: 'dock', gap: 12, font: ['Sora'] },
  companion: { r: 24, card: 'raised', hero: 'blob', nav: 'pill', gap: 12, font: ['Nunito'] },
  still: { r: 16, card: 'shadow', hero: 'photo', nav: 'bar', gap: 16, font: ['DM Sans'] },
  trophy: { r: 16, card: 'border', hero: 'medal', nav: 'bar', gap: 12, font: ['Outfit'] }
};
const hex = h => { const n = parseInt(h.replace('#', ''), 16); return { r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255 }; };
const solid = (c, o) => [{ type: 'SOLID', color: hex(c), opacity: o === undefined ? 1 : o }];
const avail = await figma.listAvailableFontsAsync();
const fonts = {};
const font = async names => {
  for (const fam of [...names, 'Inter']) {
    if (fonts[fam]) return fonts[fam];
    const s = avail.filter(f => f.fontName.family === fam).map(f => f.fontName.style); if (!s.length) continue;
    const pick = l => ({ family: fam, style: l.find(x => s.includes(x)) || s[0] });
    const set = { r: pick(['Regular', 'Medium']), b: pick(['Bold', 'SemiBold', 'Semi Bold', 'Medium', 'Regular']) };
    await figma.loadFontAsync(set.r); await figma.loadFontAsync(set.b); return (fonts[fam] = set);
  }
};
let pg = figma.root.children.find(p => p.name === 'Options'); if (!pg) { pg = figma.createPage(); pg.name = 'Options'; }
await pg.loadAsync(); await figma.setCurrentPageAsync(pg);
const web = CFG.platform === 'web', W = web ? 960 : 360, H = web ? 600 : 740;
const C = Object.assign({ greeting: 'Good morning', name: 'Alex', heroTitle: 'Today', heroSub: 'Your next step', cta: 'Start', stats: [['24', 'This week'], ['86%', 'On track']], rows: [['First item', 'One line'], ['Second item', 'One line'], ['Third item', 'One line']], tabs: ['Home', 'Browse', 'Saved', 'Profile'] }, CFG.content || {});
const startY = pg.children.length ? Math.max(...pg.children.map(n => n.y + n.height)) + 120 : 0;
const made = [];
for (let i = 0; i < CFG.options.length; i++) {
  const o = CFG.options[i], t = o.theme || CFG.theme, st = Object.assign({}, PRESETS[o.style] || PRESETS.bento, o.preset || {}); // o.preset overrides, e.g. {hero:'ticket'} when a style is adapted
  const F = await font([o.font, ...(o.style ? st.font : []), CFG.font].filter(Boolean));
  const root = figma.createFrame(); pg.appendChild(root); root.name = (o.n || i + 1) + ' · ' + o.name; root.resize(W, H + 56); const COLS = CFG.columns || 5; root.x = (i % COLS) * (W + 80); root.y = startY + Math.floor(i / COLS) * (H + 136); root.fills = solid('#FFFFFF'); root.clipsContent = true;
  const s = figma.createFrame(); root.appendChild(s); s.resize(W, H); s.y = 56; s.fills = solid(t.bg); s.cornerRadius = web ? 0 : 36; s.clipsContent = true;
  const txt = (par, str, x, y, size, col, bold, w, center) => { const n = figma.createText(); n.fontName = bold ? F.b : F.r; n.characters = st.up && bold ? String(str).toUpperCase() : String(str); n.fontSize = size; n.fills = solid(col); par.appendChild(n); n.x = x; n.y = y; if (w) { n.resize(w, n.height); n.textAutoResize = 'HEIGHT'; if (center) n.textAlignHorizontal = 'CENTER'; } return n; };
  const rect = (par, x, y, w, h, col, r, op) => { const n = figma.createRectangle(); par.appendChild(n); n.x = x; n.y = y; n.resize(w, h); n.cornerRadius = r || 0; n.fills = solid(col, op); return n; };
  const oval = (par, x, y, w, col, op) => { const n = figma.createEllipse(); par.appendChild(n); n.x = x; n.y = y; n.resize(w, w); n.fills = solid(col, op); return n; };
  const card = (x, y, w, h, fill) => {
    const c = rect(s, x, y, w, h, fill || t.card, st.r);
    if (!fill && st.card === 'none') c.fills = [];
    if (st.card === 'border') { c.strokes = solid(t.sub, 0.35); c.strokeWeight = 1; }
    if (st.card === 'line' && !fill) { c.fills = []; rect(s, x, y + h, w, 1, t.sub, 0, 0.35); }
    if (st.card === 'brutal') { c.strokes = solid(t.text); c.strokeWeight = 2; c.effects = [{ type: 'DROP_SHADOW', color: Object.assign({ a: 1 }, hex(t.text)), offset: { x: 4, y: 4 }, radius: 0, spread: 0, visible: true, blendMode: 'NORMAL' }]; }
    if (st.card === 'glass' && !fill) { c.fills = solid(t.text, 0.08); c.strokes = solid(t.text, 0.18); }
    if (st.card === 'shadow' || st.card === 'raised') c.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: st.card === 'raised' ? 0.22 : 0.1 }, offset: { x: 0, y: st.card === 'raised' ? 8 : 4 }, radius: st.card === 'raised' ? 16 : 20, spread: 0, visible: true, blendMode: 'NORMAL' }];
    return c;
  };
  const pad = 20, side = web ? 200 : 0, x0 = side + pad, cw = web ? (W - side - pad * 3) * 0.6 : W - pad * 2;
  if (web) { rect(s, 0, 0, side, H, t.card); txt(s, CFG.title || 'Product', 20, 24, 18, t.text, true); C.tabs.forEach((l, k) => { if (!k) rect(s, 12, 76, side - 24, 40, t.brand, Math.min(st.r, 20)); txt(s, l, 28, 87 + k * 48, 14, k ? t.sub : t.onBrand, !k); }); }
  let y = web ? 24 : 44;
  txt(s, C.greeting, x0, y, 12, t.sub); txt(s, C.name, x0, y + 18, 24, t.text, true); oval(s, web ? W - pad - 40 : W - pad - 40, y + 4, 40, t.brand); y += 66;
  const hh = web ? 240 : 220;
  if (st.hero === 'photo' || st.hero === 'full') { const p = rect(s, st.hero === 'full' && !web ? 0 : x0, y, st.hero === 'full' && !web ? W : cw, st.hero === 'full' ? hh + 60 : hh, t.sub, st.hero === 'full' ? 0 : st.r); p.fills = [{ type: 'GRADIENT_LINEAR', gradientTransform: [[0.6, 0.8, -0.2], [-0.8, 0.6, 0.6]], gradientStops: [{ position: 0, color: Object.assign({ a: 1 }, hex(t.brand)) }, { position: 1, color: { r: 0.08, g: 0.08, b: 0.1, a: 1 } }] }]; txt(s, C.heroTitle, x0 + 16, y + hh - 100, 28, '#FFFFFF', true, cw - 32); txt(s, C.heroSub, x0 + 16, y + hh - 56, 12, '#FFFFFF'); }
  else if (st.hero === 'gauge' || st.hero === 'medal') { card(x0, y, cw, hh); const ring = oval(s, x0 + cw / 2 - 66, y + 16, 132, t.brand); if (st.hero === 'gauge') ring.arcData = { startingAngle: Math.PI * 0.75, endingAngle: Math.PI * 2.1, innerRadius: 0.82 }; txt(s, C.stats[0][0], x0, y + 66, 28, st.hero === 'medal' ? t.onBrand : t.text, true, cw, true); txt(s, C.heroTitle, x0, y + 158, 18, t.text, true, cw, true); txt(s, C.heroSub, x0, y + 186, 12, t.sub, false, cw, true); }
  else if (st.hero === 'chart') { txt(s, C.stats[0][0], x0, y, 44, t.text, true); txt(s, C.heroTitle, x0, y + 56, 12, t.sub); for (let k = 0; k < 12; k++) rect(s, x0 + k * (cw / 12), y + 210 - (40 + (k * 37) % 90), cw / 12 - 6, 40 + (k * 37) % 90, t.brand, Math.min(st.r, 6), 0.35 + k / 18); }
  else if (st.hero === 'number') { txt(s, C.stats[0][0], x0, y + 8, 96, t.text); txt(s, C.heroTitle, x0, y + 130, 24, t.text, true, cw); txt(s, C.heroSub, x0, y + 168, 14, t.sub); }
  else if (st.hero === 'sentence') { txt(s, C.heroTitle + '. ' + C.heroSub + ', ' + C.stats[0][0] + ' ' + C.stats[0][1].toLowerCase() + '.', x0, y + 8, 28, t.text, true, cw); }
  else if (st.hero === 'signage') { card(x0, y, cw, hh); txt(s, C.stats[0][0], x0 + 20, y + 16, 72, t.brand, true); txt(s, '→', x0 + cw - 76, y + 28, 48, t.text, true); txt(s, C.heroTitle, x0 + 20, y + 120, 24, t.text, true, cw - 40); txt(s, C.heroSub, x0 + 20, y + 176, 14, t.sub, false, cw - 40); }
  else if (st.hero === 'ticket') { card(x0, y, cw, hh); rect(s, x0, y, cw, 56, t.brand, st.r); txt(s, C.cta, x0 + 20, y + 18, 14, t.onBrand, true); txt(s, C.heroTitle, x0 + 20, y + 76, 24, t.text, true, cw - 40); for (let k = 0; k < 24; k++) rect(s, x0 + 12 + k * ((cw - 24) / 24), y + 150, 6, 2, t.sub, 1, 0.5); oval(s, x0 - 10, y + 141, 20, t.bg); oval(s, x0 + cw - 10, y + 141, 20, t.bg); txt(s, C.heroSub, x0 + 20, y + 172, 14, t.sub, false, cw - 40); }
  else if (st.hero === 'step') { txt(s, 'Step 1 of 3', x0, y, 12, t.sub); txt(s, 'Who would you like to see?', x0, y + 20, 24, t.text, true, cw); C.rows.slice(0, 3).forEach((r, k) => { card(x0, y + 60 + k * 52, cw, 44); txt(s, r[0], x0 + 16, y + 73 + k * 52, 14, t.text, true); }); }
  else if (st.hero === 'monogram') { C.rows.slice(0, 2).forEach((r, k) => { const w2 = (cw - st.gap) / 2, x = x0 + k * (w2 + st.gap); card(x, y, w2, hh); oval(s, x + w2 / 2 - 40, y + 24, 80, t.brand, 0.2); txt(s, r[0].replace('Dr. ', '').split(' ').map(p => p[0]).join(''), x, y + 48, 24, t.brand, true, w2, true); txt(s, r[0], x + 8, y + 128, 14, t.text, true, w2 - 16, true); txt(s, r[1], x + 8, y + 172, 12, t.sub, false, w2 - 16, true); }); }
  else if (st.hero === 'timeline') { rect(s, x0 + 8, y, 2, hh, t.sub, 0, 0.4); C.rows.slice(0, 3).forEach((r, k) => { oval(s, x0 + 2, y + 18 + k * 68, 14, t.brand); card(x0 + 32, y + k * 68, cw - 32, 56); txt(s, r[0], x0 + 46, y + 10 + k * 68, 14, t.text, true); txt(s, r[1], x0 + 46, y + 30 + k * 68, 12, t.sub); }); }
  else { card(x0, y, cw, hh, st.hero === 'block' ? t.brand : undefined); if (st.hero === 'glow') { const g = oval(s, x0 + cw / 2 - 80, y + 10, 160, t.brand, 0.45); g.effects = [{ type: 'LAYER_BLUR', radius: 60, visible: true }]; } if (st.hero === 'blob') { oval(s, x0 + cw - 130, y + 16, 110, t.brand, 0.3); oval(s, x0 + cw - 90, y + 80, 70, t.brand, 0.55); } if (st.hero === 'figure') { oval(s, x0 + cw - 96, y + 18, 44, t.sub, 0.5); rect(s, x0 + cw - 108, y + 66, 68, 96, t.brand, 24); rect(s, x0 + cw - 108, y + 166, 30, 44, t.sub, 12, 0.5); rect(s, x0 + cw - 70, y + 166, 30, 44, t.sub, 12, 0.5); } const on = st.hero === 'block' ? t.onBrand : t.text; const fit = Math.min(28, Math.floor(cw * 0.62 / (Math.max(...C.heroTitle.split(' ').map(w => w.length)) * (st.up ? 0.82 : 0.62)))); txt(s, C.heroTitle, x0 + 20, y + 24, fit, on, true, cw * 0.62); txt(s, C.heroSub, x0 + 20, y + 100, 14, st.hero === 'block' ? t.onBrand : t.sub, false, cw * 0.62); rect(s, x0 + 20, y + hh - 64, 130, 44, st.hero === 'block' ? t.onBrand : t.brand, st.r > 0 ? Math.min(st.r, 22) : 0); txt(s, C.cta, x0 + 20, y + hh - 51, 14, st.hero === 'block' ? t.brand : t.onBrand, true, 130, true); }
  y += (st.hero === 'full' ? hh + 60 : hh) + st.gap;
  const half = (cw - st.gap) / 2;
  C.stats.slice(0, 2).forEach((v, k) => { const x = x0 + k * (half + st.gap); card(x, y, half, 76); txt(s, v[0], x + 14, y + 10, 24, t.text, true); txt(s, v[1], x + 14, y + 46, 12, t.sub); });
  y += 76 + st.gap;
  const rx = web ? x0 + cw + pad : x0, rw = web ? W - rx - pad : cw; let ry = web ? 90 : y;
  (st.hero === 'timeline' && !web ? [] : C.rows.slice(0, web ? 5 : 3)).forEach(r => { if (ry + 60 > H - (web ? 16 : 72)) return; card(rx, ry, rw, 60); rect(s, rx + 10, ry + 10, 40, 40, t.brand, Math.min(st.r, 20), 0.28); txt(s, r[0], rx + 62, ry + 12, 14, t.text, true); txt(s, r[1], rx + 62, ry + 33, 12, t.sub); ry += 60 + Math.min(st.gap, 16); });
  if (!web) { const float = st.nav === 'dock'; const by = H - (float ? 72 : 64); rect(s, float ? 16 : 0, by, float ? W - 32 : W, float ? 56 : 64, t.card, float ? 28 : 0); C.tabs.forEach((l, k) => { const seg = (float ? W - 32 : W) / C.tabs.length, x = (float ? 16 : 0) + k * seg; if (!k && st.nav !== 'bar') rect(s, x + 8, by + 8, seg - 16, 40, t.brand, 20); oval(s, x + seg / 2 - 7, by + 12, 14, !k ? (st.nav === 'bar' ? t.brand : t.onBrand) : t.sub); txt(s, l, x, by + 32, 12, !k ? (st.nav === 'bar' ? t.text : t.onBrand) : t.sub, !k, seg, true); }); }
  const label = txt(root, root.name, 8, 14, 18, '#111111', true); label.textCase = 'ORIGINAL';
  made.push({ n: o.n || i + 1, name: o.name, id: root.id });
}
const [from, to] = CFG.shot || [0, 5];
for (const m of made.slice(from, Math.min(to, from + 5))) await (await figma.getNodeByIdAsync(m.id)).screenshot({ scale: web ? 0.4 : 0.6 });
return made;
