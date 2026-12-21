// Step 2: icon set and shared components on the "Components" page. Needs lib.js, after tokens.js.
// CFG: {font, radius:{sm,md,lg,xl}, tabs:[[label,icon]], nav:[[group,[[label,icon]]]], product, user:{name,role,initials}}
const R = Object.assign({ sm: 8, md: 12, lg: 16, xl: 24 }, CFG.radius || {});
const lib = await page('Components'); await figma.setCurrentPageAsync(lib);
const ICONS = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M16 16l5 5', user: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21c0-4 4-6 8-6s8 2 8 6', users: 'M9 5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7M2 20c0-3.5 3.5-5 7-5s7 1.500 7 5M16 5a3.500 3.500 0 0 1 0 7M18 15c2.500 .500 4 2 4 5',
  bell: 'M6 10a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20h4', heart: 'M12 20S3 15 3 8.500A4.500 4.500 0 0 1 12 6a4.500 4.500 0 0 1 9 2.500C21 15 12 20 12 20Z', back: 'M15 5l-7 7 7 7', chevron: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-10',
  calendar: 'M4 6h16v15H4ZM4 11h16M8 3v5M16 3v5', clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l4 2', chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2', grid: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z', list: 'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
  settings: 'M4 7h10M18 7h2M16 5v4M4 17h4M12 17h8M10 15v4', edit: 'M4 20l4-1L19 8l-3-3L5 16ZM14 7l3 3', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9', location: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11ZM12 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
  cart: 'M3 4h2l2 12h11l2-8H6M9 20h1M17 20h1', card: 'M3 6h18v12H3ZM3 10h18M7 15h4', phone: 'M6 3h4l2 5-3 2c1 2.500 3 4.500 5 5.500l2-3 5 2v4c0 1.500-1 2.500-2.500 2.500C10 21 3 14 3 5.500 3 4 4.500 3 6 3Z', mail: 'M3 6h18v12H3ZM3 7l9 7 9-7', lock: 'M6 11h12v10H6ZM8 11V8a4 4 0 0 1 8 0v3', star: 'M12 3l2.800 6 6.200 .800-4.500 4.300 1.200 6.200L12 17l-5.700 3.300 1.200-6.200L3 9.800 9.200 9Z', info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v6M12 7v1', alert: 'M12 3l10 18H2ZM12 10v5M12 18v.500', offline: 'M3 3l18 18M5 12c2-2 4-3 7-3M2 9c3-3 6-4 10-4s7 1 10 4M9 16c2-1.500 4-1.500 6 0', image: 'M3 5h18v14H3ZM3 16l5-5 5 5 3-3 5 5'
};
const made = [];
const exists = n => lib.findOne(x => (x.type === 'COMPONENT' || x.type === 'COMPONENT_SET') && x.name === n);
let col = 0;
for (const [name, d] of Object.entries(ICONS)) {
  if (exists('Icon/' + name)) continue;
  const svg = figma.createNodeFromSvg(`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="${d}" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
  const c = figma.createComponent(); c.name = 'Icon/' + name; c.resize(24, 24); c.fills = []; lib.appendChild(c);
  for (const k of [...svg.children]) { c.appendChild(k); if ('constraints' in k) k.constraints = { horizontal: 'SCALE', vertical: 'SCALE' }; }
  svg.remove(); recolour(c, 'text/primary'); c.x = (col % 12) * 48; c.y = Math.floor(col / 12) * 48; col++; made.push(c.name);
}
let y = 200;
// A component built from an auto layout frame; textProps: {Label: node}
const comp = (name, o = {}) => {
  const c = figma.createComponent(); c.name = name; lib.appendChild(c); c.fills = [];
  c.layoutMode = o.dir === 'row' ? 'HORIZONTAL' : 'VERTICAL'; c.itemSpacing = o.gap === undefined ? 8 : o.gap;
  c.paddingTop = c.paddingBottom = o.py !== undefined ? o.py : (o.p || 0); c.paddingLeft = c.paddingRight = o.px !== undefined ? o.px : (o.p || 0);
  c.cornerRadius = o.r || 0; if (o.main) c.primaryAxisAlignItems = o.main; if (o.cross) c.counterAxisAlignItems = o.cross;
  if (o.bg) c.fills = [paint(o.bg, c)]; if (o.line) { c.strokes = [paint('border/default', c)]; c.strokeWeight = 1; }
  size(c, o.w === undefined ? 'hug' : o.w, o.h === undefined ? 'hug' : o.h); return c;
};
const prop = (c, key, node) => { let k = Object.keys(c.componentPropertyDefinitions).find(x => x.startsWith(key + '#')); if (!k) k = c.addComponentProperty(key, 'TEXT', node.characters); node.componentPropertyReferences = { characters: k }; };
const place = n => { n.x = 0; n.y = y; y += n.height + 48; made.push(n.name); };
// Combine variants; text properties are added on the set so instances can override them.
const set = (name, variants, props) => {
  const s = figma.combineAsVariants(variants, lib); s.name = name; s.layoutMode = 'VERTICAL'; s.itemSpacing = 16; s.paddingTop = s.paddingBottom = s.paddingLeft = s.paddingRight = 16; size(s, 'hug', 'hug'); s.fills = [paint('bg/app', s)];
  for (const [key, layer] of Object.entries(props)) { const first = s.children[0].findOne(n => n.name === layer); const k = s.addComponentProperty(key, 'TEXT', first.characters); for (const v of s.children) { const n = v.findOne(x => x.name === layer); if (n) n.componentPropertyReferences = { characters: k }; } }
  place(s); return s;
};
const named = async (parent, layer, chars, style, colour, o) => { const t = await text(parent, chars, style, colour, o); t.name = layer; return t; };

if (!exists('Button')) {
  const out = [];
  for (const [v, bg, fg] of [['Primary', 'accent/primary', 'text/on-accent'], ['Secondary', 'accent/soft', 'accent/text'], ['Outline', null, 'text/primary'], ['Destructive', 'status/error-soft', 'status/error'], ['Disabled', 'bg/subtle', 'text/tertiary']]) {
    const c = comp('Variant=' + v, { dir: 'row', h: 48, px: 24, r: R.md, main: 'CENTER', cross: 'CENTER', bg, line: v === 'Outline', w: 342 });
    await named(c, 'label', 'Continue', 'Mobile/Title', fg); out.push(c);
  }
  set('Button', out, { Label: 'label' });
}
if (!exists('Textfield')) {
  const out = [];
  for (const state of ['Default', 'Error']) {
    const c = comp('State=' + state, { gap: 8, w: 342 });
    await named(c, 'label', 'Email', 'Mobile/Label', 'text/primary', { fill: true });
    const f = box(c, 'field', { dir: 'row', h: 48, px: 16, r: R.md, cross: 'CENTER', bg: 'bg/card', line: true, w: 'fill' });
    if (state === 'Error') f.strokes = [paint('status/error', f)];
    await named(f, 'value', 'you@example.com', 'Mobile/Body', 'text/secondary');
    if (state === 'Error') await named(c, 'help', 'Enter a valid email address', 'Mobile/Caption', 'status/error', { fill: true });
    out.push(c);
  }
  const s = set('Textfield', out, { Label: 'label', Value: 'value' });
  const k = s.addComponentProperty('Help', 'TEXT', 'Enter a valid email address'); s.children[1].findOne(n => n.name === 'help').componentPropertyReferences = { characters: k };
}
if (!exists('Social button')) {
  const G = '__GOOGLE_SVG__', A = '__APPLE_SVG__';
  const out = [];
  for (const [v, svg] of [['Google', CFG.googleSvg || G], ['Apple', CFG.appleSvg || A]]) {
    if (!svg.startsWith('<svg')) throw new Error('Pass CFG.googleSvg and CFG.appleSvg from the skill assets folder');
    const c = comp('Provider=' + v, { dir: 'row', h: 48, gap: 8, r: R.md, main: 'CENTER', cross: 'CENTER', bg: 'bg/card', line: true, w: 164 });
    const l = figma.createNodeFromSvg(svg); c.appendChild(l); l.name = 'logo'; if (v === 'Apple') recolour(l, 'text/primary');
    await named(c, 'label', v, 'Mobile/Title', 'text/primary'); out.push(c);
  }
  set('Social button', out, {});
}
if (!exists('List row')) {
  const c = comp('List row', { dir: 'row', gap: 12, p: 12, r: R.lg, cross: 'CENTER', bg: 'bg/card', line: true, w: 342 });
  const m = box(c, 'media', { w: 48, h: 48, r: R.md, bg: 'accent/soft', main: 'CENTER', cross: 'CENTER' }); await icon(m, 'image', 'accent/text', 24);
  const t = box(c, 'text', { gap: 4, w: 'fill' });
  prop(c, 'Title', await named(t, 'title', 'Item title', 'Mobile/Title', 'text/primary', { fill: true }));
  prop(c, 'Detail', await named(t, 'detail', 'One line of detail', 'Mobile/Body S', 'text/secondary', { fill: true }));
  await icon(c, 'chevron', 'text/tertiary', 20); place(c);
}
if (!exists('Top bar')) {
  const c = comp('Top bar', { dir: 'row', gap: 12, px: 16, cross: 'CENTER', h: 64, w: 390 });
  const b = box(c, 'back', { w: 44, h: 44, r: R.md, bg: 'bg/card', line: true, main: 'CENTER', cross: 'CENTER' }); await icon(b, 'back', 'text/primary', 20);
  const t = await named(c, 'title', 'Screen title', 'Mobile/H2', 'text/primary'); t.layoutSizingHorizontal = 'FILL'; prop(c, 'Title', t); place(c);
}
if (CFG.tabs && !exists('Tab bar')) {
  const out = [];
  for (const [active] of CFG.tabs) {
    const c = comp('Active=' + active, { dir: 'row', px: 8, py: 8, gap: 0, w: 390, h: 80, bg: 'bg/card', line: true, cross: 'MIN' });
    for (const [label, ic] of CFG.tabs) {
      const on = label === active;
      const tab = box(c, 'Tab ' + label, { gap: 4, cross: 'CENTER', w: 'fill', h: 56, main: 'CENTER', r: R.md, bg: on ? 'accent/soft' : undefined });
      await icon(tab, ic, on ? 'accent/text' : 'text/secondary', 20); await text(tab, label, 'Mobile/Caption', on ? 'accent/text' : 'text/secondary');
    }
    out.push(c);
  }
  set('Tab bar', out, {});
}
if (!exists('Status pill')) {
  const out = [];
  for (const [tone, bg, fg] of [['Accent', 'accent/soft', 'accent/text'], ['Neutral', 'bg/subtle', 'text/secondary'], ['Success', 'status/success-soft', 'status/success'], ['Error', 'status/error-soft', 'status/error'], ['Warning', 'status/warning-soft', 'status/warning']]) {
    const c = comp('Tone=' + tone, { dir: 'row', px: 12, py: 4, r: 999, bg }); await named(c, 'label', 'Active', 'Mobile/Caption', fg); out.push(c);
  }
  set('Status pill', out, { Label: 'label' });
}
if (!exists('Dialog')) {
  const c = comp('Dialog', { gap: 16, p: 24, r: R.xl, bg: 'bg/elevated', line: true, w: 342 });
  prop(c, 'Title', await named(c, 'title', 'Delete this item?', 'Mobile/H2', 'text/primary', { fill: true }));
  prop(c, 'Body', await named(c, 'body', 'This cannot be undone.', 'Mobile/Body', 'text/secondary', { fill: true }));
  const r = box(c, 'actions', { dir: 'row', gap: 12, w: 'fill' });
  for (const [v, l] of [['Outline', 'Cancel'], ['Destructive', 'Delete']]) { const b = await use(r, 'Button', { Variant: v }, { Label: l }); b.layoutSizingHorizontal = 'FILL'; b.name = v === 'Outline' ? 'cancel' : 'confirm'; }
  place(c);
}
if (!exists('Sheet')) {
  const c = comp('Sheet', { gap: 16, p: 24, w: 390, bg: 'bg/elevated' }); c.topLeftRadius = c.topRightRadius = R.xl + 8;
  const h = box(c, 'handle', { w: 40, h: 4, r: 2, bg: 'border/default' }); h.layoutAlign = 'CENTER';
  prop(c, 'Title', await named(c, 'title', 'Sheet title', 'Mobile/H2', 'text/primary', { fill: true }));
  prop(c, 'Body', await named(c, 'body', 'Short supporting line.', 'Mobile/Body', 'text/secondary', { fill: true }));
  const b = await use(c, 'Button', { Variant: 'Primary' }, { Label: 'Done' }); b.layoutSizingHorizontal = 'FILL'; place(c);
}
for (const [name, ic, bg, fg, msg] of [['Toast', 'check', 'bg/elevated', 'status/success', 'Saved'], ['Banner', 'offline', 'status/warning-soft', 'status/warning', 'You are offline. Changes are not saved yet.']]) {
  if (exists(name)) continue;
  const c = comp(name, { dir: 'row', gap: 12, p: 16, r: R.md, cross: 'CENTER', bg, line: true, w: 358 }); await icon(c, ic, fg, 20);
  const t = await named(c, 'message', msg, 'Mobile/Label', 'text/primary'); t.layoutSizingHorizontal = 'FILL'; t.textAutoResize = 'HEIGHT'; prop(c, 'Message', t); place(c);
}
if (!exists('Empty state')) {
  const c = comp('Empty state', { gap: 12, p: 32, cross: 'CENTER', main: 'CENTER', w: 342 });
  const m = box(c, 'media', { w: 72, h: 72, r: 999, bg: 'accent/soft', main: 'CENTER', cross: 'CENTER' }); await icon(m, 'info', 'accent/text', 32);
  prop(c, 'Title', await named(c, 'title', 'Nothing here yet', 'Mobile/H2', 'text/primary', { fill: true, center: true }));
  prop(c, 'Body', await named(c, 'body', 'Say what to do next.', 'Mobile/Body', 'text/secondary', { fill: true, center: true }));
  const b = await use(c, 'Button', { Variant: 'Primary' }, { Label: 'Add first item' }); b.layoutSizingHorizontal = 'FILL'; b.name = 'action'; place(c);
}
if (!exists('Stat card')) {
  const c = comp('Stat card', { gap: 4, p: 16, r: R.lg, bg: 'bg/card', line: true, w: 280 });
  prop(c, 'Label', await named(c, 'label', 'Total', 'Web/Caption', 'text/secondary', { fill: true }));
  prop(c, 'Value', await named(c, 'value', '1,240', 'Web/H1', 'text/primary', { fill: true }));
  prop(c, 'Note', await named(c, 'note', '+8% this month', 'Web/Caption', 'accent/text', { fill: true })); place(c);
}
if (CFG.nav && !exists('Sidebar')) {
  const out = [], all = CFG.nav.flatMap(g => g[1].map(i => i[0])), u = CFG.user || { name: 'Alex Lee', role: 'Admin', initials: 'AL' };
  for (const active of all) {
    const c = comp('Active=' + active, { gap: 4, px: 16, py: 24, w: 280, h: 1080, bg: 'bg/card', line: true });
    await text(c, CFG.product || 'Product', 'Web/H2');
    for (const [group, items] of CFG.nav) {
      const g = box(c, group, { px: 12, py: 12, w: 'fill' }); await text(g, group.toUpperCase(), 'Web/Caption', 'text/secondary');
      for (const [label, ic] of items) { const on = label === active; const r = box(c, 'Tab ' + label, { dir: 'row', h: 44, r: R.md, px: 12, gap: 12, cross: 'CENTER', w: 'fill', bg: on ? 'accent/primary' : undefined }); await icon(r, ic, on ? 'text/on-accent' : 'text/secondary', 20); await text(r, label, 'Web/Label', on ? 'text/on-accent' : 'text/primary'); }
    }
    const sp = box(c, 'spacer', { w: 'fill' }); sp.layoutGrow = 1;
    const acc = box(c, 'account', { dir: 'row', gap: 12, p: 12, r: R.lg, bg: 'bg/subtle', cross: 'CENTER', w: 'fill' });
    const av = box(acc, 'avatar', { w: 40, h: 40, r: 999, bg: 'accent/soft', main: 'CENTER', cross: 'CENTER' }); await text(av, u.initials, 'Web/Label', 'accent/text');
    const tx = box(acc, 'who', { gap: 0, w: 'fill' }); await text(tx, u.name, 'Web/Label'); await text(tx, u.role, 'Web/Caption', 'text/secondary'); await icon(acc, 'logout', 'status/error', 20);
    out.push(c);
  }
  set('Sidebar', out, {});
}
return { made, components: lib.children.filter(n => n.type === 'COMPONENT' || n.type === 'COMPONENT_SET').map(n => n.name).filter(n => !n.startsWith('Icon/')) };
