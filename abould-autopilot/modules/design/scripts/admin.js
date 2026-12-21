// Console building helpers (admin panels and signed-in web apps). Send after lib.js: CFG + lib.js + admin.js + your build step.
// Column widths, alignment and chart labels are built in, so screens do not depend on hand-placing them.
const label = async (parent, chars, style, colour, o) => text(parent, chars, style || 'Web/Body S', colour || 'text/primary', o || {});

// Page header: back or breadcrumb, title, one line, primary button.
// o: {title, sub, crumb:'Plans', status, primary:'New plan', secondary:'Preview'}
const pageHeader = async (parent, o) => {
  const h = box(parent, 'Page header', { dir: 'row', gap: 16, cross: 'CENTER', w: 'fill' });
  const l = box(h, 'titles', { gap: 4, w: 'fill' });
  if (o.crumb) { const c = box(l, 'Breadcrumb', { dir: 'row', gap: 4, cross: 'CENTER', w: 'hug' }); await icon(c, 'back', 'text/secondary', 16); await label(c, o.crumb, 'Web/Label', 'text/secondary'); }
  const t = box(l, 'title row', { dir: 'row', gap: 12, cross: 'CENTER', w: 'hug' });
  await label(t, o.title, 'Web/H1');
  if (o.status) await use(t, 'Status pill', { Tone: o.tone || 'Neutral' }, { Label: o.status });
  if (o.sub) await label(l, o.sub, 'Web/Body S', 'text/secondary');
  for (const [name, variant] of [[o.secondary, 'Outline'], [o.primary, 'Primary']]) {
    if (!name) continue;
    const b = await use(h, 'Button', { Variant: variant }, { Label: name }); b.layoutSizingHorizontal = 'HUG'; b.resize(b.width, 40);
  }
  return h;
};

// Key number with its period and comparison. o: {label, value, delta:'+8%', period:'vs last 30 days', good:true}
const kpi = async (parent, o) => {
  if (!o.period) throw new Error('kpi needs a period or comparison: ' + o.label);
  const c = box(parent, 'KPI ' + o.label, { gap: 4, p: 16, r: CFG.radius ? CFG.radius.md : 12, bg: 'bg/card', line: true, w: 'fill' });
  await label(c, o.label, 'Web/Label', 'text/secondary'); await label(c, o.value, 'Web/H1');
  const r = box(c, 'comparison', { dir: 'row', gap: 8, w: 'hug' });
  if (o.delta) await label(r, o.delta, 'Web/Caption', o.good === false ? 'status/error' : 'status/success');
  await label(r, o.period, 'Web/Caption', 'text/secondary');
  return c;
};

// Dropdown: always has a chevron. o: {value, label, w}
const select = async (parent, o) => {
  const wrap = box(parent, 'Select ' + (o.label || o.value), { gap: 4, w: o.w || 'hug' });
  if (o.label) await label(wrap, o.label, 'Web/Label');
  const f = box(wrap, 'control', { dir: 'row', gap: 8, px: 12, h: 40, r: CFG.radius ? CFG.radius.sm : 8, cross: 'CENTER', main: 'SPACE_BETWEEN', bg: 'bg/card', line: true, w: o.w ? 'fill' : 'hug' });
  await label(f, o.value); const c = await icon(f, 'chevron', 'text/secondary', 16); c.name = 'chevron'; c.rotation = -90;
  return wrap;
};

// Toolbar: tabs with counts, a search of fixed width, filters. o: {tabs:[[name,count]], active, search, filters:[values], action}
const toolbar = async (parent, o) => {
  const t = box(parent, 'Toolbar', { dir: 'row', gap: 12, px: 16, py: 8, cross: 'CENTER', w: 'fill' });
  for (const [name, count] of o.tabs || []) {
    const on = name === (o.active || o.tabs[0][0]);
    const x = box(t, 'Tab ' + name, { dir: 'row', gap: 8, px: 12, h: 36, r: 8, cross: 'CENTER', bg: on ? 'bg/subtle' : undefined, w: 'hug' });
    await label(x, name, 'Web/Label', on ? 'text/primary' : 'text/secondary'); if (count !== undefined) await label(x, String(count), 'Web/Caption', 'text/secondary');
  }
  const gap = box(t, 'flex', { w: 'fill', h: 1 }); gap.layoutGrow = 1;
  if (o.search) { const s = box(t, 'Search', { dir: 'row', gap: 8, px: 12, h: 40, w: 320, r: 8, cross: 'CENTER', bg: 'bg/card', line: true }); await icon(s, 'search', 'text/secondary', 16); await label(s, o.search, 'Web/Body S', 'text/secondary'); }
  for (const f of o.filters || []) await select(t, { value: f });
  if (o.action) { const b = await use(t, 'Button', { Variant: 'Primary' }, { Label: o.action }); b.layoutSizingHorizontal = 'HUG'; b.resize(b.width, 40); }
  return t;
};

