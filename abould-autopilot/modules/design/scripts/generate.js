// Step 3: states, second theme, device frames, tidy sections. Needs lib.js. Run one CFG.action at a time.
// CFG.action 'state': {page, source:'<screen name>', name, kind:'dialog'|'sheet'|'toast'|'banner'|'empty'|'loading', props:{}, replace:'<layer replaced for empty/loading>'}
// CFG.action 'theme': {pages:[names], mode:'Light'|'Dark'}  makes "<page> — <mode>" copies (regenerate, never hand-edit)
// CFG.action 'frames': {pages:[names], web:['<page names that are web>'], url:'app.example'}
// CFG.action 'layout': {pages:[names], columns:6}
const col = (await figma.variables.getLocalVariableCollectionsAsync()).find(c => c.name === 'Tokens');
const screensOf = p => p.findAll(n => n.type === 'FRAME' && (n.parent.type === 'SECTION' || n.parent.type === 'PAGE' || /^(iPhone|Browser) · /.test(n.parent.name)) && !/^(iPhone|Browser) · /.test(n.name));
const layout = async p => {
  const COLS = CFG.columns || 6, GAP = 120; let top = 0;
  const groups = p.children.filter(n => n.type === 'SECTION');
  for (const s of groups.length ? groups : [p]) {
    const kids = s.children.filter(n => n.type === 'FRAME'); if (!kids.length) continue;
    const w = Math.max(...kids.map(k => k.width)); let y = GAP, rowH = 0, x = GAP, i = 0;
    for (const k of kids) { if (i && i % COLS === 0) { y += rowH + GAP; rowH = 0; x = GAP; } k.x = x; k.y = y; x += w + GAP; rowH = Math.max(rowH, k.height); i++; }
    if (s.type === 'SECTION') { s.resizeWithoutConstraints(GAP + Math.min(kids.length, COLS) * (w + GAP), y + rowH + GAP); s.x = 0; s.y = top; top += s.height + 200; }
  }
};

