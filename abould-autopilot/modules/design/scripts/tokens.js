// Step 1: colour tokens in BOTH modes, text styles, shadows. Needs lib.js.
// CFG: {font, brand:'#..', radius:{sm,md,lg,xl}, tint:'#..' (optional neutral tint), light:{token:hex}, dark:{token:hex} (optional overrides)}
const lum = c => { const f = x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
const ratio = (a, b) => { const x = lum(hex(a)), y = lum(hex(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + ['r', 'g', 'b'].map(k => Math.round((x[k] * (1 - t) + y[k] * t) * 255).toString(16).padStart(2, '0')).join(''); };
const readable = (colour, bg, toward, min) => { let c = colour; for (let t = 0; t <= 1 && ratio(c, bg) < min; t += 0.04) c = mix(colour, toward, t); return c; };
const brand = CFG.brand, tint = CFG.tint || brand;
const base = {
  light: { 'bg/app': mix('#F4F5F7', tint, 0.03), 'bg/card': '#FFFFFF', 'bg/elevated': '#FFFFFF', 'bg/subtle': mix('#ECEEF1', tint, 0.05), 'border/default': mix('#DFE2E7', tint, 0.06), 'text/primary': '#14161B', 'text/secondary': '#525866', 'status/success': '#146C43', 'status/error': '#B3261E', 'status/warning': '#7A4F00', 'status/info': '#1F5AA8' },
  dark: { 'bg/app': mix('#0C0D10', tint, 0.02), 'bg/card': mix('#17191D', tint, 0.03), 'bg/elevated': mix('#1F2227', tint, 0.03), 'bg/subtle': mix('#24272D', tint, 0.04), 'border/default': mix('#31353D', tint, 0.05), 'text/primary': '#F5F6F8', 'text/secondary': '#B4B9C3', 'status/success': '#5ED49A', 'status/error': '#FF7A70', 'status/warning': '#F2BC57', 'status/info': '#7FB2FF' }
};
const theme = mode => {
  const t = Object.assign({}, base[mode], CFG[mode] || {});
  const toward = mode === 'light' ? '#000000' : '#FFFFFF';
  t['accent/primary'] = t['accent/primary'] || brand;
  t['text/on-accent'] = t['text/on-accent'] || (ratio('#101010', t['accent/primary']) >= ratio('#FFFFFF', t['accent/primary']) ? '#101010' : '#FFFFFF');
  t['accent/soft'] = t['accent/soft'] || mix(t['bg/card'], brand, mode === 'light' ? 0.16 : 0.2);
  t['accent/text'] = t['accent/text'] || readable(readable(readable(brand, t['bg/card'], toward, 4.6), t['bg/app'], toward, 4.6), t['accent/soft'], toward, 4.6);
  t['text/tertiary'] = t['text/tertiary'] || readable(mix(t['text/secondary'], t['bg/card'], 0.25), t['bg/subtle'], toward, 4.5);
  t['text/secondary'] = readable(t['text/secondary'], t['bg/subtle'], toward, 4.5);
  for (const s of ['success', 'error', 'warning', 'info']) {
    t['status/' + s + '-soft'] = mix(t['bg/card'], t['status/' + s], 0.12);
    t['status/' + s] = readable(t['status/' + s], t['status/' + s + '-soft'], toward, 4.5);
  }
  t['text/on-photo'] = '#FFFFFF';
  t['bg/scrim'] = '#000000';
  return t;
};
const T = { light: theme('light'), dark: theme('dark') };
const fails = [];
for (const m of ['light', 'dark']) for (const [a, b, min] of [['text/primary', 'bg/app', 4.5], ['text/primary', 'bg/card', 4.5], ['text/secondary', 'bg/card', 4.5], ['accent/text', 'bg/card', 4.5], ['accent/text', 'accent/soft', 4.5], ['text/on-accent', 'accent/primary', 4.5]])
  if (ratio(T[m][a], T[m][b]) < min) fails.push(m + ': ' + a + ' on ' + b + ' = ' + ratio(T[m][a], T[m][b]).toFixed(2));
if (fails.length) throw new Error('Contrast fails, adjust CFG overrides: ' + fails.join('; '));

const cols = await figma.variables.getLocalVariableCollectionsAsync();
let col = cols.find(c => c.name === 'Tokens');
if (!col) col = figma.variables.createVariableCollection('Tokens');
if (col.modes[0].name !== 'Light') col.renameMode(col.modes[0].modeId, 'Light');
let dark = col.modes.find(m => m.name === 'Dark');
if (!dark) { try { dark = { modeId: col.addMode('Dark') }; } catch (e) { throw new Error('This Figma plan allows only one variable mode. Light and dark need a paid plan.'); } }
const lightId = col.modes[0].modeId;
for (const name of Object.keys(T.light)) {
  let v = V[name]; if (!v) v = figma.variables.createVariable(name, col, 'COLOR');
  // Transparency lives in the variable: a paint opacity is lost when a bound paint is re-applied.
  const a = name === 'bg/scrim' ? 0.55 : 1;
  v.setValueForMode(lightId, Object.assign({ a }, hex(T.light[name]))); v.setValueForMode(dark.modeId, Object.assign({ a }, hex(T.dark[name])));
}
// style: [size, line, weight]
const SCALE = {
  Mobile: { Display: [32, 40, 'ExtraBold'], H1: [24, 32, 'Bold'], H2: [20, 28, 'Bold'], Title: [16, 24, 'SemiBold'], Body: [16, 24, 'Regular'], 'Body S': [14, 20, 'Regular'], Label: [14, 20, 'SemiBold'], Caption: [12, 16, 'Medium'] },
  Web: { Display: [40, 48, 'ExtraBold'], H1: [28, 36, 'Bold'], H2: [20, 28, 'Bold'], Title: [16, 24, 'SemiBold'], Body: [16, 24, 'Regular'], 'Body S': [14, 20, 'Regular'], Label: [14, 20, 'SemiBold'], Caption: [12, 16, 'Medium'] }
};
for (const [pf, set] of Object.entries(SCALE)) for (const [n, [fs, lh, w]] of Object.entries(set)) {
  const name = pf + '/' + n; let s = ST[name]; if (!s) { s = figma.createTextStyle(); s.name = name; }
  s.fontName = { family: FAM, style: WEIGHT(w) }; s.fontSize = fs; s.lineHeight = { unit: 'PIXELS', value: lh };
}
const effects = await figma.getLocalEffectStylesAsync();
for (const [n, y, r, a] of [['Elevation/Card', 4, 16, 0.07], ['Elevation/Float', 12, 32, 0.14]]) {
  let s = effects.find(e => e.name === n); if (!s) { s = figma.createEffectStyle(); s.name = n; }
  s.effects = [{ type: 'DROP_SHADOW', color: { r: 0.05, g: 0.06, b: 0.1, a }, offset: { x: 0, y }, radius: r, spread: 0, visible: true, blendMode: 'NORMAL' }];
}
return { tokens: T, collection: col.id };