// Table. o: {width, columns:[{title, w, type:'main'|'text'|'number'|'status'|'actions', sort}], rows:[[cell,...]], total, page, rowHeight, select}
// main cell: {title, sub, initials}. status cell: {label, tone}. actions cell: ['edit','trash'] (icon names, at most 2).
// Widths are shared out so the table is filled by content, never by one blank middle. Columns must nearly fill the width.
const table = async (parent, o) => {
  const W = o.width, pad = 16, gap = 24, lead = o.select ? 32 + 24 : 0;
  const fixed = o.columns.reduce((a, c) => a + c.w, 0) + gap * (o.columns.length - 1) + pad * 2 + lead;
  if (fixed > W + 0.5) throw new Error('Table columns are ' + Math.round(fixed) + ' wide but the table is ' + W);
  const spare = W - fixed;
  if (spare > W * 0.12) throw new Error('Table has ' + Math.round(spare) + ' px spare. Add columns the role needs, or use a table with a detail panel; do not stretch.');
  const extra = spare / o.columns.length;
  const seen = new Map();
  o.rows.forEach((r, i) => {
    if (r.length !== o.columns.length) throw new Error('Row ' + i + ' has ' + r.length + ' cells for ' + o.columns.length + ' columns');
    const nums = r.filter((v, k) => o.columns[k].type === 'number').map(String);
    if (nums.length > 1) { const key = nums.join('|'); if (seen.has(key)) throw new Error('Rows ' + seen.get(key) + ' and ' + i + ' have identical numbers: fix the sample data'); seen.set(key, i); }
  });
  const t = box(parent, 'Table', { gap: 0, r: CFG.radius ? CFG.radius.md : 12, bg: 'bg/card', line: true, w: W });
  const line = (name, h, bg) => {
    const r = box(t, name, { dir: 'row', gap, px: pad, h, cross: 'CENTER', bg, w: 'fill' });
    r.strokes = [paint('border/default', r)]; r.strokeWeight = 1; r.strokeTopWeight = 0; r.strokeLeftWeight = 0; r.strokeRightWeight = 0; r.strokeBottomWeight = 1; return r;
  };
  const cell = (row, c) => box(row, 'Cell ' + (c.title || 'actions'), { dir: 'row', gap: 12, cross: 'CENTER', w: c.w + extra, main: c.type === 'number' ? 'MAX' : 'MIN' });
  const check = row => { const hit = box(row, 'Row select hit area', { w: 32, h: 32, main: 'CENTER', cross: 'CENTER' }); box(hit, 'tick box', { w: 16, h: 16, r: 4, line: true }); };
  const head = line('Table header', 40, 'bg/subtle'); if (o.select) check(head);
  for (const c of o.columns) { const x = cell(head, c); await label(x, (c.title || '') + (c.sort ? (c.sort === 'asc' ? ' ↑' : ' ↓') : ''), 'Web/Caption', 'text/secondary'); }
  const two = o.rows.some(r => r.some(v => v && v.sub));
  for (let i = 0; i < o.rows.length; i++) {
    const row = line('Table row', o.rowHeight || (two ? 60 : 52)); if (o.select) check(row);
    for (let k = 0; k < o.columns.length; k++) {
      const c = o.columns[k], v = o.rows[i][k], x = cell(row, c);
      if (c.type === 'main') {
        if (v.initials) { const a = box(x, 'avatar', { w: 32, h: 32, r: 999, bg: 'bg/subtle', main: 'CENTER', cross: 'CENTER' }); await label(a, v.initials, 'Web/Caption', 'text/secondary'); }
        const n = box(x, 'name', { gap: 0, w: 'fill' }); await label(n, v.title, 'Web/Label', 'text/primary', { fill: true }); if (v.sub) await label(n, v.sub, 'Web/Caption', 'text/secondary', { fill: true });
      } else if (c.type === 'status') await use(x, 'Status pill', { Tone: v.tone || 'Neutral' }, { Label: v.label });
      else if (c.type === 'actions') for (const name of v.slice(0, 2)) { const b = box(x, 'Icon button ' + name, { w: 32, h: 32, r: 8, main: 'CENTER', cross: 'CENTER' }); await icon(b, name, 'text/secondary', 16); }
      else await label(x, String(v));
    }
  }
  if (o.total !== undefined) {
    const f = box(t, 'Pagination', { dir: 'row', gap: 8, px: pad, h: 52, cross: 'CENTER', main: 'SPACE_BETWEEN', w: 'fill' });
    const per = o.rows.length, first = ((o.page || 1) - 1) * per + 1;
    await label(f, first + '–' + (first + per - 1) + ' of ' + o.total.toLocaleString('en-US'), 'Web/Caption', 'text/secondary');
    const n = box(f, 'pages', { dir: 'row', gap: 8, cross: 'CENTER', w: 'hug' });
    for (const dir of [180, 0]) { const b = box(n, 'Icon button page', { w: 32, h: 32, r: 8, line: true, main: 'CENTER', cross: 'CENTER' }); const i = await icon(b, 'chevron', 'text/secondary', 16); i.rotation = dir; }
  }
  return t;
};