if (CFG.action === 'state') {
  const p = await page(CFG.page); await figma.setCurrentPageAsync(p);
  const src = screensOf(p).find(n => n.name === CFG.source); if (!src) throw new Error('Source screen not found: ' + CFG.source);
  const holder = /^(iPhone|Browser) · /.test(src.parent.name) ? src.parent.parent : src.parent;
  const old = screensOf(p).find(n => n.name === CFG.name); if (old) (/^(iPhone|Browser) · /.test(old.parent.name) ? old.parent : old).remove();
  const s = src.clone(); holder.appendChild(s); s.name = CFG.name; s.clipsContent = true;
  const W = s.width, H = s.height;
  const abs = n => { s.appendChild(n); if (s.layoutMode !== 'NONE') n.layoutPositioning = 'ABSOLUTE'; return n; };
  const scrim = () => { const r = figma.createRectangle(); r.name = 'Scrim'; abs(r); r.resize(W, H); r.x = 0; r.y = 0; r.fills = [paint('bg/scrim', r)]; };
  const pinned = s.findOne(n => /^(Button area|Tab bar)/.test(n.name)) || s.findOne(n => n.type === 'INSTANCE' && n.name === 'Tab bar');
  const floor = pinned ? pinned.absoluteBoundingBox.y - s.absoluteBoundingBox.y : H - 34;
  if (CFG.kind === 'dialog') { scrim(); const d = await use(s, 'Dialog', {}, CFG.props || {}); abs(d);
    // CFG.confirm / CFG.cancel: button labels; CFG.safe: true for a non-destructive confirm
    for (const [layer, label] of [['confirm', CFG.confirm], ['cancel', CFG.cancel]]) { const b = d.findOne(n => n.name === layer); if (!b) continue; if (layer === 'confirm' && CFG.safe) b.setProperties({ Variant: 'Primary' }); if (label) { const k = Object.keys(b.componentProperties).find(x => x.startsWith('Label')); b.setProperties({ [k]: label }); } } d.x = (W - d.width) / 2; d.y = (H - d.height) / 2; }
  else if (CFG.kind === 'sheet') { scrim(); const d = await use(s, 'Sheet', {}, CFG.props || {}); abs(d); d.resize(W, d.height); d.x = 0; d.y = H - d.height; }
  else if (CFG.kind === 'toast' || CFG.kind === 'banner') { const d = await use(s, CFG.kind === 'toast' ? 'Toast' : 'Banner', {}, CFG.props || {}); abs(d); d.resize(Math.min(W - 32, 420), d.height); d.x = (W - d.width) / 2; d.y = CFG.kind === 'toast' ? floor - d.height - 12 : 56; }
  else if (CFG.kind === 'empty' || CFG.kind === 'loading') {
    // Replace only the list, so the greeting, filters and header stay. Name that layer 'List' when building screens.
    const target = CFG.replace ? s.findOne(n => n.name === CFG.replace) : (s.findOne(n => n.name === 'List') || s.findOne(n => n.name === 'Content')); if (!target) throw new Error('Layer to replace not found');
    for (const k of [...target.children]) k.remove();
    if (CFG.kind === 'empty') { const e = await use(target, 'Empty state', {}, CFG.props || {}); if (target.layoutMode !== 'NONE') e.layoutSizingHorizontal = 'FILL'; }
    else for (let i = 0; i < 5; i++) { const b = figma.createRectangle(); b.name = 'Skeleton'; target.appendChild(b); b.resize(Math.max(100, target.width - 32), 72); b.cornerRadius = 16; b.fills = [paint('bg/subtle', b)]; }
  } else throw new Error('Unknown kind ' + CFG.kind);
  // CFG.confirm also names the button of a sheet or empty state
  if (CFG.confirm && (CFG.kind === 'sheet' || CFG.kind === 'empty')) { const b = s.findAll(n => n.type === 'INSTANCE' && n.componentProperties.Variant && n.componentProperties.Variant.value === 'Primary').pop(); if (b) b.setProperties({ [Object.keys(b.componentProperties).find(k => k.startsWith('Label'))]: CFG.confirm }); }
  await layout(p); return { id: s.id, name: s.name };
}
if (CFG.action === 'theme') {
  const mode = col.modes.find(m => m.name === CFG.mode), made = [];
  for (const name of CFG.pages) {
    const src = await page(name), outName = name + ' — ' + CFG.mode;
    const old = figma.root.children.find(p => p.name === outName); if (old) { await old.loadAsync(); for (const c of [...old.children]) c.remove(); }
    const out = await page(outName);
    for (const c of src.children) { const k = c.clone(); out.appendChild(k); k.x = c.x; k.y = c.y; }
    out.setExplicitVariableModeForCollection(col, mode.modeId);
    let n = 0; for (const c of out.children) n += refresh(c);
    made.push({ page: outName, repainted: n });
  }
  return made;
}
if (CFG.action === 'frames') {
  const solid = c => [{ type: 'SOLID', color: hex(c) }]; let count = 0;
  const shadow = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.18 }, offset: { x: 0, y: 16 }, radius: 40, spread: 0, visible: true, blendMode: 'NORMAL' }];
  const bit = (par, n, w, h, x, y, c, r, ellipse) => { const e = ellipse ? figma.createEllipse() : figma.createRectangle(); e.name = n; par.appendChild(e); e.resize(w, h); e.x = x; e.y = y; if (!ellipse) e.cornerRadius = r || 0; e.fills = solid(c); return e; };
  for (const name of CFG.pages) {
    const p = await page(name), web = (CFG.web || []).some(w => name.startsWith(w));
    for (const s of screensOf(p)) {
      if (/^(iPhone|Browser) · /.test(s.parent.name)) continue;
      const holder = s.parent, f = figma.createFrame(); f.name = (web ? 'Browser · ' : 'iPhone · ') + s.name; holder.appendChild(f); f.x = s.x; f.y = s.y; f.effects = shadow; f.clipsContent = false;
      if (web) { f.resize(s.width, s.height + 56); f.cornerRadius = 16; f.fills = solid('#E9EAEE'); ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, i) => bit(f, 'dot', 14, 14, 24 + i * 24, 21, c, 0, true)); bit(f, 'address', Math.min(520, s.width / 2), 32, (s.width - Math.min(520, s.width / 2)) / 2, 12, '#FFFFFF', 8); f.appendChild(s); s.x = 0; s.y = 56; s.cornerRadius = 0; }
      else { f.resize(s.width + 24, s.height + 24); f.cornerRadius = 60; f.fills = solid('#0B0B0D'); f.strokes = solid('#474A54'); f.strokeWeight = 2; f.appendChild(s); s.x = 12; s.y = 12; s.cornerRadius = 48; s.clipsContent = true; bit(f, 'Dynamic Island', 120, 32, (f.width - 120) / 2, 22, '#000000', 16); bit(f, 'Side button', 4, 64, -5, 160, '#474A54', 2); bit(f, 'Power button', 4, 96, f.width + 1, 210, '#474A54', 2); }
      count++;
    }
    await layout(p);
  }
  return { framed: count };
}
if (CFG.action === 'layout') { for (const name of CFG.pages) await layout(await page(name)); return 'ok'; }
throw new Error('Unknown action');