// Bar chart from zero, with title, period, value scale and category labels. o: {title, period, unit, data:[[label, value]], w, h}
const barChart = async (parent, o) => {
  if (!o.title || !o.period || !o.data || !o.data.length) throw new Error('barChart needs title, period and data');
  const max = Math.max(...o.data.map(d => d[1])); if (!(max > 0)) throw new Error('barChart has no values: show an empty state instead');
  const mag = Math.pow(10, Math.floor(Math.log10(max))), top = [1, 2, 2.5, 5, 10].map(m => m * mag).find(v => v >= max);
  const c = box(parent, 'Chart ' + o.title, { gap: 16, p: 20, r: CFG.radius ? CFG.radius.md : 12, bg: 'bg/card', line: true, w: o.w || 'fill' });
  const head = box(c, 'chart title', { gap: 0, w: 'fill' });
  await label(head, o.title, 'Web/Title'); await label(head, o.period + (o.unit ? ' · ' + o.unit : ''), 'Web/Caption', 'text/secondary');
  const H = o.h || 240;
  const plot = box(c, 'plot', { dir: 'row', gap: 12, h: H, w: 'fill', cross: 'MAX' });
  const axis = box(plot, 'axis', { gap: 0, w: 'hug', h: H - 24, main: 'SPACE_BETWEEN', cross: 'MAX' });
  for (const v of [top, top / 2, 0]) await label(axis, v.toLocaleString('en-US'), 'Web/Caption', 'text/secondary');
  for (const [name, value] of o.data) {
    const col = box(plot, 'column', { gap: 8, cross: 'CENTER', main: 'MAX', w: 'fill', h: H });
    const bar = figma.createRectangle(); bar.name = 'bar'; col.appendChild(bar);
    bar.resize(24, Math.max(1, Math.round((H - 24) * value / top))); bar.topLeftRadius = bar.topRightRadius = 4; bar.fills = [paint('accent/primary', bar)];
    await label(col, name, 'Web/Caption', 'text/secondary');
  }
  return c;
};

// Label and value pairs kept close together, in columns. o: {title, items:[[label,value]], columns, w}
const keyValues = async (parent, o) => {
  const c = box(parent, o.title || 'Facts', { gap: 16, p: 20, r: CFG.radius ? CFG.radius.md : 12, bg: 'bg/card', line: true, w: o.w || 'fill' });
  if (o.title) await label(c, o.title, 'Web/Title');
  const n = o.columns || 2; let row;
  for (let i = 0; i < o.items.length; i++) {
    if (i % n === 0) row = box(c, 'fact row', { dir: 'row', gap: 24, w: 'fill' });
    const x = box(row, 'fact', { gap: 4, w: 'fill' }); await label(x, o.items[i][0], 'Web/Caption', 'text/secondary'); await label(x, String(o.items[i][1]), 'Web/Body S');
  }
  return c;
};
