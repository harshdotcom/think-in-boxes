// Every technical diagram of the course, drawn from a few lines of text at build time.
//   boxes (arch, flow, state, usecase, comp)   class   table (ER)   seq   time   chart   ring   tree   cells   layers   quad
import { readFileSync } from 'node:fs';
const W8 = JSON.parse(readFileSync(new URL('./font-widths.json', import.meta.url)));
export const textWidth = (s, size, font = 'sans') => { let t = 0; for (const ch of String(s)) t += W8[font][ch] ?? .6; return t * size; };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = n => Math.round(n * 10) / 10, P = (...a) => a.map(v => typeof v === 'number' ? n1(v) : v).join(' ');

// ---- a sheet to draw on, that complains when words collide or leave it ----
export function sheet(name, warn) {
  const out = [], words = [], solid = []; let s0 = null;
  const at = o => { const s = o?.s ?? s0; return s ? ` data-s="${s}"${o?.till ? ` data-till="${o.till}"` : ''}` : ''; };
  const S = {
    out, words, solid, put: (h, o) => out.push(at(o) ? `<g${at(o)}>${h}</g>` : h), step: s => { s0 = s; },
    text(x, y, str, o = {}) {
      const size = o.size ?? 14, font = o.mono ? 'mono' : o.hand ? 'hand' : 'sans', a = o.anchor ?? 'middle', L = String(str).split('\\n').flatMap(l => l.split('\n'));
      L.forEach((l, i) => { if (!l.trim()) return;
        for (const ch of l) if (W8[font][ch] === undefined && !/\s/.test(ch)) if (!(ch === '\u20b9')) warn(`${name}: the letter "${ch}" is not in the font (use words or draw it)`);
        const w = textWidth(l, size, font), yy = y + i * size * 1.25, x0 = a === 'middle' ? x - w / 2 : a === 'end' ? x - w : x, bb = [x0, yy - size * .74, x0 + w, yy + size * .2];
        if (!o.quiet) for (const [t, b, q] of words) if (!q && !(o.s && o.till) && bb[0] < b[2] - 1 && bb[2] > b[0] + 1 && bb[1] < b[3] - 1 && bb[3] > b[1] + 1) warn(`${name}: "${l}" overlaps "${t}"`);
        words.push([l, bb, o.quiet || o.till]);
        S.put(`<text class="${o.mono ? 'mo' : o.hand ? 'ha' : 'sa'}${o.c ? ' t-' + o.c : ''}${o.b ? ' b' : ''}${o.halo ? ' halo' : ''}${o.u ? ' u' : ''}${o.i ? ' i' : ''}" x="${n1(x)}" y="${n1(yy)}" font-size="${size}"${a === 'start' ? '' : ` text-anchor="${a}"`}>${esc(l)}</text>`, o); });
      return L.length;
    },
    line: (d, o = {}) => S.put(`<path class="ln s-${o.c ?? 'ink'}${o.f ? ' f-' + o.f : ' nof'}${o.dash ? ' dash' : ''}" d="${d}" stroke-width="${o.w || (o.c === 'grid' ? 1.2 : 2)}"/>`, o),
    rect: (x, y, w, h, o = {}) => S.put(`<rect class="ln s-${o.c ?? 'ink'} f-${o.f ?? 'card'}${o.dash ? ' dash' : ''}" x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" rx="${o.r ?? 8}" stroke-width="${o.w || (o.c === 'grid' ? 1.2 : 2)}"/>`, o),
    circle: (x, y, r, o = {}) => S.put(`<circle stroke-width="2" class="ln s-${o.c ?? 'ink'} f-${o.f ?? 'card'}" cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}"/>`, o),
    // arrow heads: v open, tri hollow triangle, dia hollow diamond, dot filled diamond, one/many for tables
    head(x, y, g, kind, o = {}) {
      const c = o.c ?? 'ink', p = (r, a) => [x + Math.cos(g + a) * r, y + Math.sin(g + a) * r];
      if (kind === 'v') S.line(`M${P(...p(10, 2.62))}L${P(x, y)}L${P(...p(10, -2.62))}`, { ...o, dash: 0 });
      if (kind === 'full') S.line(`M${P(...p(11, 2.66))}L${P(x, y)}L${P(...p(11, -2.66))}Z`, { ...o, f: c, dash: 0 });
      if (kind === 'tri') S.line(`M${P(...p(15, 2.62))}L${P(x, y)}L${P(...p(15, -2.62))}Z`, { ...o, f: 'bg', dash: 0 });
      if (kind === 'dia' || kind === 'dot') { const b = p(18, Math.PI); S.line(`M${P(x, y)}L${P(...p(10.5, 2.62))}L${P(...b)}L${P(...p(10.5, -2.62))}Z`, { ...o, f: kind === 'dot' ? c : 'bg', dash: 0 }); }
      const bar = d => { const b = [x - Math.cos(g) * d, y - Math.sin(g) * d], q = [-Math.sin(g) * 7, Math.cos(g) * 7]; S.line(`M${P(b[0] + q[0], b[1] + q[1])}L${P(b[0] - q[0], b[1] - q[1])}`, { ...o, dash: 0 }); };
      const foot = () => { const b = [x - Math.cos(g) * 13, y - Math.sin(g) * 13], q = [-Math.sin(g) * 8, Math.cos(g) * 8]; S.line(`M${P(x + q[0], y + q[1])}L${P(...b)}L${P(x - q[0], y - q[1])}`, { ...o, dash: 0 }); };
      const ring = d => S.put(`<circle stroke-width="2" class="ln s-${c} f-bg" cx="${n1(x - Math.cos(g) * d)}" cy="${n1(y - Math.sin(g) * d)}" r="4.5"/>`, o);
      if (kind === '1') { bar(7); bar(12); } if (kind === '0..1') { bar(7); ring(16); } if (kind === '1..*') { foot(); bar(17); } if (kind === '*' || kind === '0..*') { foot(); ring(18); }
    },
    svg(w, h, alt, cls = '') { return `<svg class="dia${cls ? ' ' + cls : ''}" viewBox="0 0 ${n1(w)} ${n1(h)}" style="--w:${Math.round(w)}" role="img" aria-label="${esc(alt ?? '')}" xmlns="http://www.w3.org/2000/svg">${out.join('')}</svg>`; },
    fits(w, h) { for (const [t, b] of words) if (b[0] < 0 || b[2] > w || b[1] < 0 || b[3] > h) warn(`${name}: "${t}" leaves the picture (${Math.round(b[0])}..${Math.round(b[2])} of ${Math.round(w)}, y ${Math.round(b[3])} of ${Math.round(h)})`); },
  };
  return S;
}

// ---- what each kind of box looks like. One colour, one meaning, in the whole course ----
// n people and their devices, b the way in, g work, y memory, o storage, v waiting, m guessing, grey outside
const ICON = {
  phone: 'M8 3h8a1.6 1.6 0 0 1 1.6 1.6v14.8A1.6 1.6 0 0 1 16 21H8a1.6 1.6 0 0 1-1.6-1.6V4.6A1.6 1.6 0 0 1 8 3zM10.5 18h3', web: 'M3.5 5h17v14h-17zM3.5 9h17M6 7h.1M8.5 7h.1', person: 'M12 11.5a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM5 20c.4-4 3-6 7-6s6.600 2 7 6',
  gate: 'M4 20V10a8 8 0 0 1 16 0v10M9 20v-9M15 20v-9M12 20V9.500', dns: 'M12 3v18M12 5h7l2 2.200-2 2.300h-7M12 11.500H5L3 13.700 5 16h7', cdn: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', app: 'M5 4.500h14v6H5zM5 13.500h14v6H5zM8 7.500h.1M8 16.500h.1M12 7.500h4M12 16.500h4', worker: 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M18.400 5.600l-2.200 2.200M7.800 16.200l-2.200 2.200',
  cache: 'M4 4h16v11l-5 5H4zM15 20v-5h5M8 8.500h8M8 12h5', blob: 'M4 7l8-3.500L20 7v10l-8 3.500L4 17zM4 7l8 3.500L20 7M12 10.500v10', search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.300 15.300L21 21', log: 'M3 8h18v8H3zM7.500 8v8M12 8v8M16.500 8v8', model: 'M12 4c5 0 8 2.800 8 7.500S17 19 12 19s-8-2.800-8-7.500S7 4 12 4zM9.700 9.700c.2-1.500 1.200-2.200 2.400-2.200 1.400 0 2.400.8 2.400 2.100 0 1.700-2.400 1.900-2.400 3.600M12.100 15.700v.1', gpu: 'M5 7h14v10H5zM8.500 10h3v4h-3zM14 10h2v4h-2zM8 7V4M12 7V4M16 7V4M8 20v-3M12 20v-3M16 20v-3',
  ext: 'M10 5H5v14h14v-5M13 4h7v7M20 4l-9 9', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2', monitor: 'M3.500 5h17v11h-17zM9 20h6M12 16v4M6.500 11l2.500-2.500 3 3.500 3-4 2.500 2', cron: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2', file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', mail: 'M3.500 6h17v12h-17zM3.500 7l8.500 6 8.500-6', vector: 'M5 6h.1M9 11h.1M7 17h.1M14 8h.1M18 14h.1M13 17h.1M17 5h.1M9 11l5-3M14 8l4 6', tool: 'M14.500 6.500a4 4 0 0 0-5 5L4 17l3 3 5.500-5.500a4 4 0 0 0 5-5L15 12l-3-3z', box: 'M4 8h16v11H4zM4 8l3-4h10l3 4M12 4v4', shield: 'M12 3l8 3v6c0 5-3.500 7.500-8 9-4.500-1.500-8-4-8-9V6z', car: 'M4 16v-4l2.500-5h11L20 12v4zM4 12h16M7.500 18.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM16.500 18.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3z',
};
export const KIND = {
  client: ['n', 'phone'], web: ['n', 'web'], person: ['n', 'person'], dns: ['b', 'dns'], cdn: ['b', 'cdn'], gate: ['b', 'gate'], auth: ['b', 'lock'], shield: ['b', 'shield'], app: ['g', 'app'], worker: ['g', 'worker'], cron: ['g', 'cron'], tool: ['g', 'tool'], cache: ['y', 'cache'], db: ['o', 0, 'can'], blob: ['o', 'blob'], search: ['o', 'search'], store: ['o', 'file'], vector: ['o', 'vector'], queue: ['v', 0, 'tube'], log: ['v', 'log'], topic: ['v', 'mail'], model: ['m', 'model'], gpu: ['m', 'gpu'], ext: ['x', 'ext'], monitor: ['x', 'monitor'], car: ['n', 'car'], box: ['n', 'box'],
  // plain shapes: flow charts, states, use cases, components
  step: ['p', 0], start: ['k', 0, 'pill'], end: ['k', 0, 'pill'], ask: ['y', 0, 'rhomb'], io: ['b', 0, 'slant'], sub: ['v', 0, 'sub'], state: ['g', 0, 'pill2'], final: ['g', 0, 'pill3'], bad: ['r', 0, 'pill2'], case: ['b', 0, 'oval'], proc: ['g', 0, 'oval'], keep: ['o', 0, 'open'], comp: ['g', 0, 'comp'], pack: ['y', 0, 'pack'], note: ['y', 0, 'note'], err: ['r', 0], ok: ['g', 0], actor: ['n', 0, 'actor'], dot: ['k', 0, 'dot'],
};
const quoted = s => { const q = []; const rest = s.replace(/"((?:\\"|[^"])*)"/g, (m, t) => { q.push(t.replace(/\\"/g, '"')); return ' '; }); return [rest, q]; };
const optsOf = s => { const o = {}; const rest = s.replace(/\{([^}]*)\}/g, (m, t) => { for (const w of t.trim().split(/\s+/)) { const i = w.indexOf('='); if (i < 0) o[w] = true; else o[w.slice(0, i)] = /^-?\d*\.?\d+$/.test(w.slice(i + 1)) ? +w.slice(i + 1) : w.slice(i + 1); } return ' '; }); return [rest, o]; };
const EDGE = /^(\S+)\s+(<->|<~>|->|~>|-x|~x|--\|>|\.\.\|>|\*--|o--|-->|\.\.>|--|\.\.|(?:1|0\.\.1|1\.\.\*|\*|0\.\.\*)--(?:1|0\.\.1|1\.\.\*|\*|0\.\.\*))\s+(\S+)$/;

export function parseGraph(code, fail) {
  const nodes = {}, edges = [], groups = [], steps = []; let s = 0, cur = null;
  for (const raw of code.split('\n')) {
    const l0 = raw.trim(); if (!l0 || l0.startsWith('#') && !(cur && cur.kind !== 'table' && /^# \w+(\(|:)/.test(l0))) continue;
    let m;
    if ((m = /^step\s+"(.*)"$/.exec(l0))) { steps.push(m[1]); s = steps.length; cur = null; continue; }
    const [l1, q] = quoted(l0), [l2, o] = optsOf(l1), l = l2.trim().replace(/\s+/g, ' ');
    if ((m = EDGE.exec(l))) { edges.push({ a: m[1], op: m[2], b: m[3], label: q[0] ?? '', o, s }); cur = null; continue; }
    if (/^group\b/.test(l)) { groups.push({ title: q[0] ?? '', o, ids: l.replace(/^group\s*:?\s*/, '').split(/[ ,]+/).filter(Boolean), s }); continue; }
    if ((m = /^(class|interface|abstract|enum|table|object)\s+(\S+)\s+@(-?[\d.]+),(-?[\d.]+)$/.exec(l))) { cur = nodes[m[2]] = { id: m[2], kind: m[1], x: +m[3], y: +m[4], title: q[0] ?? m[2], rows: [], o, s }; continue; }
    if ((m = /^\[\*\]\s*@(-?[\d.]+),(-?[\d.]+)$/.exec(l))) { nodes['[*]'] = { id: '[*]', kind: 'dot', x: +m[1], y: +m[2], title: '', o, s }; continue; }
    if ((m = /^([\w.-]+)(?:\*(\d+))?\s*:\s*(\w+)\s+@(-?[\d.]+),(-?[\d.]+)$/.exec(l))) { if (!KIND[m[3]]) { fail(`no kind of box called "${m[3]}"`); continue; } nodes[m[1]] = { id: m[1], many: +(m[2] ?? 1), kind: m[3], x: +m[4], y: +m[5], title: q[0] ?? m[1], sub: q[1] ?? '', o, s }; cur = null; continue; }
    if (cur) { cur.rows.push(l0); continue; }
    fail(`cannot read the line: ${l0}`);
  }
  for (const e of edges) for (const id of [e.a, e.b]) if (!nodes[id]) { fail(`the arrow "${e.a} ${e.op} ${e.b}" needs a box called ${id}`); }
  for (const g of groups) for (const id of g.ids) if (!nodes[id]) fail(`the group "${g.title}" names ${id}, which is not there`);
  return { nodes: Object.values(nodes), by: nodes, edges: edges.filter(e => nodes[e.a] && nodes[e.b]), groups: groups.map(g => ({ ...g, ids: g.ids.filter(i => nodes[i]) })).filter(g => g.ids.length), steps };
}
const wrapT = s => String(s).split('\\n');
function measure(n) {
  const T = wrapT(n.title), tw = Math.max(...T.map(l => textWidth(l, 14.5)));
  if (n.rows) { // class or table
    const mono = 12.5, R = n.rows, rw = Math.max(0, ...R.map(r => textWidth(r.replace(/\s+(PK|FK|UK)\b/g, '   $1 '), mono, 'mono'))), st = { interface: 1, abstract: 1, enum: 1 }[n.kind];
    n.w = Math.max(110, tw + 28, rw + 24); n.hd = (st ? 44 : 32); const a = R.filter(r => !/\(/.test(r)), b = R.filter(r => /\(/.test(r)); n.att = n.kind === 'table' || n.kind === 'enum' || n.kind === 'object' ? R : a; n.met = n.att === R ? [] : b; n.h = n.hd + (n.att.length ? n.att.length * 18 + 10 : 0) + (n.met.length ? n.met.length * 18 + 10 : 0) + (R.length ? 0 : 6); return;
  }
  const [, icon, shape] = KIND[n.kind], subs = n.sub ? wrapT(n.sub) : [], sw = Math.max(0, ...subs.map(l => textWidth(l, 12.5)));
  n.tl = T; n.sl = subs; const th = T.length * 18 + subs.length * 16;
  n.w = Math.max(shape === 'pill2' || shape === 'pill3' || shape === 'pill' ? 74 : 96, Math.max(tw, sw) + (icon ? 54 : 30)); n.h = Math.max(46, th + 20);
  if (shape === 'can') { n.w = Math.max(96, Math.max(tw, sw) + 26); n.h = th + 38; }
  if (shape === 'tube') { n.w = Math.max(tw, sw) + 48; n.h = Math.max(46, th + 20); }
  if (shape === 'rhomb') { n.w = Math.max(tw, sw) * 1.35 + 56; n.h = th * 1.5 + 34; }
  if (shape === 'oval') { n.w = Math.max(tw, sw) * 1.15 + 40; n.h = th + 32; }
  if (shape === 'slant') n.w += 20; if (shape === 'sub') n.w += 12; if (shape === 'comp') n.w += 14; if (shape === 'pack') n.h += 12;
  if (shape === 'dot') n.w = n.h = 18; if (shape === 'actor') { n.w = Math.max(44, tw + 6); n.h = 62 + T.length * 17; }
}
function drawNode(S, n) {
  const x = n.cx - n.w / 2, y = n.cy - n.h / 2, w = n.w, h = n.h, o = { s: n.s || undefined, till: n.o.till };
  if (n.rows) {
    const hue = n.o.c ?? { interface: 'b', abstract: 'v', enum: 'y', table: 'o', object: 'n' }[n.kind] ?? 'g', c = n.o.hot ? 'r' : hue;
    S.rect(x, y, w, h, { ...o, c, f: 'card', r: 7 }); S.line(`M${P(x, y + n.hd)}V${n1(y + 7)}q0 -7 7 -7H${n1(x + w - 7)}q7 0 7 7V${n1(y + n.hd)}Z`, { ...o, c, f: c + 'b' });
    const st = { interface: 'interface', abstract: 'abstract', enum: 'enum' }[n.kind]; if (st) S.text(n.cx, y + 15, `\u00ab${st}\u00bb`, { ...o, size: 11.5, c: 'soft', quiet: 1 });
    S.text(n.cx, y + n.hd - 11, n.title, { ...o, size: 14.5, b: 1, i: n.kind === 'abstract', u: n.kind === 'object', quiet: 1 });
    let yy = y + n.hd + 5; const row = r => { const k = /\s+(PK|FK|UK)(?:\s+(PK|FK|UK))?\s*$/.exec(r); if (k && n.kind === 'table') { S.text(x + w - 9, yy + 13, [k[1], k[2]].filter(Boolean).join(' '), { ...o, size: 11, c: k[1] === 'PK' ? 'o' : 'b', anchor: 'end', b: 1, quiet: 1 }); r = r.slice(0, k.index); } const ab = /^\*?abstract\s/.test(r); S.text(x + 10, yy + 13, r.replace(/^abstract\s+/, ''), { ...o, size: 12.5, mono: 1, anchor: 'start', i: ab, quiet: 1 }); yy += 18; };
    n.att.forEach(row); if (n.met.length) { if (n.att.length) { yy += 5; S.line(`M${P(x, yy)}H${n1(x + w)}`, { ...o, c }); yy += 5; } n.met.forEach(row); }
    return;
  }
  let [hue, icon, shape] = KIND[n.kind]; const c = n.o.c ?? (n.o.hot ? 'r' : hue), f = c === 'x' ? 'bg' : c === 'p' ? 'card' : c + 'b', dash = c === 'x' || n.o.dash, sc = c === 'p' ? 'edge' : c === 'x' ? 'edge' : c;
  if (n.o.icon && ICON[n.o.icon]) icon = n.o.icon;
  if (shape === 'dot') { S.circle(n.cx, n.cy, 8, { ...o, c: 'ink', f: 'ink' }); return; }
  if (shape === 'actor') { const t = y + 13; S.circle(n.cx, t, 9, { ...o, c: 'n', f: 'nb' }); S.line(`M${P(n.cx, t + 9)}V${n1(t + 30)}M${P(n.cx - 14, t + 17)}H${n1(n.cx + 14)}M${P(n.cx - 11, t + 46)}L${P(n.cx, t + 30)}L${P(n.cx + 11, t + 46)}`, { ...o, c: 'n' }); n.tl.forEach((l, i) => S.text(n.cx, t + 64 + i * 17, l, { ...o, size: 14, quiet: 1 })); return; }
  const base = (dx, dy, faint) => { const q = { ...o, c: sc, f, dash }; const X = x + dx, Y = y + dy;
    if (shape === 'can') { S.line(`M${P(X, Y + 9)}V${n1(Y + h - 9)}A${P(w / 2, 9)} 0 0 0 ${P(X + w, Y + h - 9)}V${n1(Y + 9)}`, q); S.line(`M${P(X, Y + 9)}A${P(w / 2, 9)} 0 1 1 ${P(X + w, Y + 9)}A${P(w / 2, 9)} 0 1 1 ${P(X, Y + 9)}Z`, q); }
    else if (shape === 'tube') { S.line(`M${P(X + 11, Y)}H${n1(X + w - 11)}A${P(11, h / 2)} 0 0 1 ${P(X + w - 11, Y + h)}H${n1(X + 11)}A${P(11, h / 2)} 0 0 1 ${P(X + 11, Y)}Z`, q); S.line(`M${P(X + w - 11, Y)}A${P(11, h / 2)} 0 0 0 ${P(X + w - 11, Y + h)}`, { ...q, f: 0 }); }
    else if (shape === 'pill' || shape === 'pill2' || shape === 'pill3') { S.rect(X, Y, w, h, { ...q, r: h / 2 }); if (shape === 'pill3') S.rect(X + 4, Y + 4, w - 8, h - 8, { ...q, f: 'none', r: h / 2 - 4 }); }
    else if (shape === 'rhomb') S.line(`M${P(X, Y + h / 2)}L${P(X + w / 2, Y)}L${P(X + w, Y + h / 2)}L${P(X + w / 2, Y + h)}Z`, q);
    else if (shape === 'oval') S.put(`<ellipse stroke-width="2" class="ln s-${sc} f-${f}" cx="${n1(X + w / 2)}" cy="${n1(Y + h / 2)}" rx="${n1(w / 2)}" ry="${n1(h / 2)}"/>`, o);
    else if (shape === 'slant') S.line(`M${P(X + 14, Y)}H${n1(X + w)}L${P(X + w - 14, Y + h)}H${n1(X)}Z`, q);
    else if (shape === 'open') { S.rect(X, Y, w, h, { ...q, c: 'none', r: 0 }); S.line(`M${P(X, Y)}H${n1(X + w)}M${P(X, Y + h)}H${n1(X + w)}M${P(X, Y)}V${n1(Y + h)}`, { ...q, f: 0 }); }
    else if (shape === 'pack') { S.line(`M${P(X, Y + 12)}V${n1(Y + 4)}q0 -4 4 -4H${n1(X + 42)}q4 0 4 4V${n1(Y + 12)}`, q); S.rect(X, Y + 12, w, h - 12, { ...q, r: 5 }); }
    else if (shape === 'note') { S.line(`M${P(X, Y)}H${n1(X + w - 12)}L${P(X + w, Y + 12)}V${n1(Y + h)}H${n1(X)}Z`, q); S.line(`M${P(X + w - 12, Y)}V${n1(Y + 12)}H${n1(X + w)}`, { ...q, f: 0 }); }
    else { S.rect(X, Y, w, h, { ...q, r: 9 }); if (shape === 'sub') S.line(`M${P(X + 8, Y)}V${n1(Y + h)}M${P(X + w - 8, Y)}V${n1(Y + h)}`, { ...q, f: 0 }); if (shape === 'comp') { S.rect(X - 7, Y + h / 2 - 14, 14, 9, { ...q, r: 2 }); S.rect(X - 7, Y + h / 2 + 5, 14, 9, { ...q, r: 2 }); } } };
  if (n.many > 1) { base(8, -8); if (n.many > 2) base(4, -4); } base(0, 0);
  if (icon) S.put(`<g transform="translate(${P(x + 10, y + h / 2 - 11)}) scale(.92)"><path stroke-width="1.9" class="ln nof s-${sc}" d="${ICON[icon]}"/></g>`, o);
  const T = n.tl, L = n.sl, th = T.length * 18 + L.length * 16, tx = icon ? x + 40 : n.cx + (shape === 'tube' ? -4 : 0), a = icon ? 'start' : 'middle'; let ty = y + (shape === 'can' ? 14 : shape === 'pack' ? 12 : 0) + (h - (shape === 'can' ? 14 : shape === 'pack' ? 12 : 0) - th) / 2 + 13.5;
  T.forEach(l => { S.text(tx, ty, l, { ...o, size: 14.5, b: 1, anchor: a, quiet: 1 }); ty += 18; }); L.forEach(l => { S.text(tx, ty - 1, l, { ...o, size: 12.5, c: 'soft', anchor: a, quiet: 1 }); ty += 16; });
  if (n.many > 3) S.text(x + 6, y - 13, '\u00d7' + n.many, { ...o, size: 13, c: 'soft', anchor: 'start', b: 1, quiet: 1 });
  if (n.o.x) S.line(`M${P(x + w - 14, y - 6)}l16 16m0 -16l-16 16`, { ...o, c: 'r', w: 4 });
}
// a grid that opens up as far as its boxes and words need
function place(g, o = {}) {
  g.nodes.forEach(measure); const cols = [...new Set(g.nodes.map(n => Math.floor(n.x)))].sort((a, b) => a - b), rows = [...new Set(g.nodes.map(n => Math.floor(n.y)))].sort((a, b) => a - b);
  const x0 = Math.min(...cols), x1 = Math.max(...g.nodes.map(n => Math.ceil(n.x))), y0 = Math.min(...rows), y1 = Math.max(...g.nodes.map(n => Math.ceil(n.y)));
  const W = {}, H = {}; for (let i = x0; i <= x1; i++) W[i] = 26; for (let i = y0; i <= y1; i++) H[i] = 26;
  for (const n of g.nodes) { if (Number.isInteger(n.x)) W[n.x] = Math.max(W[n.x], n.w); if (Number.isInteger(n.y)) H[n.y] = Math.max(H[n.y], n.h + (n.many > 3 ? 24 : n.many > 1 ? 8 : 0)); }
  const gx = {}, gy = {}, base = o.gx ?? 46, by = o.gy ?? 40; for (let i = x0; i < x1; i++) gx[i] = base; for (let i = y0; i < y1; i++) gy[i] = by;
  const zone = n => g.groups.filter(q => q.ids.includes(n.id)).length;
  for (const e of g.edges) { const a = g.by[e.a], b = g.by[e.b], c0 = Math.min(a.x, b.x), c1 = Math.max(a.x, b.x), lw = Math.max(0, ...wrapT(e.label).map(l => textWidth(l, 12.5))) + (e.op.includes('|') || /^[*o]--/.test(e.op) ? 34 : 26) + (e.o.a || e.o.b ? 26 : 0) + (zone(a) !== zone(b) ? 34 : 0);
    if (a.y === b.y && Number.isInteger(c0) && Number.isInteger(c1) && c1 - c0 >= 1) { const free = g.nodes.some(n => n.y === a.y && n.x > c0 && n.x < c1) ? 0 : 1; if (free) { let have = 0; for (let i = c0; i < c1; i++) { have += gx[i] ?? base; if (i > c0) have += W[i]; } const need = lw + (c1 - c0 > 1 ? 0 : 0) - ((W[c0] - a.w) / 2 + (W[c1] - b.w) / 2); if (e.label && need > have) gx[c0] += need - have; } }
    if (a.x === b.x && e.label && Math.abs(a.y - b.y) >= 1) { const r = Math.floor(Math.min(a.y, b.y)); gy[r] = Math.max(gy[r] ?? by, by + 14 + wrapT(e.label).length * 8); } }
  const memb = g.groups.filter(q => q.title); if (g.groups.length) { for (const k in gx) gx[k] = Math.max(gx[k], 62); for (const k in gy) gy[k] = Math.max(gy[k], 58); }
  const CX = {}, CY = {}; let x = 0; for (let i = x0; i <= x1; i++) { CX[i] = x + W[i] / 2; x += W[i] + (gx[i] ?? 0); } let y = 0; for (let i = y0; i <= y1; i++) { CY[i] = y + H[i] / 2; y += H[i] + (gy[i] ?? 0); }
  const at = (M, v) => { const f = Math.floor(v), c = Math.ceil(v); return f === c ? M[f] : M[f] + (M[c] - M[f]) * (v - f); };
  for (const n of g.nodes) { n.cx = at(CX, n.x) + (+(n.o.dx ?? 0)); n.cy = at(CY, n.y) + (+(n.o.dy ?? 0)); }
}
const side = (n, d, off = 0) => { const sh = n.rows ? '' : KIND[n.kind][2], w = n.w / 2, h = n.h / 2; if (sh === 'actor' && (d === 'l' || d === 'r')) return [n.cx + (d === 'l' ? -20 : 20), n.cy - 12 + off]; const m = n.many > 2 ? 8 : n.many > 1 ? 8 : 0; return d === 'l' ? [n.cx - w, n.cy + off] : d === 'r' ? [n.cx + w + m, n.cy + off] : d === 't' ? [n.cx + off, n.cy - h - m] : [n.cx + off, n.cy + h]; };
const crossBox = (p, q, n, m = 3) => { const x0 = n.cx - n.w / 2 + m, x1 = n.cx + n.w / 2 - m, y0 = n.cy - n.h / 2 + m, y1 = n.cy + n.h / 2 - m; if (Math.max(p[0], q[0]) < x0 || Math.min(p[0], q[0]) > x1 || Math.max(p[1], q[1]) < y0 || Math.min(p[1], q[1]) > y1) return false; if (p[0] === q[0] || p[1] === q[1]) return true; for (let t = 0; t <= 1; t += .02) { const x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; if (x > x0 && x < x1 && y > y0 && y < y1) return true; } return false; };
export function graph(code, { name = 'diagram', alt = '', gx, gy } = {}, warn = console.warn) {
  const g = parseGraph(code, m => warn(`${name}: ${m}`)); if (!g.nodes.length) return { svg: '', steps: [] };
  place(g, { gx: gx && +gx, gy: gy && +gy }); for (const a of g.nodes) for (const b of g.nodes) if (a.id < b.id && !(a.o.till && b.s > a.o.till) && !(b.o.till && a.s > b.o.till) && Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 + 3 && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2 + 3) warn(`${name}: the boxes ${a.id} and ${b.id} touch or overlap`); const S = sheet(name, warn);
  // groups first, the widest at the back
  const depth = q => g.groups.filter(r => r !== q && r.ids.every(i => q.ids.includes(i)) && r.ids.length < q.ids.length).length, boxes = g.groups.map(q => { const N = q.ids.map(i => g.by[i]), p = 16 + depth(q) * 13, t = q.title ? 20 : 0, x0 = Math.min(...N.map(n => n.cx - n.w / 2)) - p, x1 = Math.max(...N.map(n => n.cx + n.w / 2 + (n.many > 1 ? 8 : 0))) + p, y0 = Math.min(...N.map(n => n.cy - n.h / 2 - (n.many > 3 ? 24 : n.many > 1 ? 8 : 0))) - p - t - depth(q) * 8, y1 = Math.max(...N.map(n => n.cy + n.h / 2)) + p, need = textWidth(q.title, 13) + 24; return { q, x0, y0, x1: Math.max(x1, x0 + need), y1 }; });
  for (const b of [...boxes].sort((a, b) => b.q.ids.length - a.q.ids.length)) { const o = { s: b.q.s || undefined, till: b.q.o.till }, c = b.q.o.c ?? 'edge'; S.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, { ...o, c, f: c === 'edge' ? 'zone' : c + 'z', dash: !b.q.o.solid, r: 14 }); if (b.q.title) S.text(b.x0 + 12, b.y0 + 17, b.q.title, { ...o, size: 13, c: c === 'edge' ? 'soft' : c, anchor: 'start', b: 1 }); for (const n of g.nodes) if (!b.q.ids.includes(n.id) && !(b.q.o.till && n.s > b.q.o.till) && !(n.o.till && b.q.s > n.o.till) && n.cx > b.x0 && n.cx < b.x1 && n.cy > b.y0 && n.cy < b.y1) warn(`${name}: ${n.id} stands inside the group "${b.q.title}" but is not in it`); }
  // arrows
  const pairs = {}, labels = []; for (const e of g.edges) { const k = [e.a, e.b].sort().join('|'); if (pairs[k]?.some(f => f.o.till && e.s > f.o.till)) { (pairs[k + '+'] ??= []).push(e); e.k = k + '+'; } else { (pairs[k] ??= []).push(e); e.k = k; } }
  const lines = [];
  for (const e of g.edges) {
    const a = g.by[e.a], b = g.by[e.b], K = pairs[e.k], i = K.indexOf(e), off = K.length > 1 && e.a !== e.b ? (i - (K.length - 1) / 2) * 20 : 0, dx = b.cx - a.cx, dy = b.cy - a.cy; let pts;
    if (a === b) { const k = K.indexOf(e), d = e.o.from ?? 't'; if (d === 'b') { const y = a.cy + a.h / 2; pts = [[a.cx + 14, y], [a.cx + 14, y + 24 + k * 16], [a.cx - 14, y + 24 + k * 16], [a.cx - 14, y]]; } else { const y = a.cy - a.h / 2; pts = [[a.cx - 14, y], [a.cx - 14, y - 24 - k * 16], [a.cx + 14, y - 24 - k * 16], [a.cx + 14, y]]; } }
    else {
      const overX = Math.abs(dx) < Math.min(a.w, b.w) / 2 - 6, overY = Math.abs(dy) < Math.min(a.h, b.h) / 2 - 6;
      let f = e.o.from, t = e.o.to; const op1 = e.op;
      if (!f && !t && op1.includes('|>') && Math.abs(dy) > (a.h + b.h) / 2 + 8) { f = dy > 0 ? 'b' : 't'; t = dy > 0 ? 't' : 'b'; }
      if (!f && !t) { if (overY) { f = dx > 0 ? 'r' : 'l'; t = dx > 0 ? 'l' : 'r'; } else if (overX) { f = dy > 0 ? 'b' : 't'; t = dy > 0 ? 't' : 'b'; } else if (e.o.hv) { f = dx > 0 ? 'r' : 'l'; t = dy > 0 ? 't' : 'b'; } else if (e.o.vh) { f = dy > 0 ? 'b' : 't'; t = dx > 0 ? 'l' : 'r'; } else if (e.o.v || Math.abs(dx) - (a.w + b.w) / 2 < 24) { f = dy > 0 ? 'b' : 't'; t = dy > 0 ? 't' : 'b'; } else { f = dx > 0 ? 'r' : 'l'; t = dx > 0 ? 'l' : 'r'; } }
      f ??= t === 'l' || t === 'r' ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'b' : 't'); t ??= f === 'l' || f === 'r' ? (dx > 0 ? 'l' : 'r') : (dy > 0 ? 't' : 'b');
      const H = d => d === 'l' || d === 'r'; let p, q;
      if (H(f) && H(t) && overY && f !== t) { const y = Math.min(a.h, b.h) === a.h ? a.cy : b.cy; p = side(a, f); q = side(b, t); p[1] = q[1] = y + off; } else if (!H(f) && !H(t) && overX && f !== t) { const x = a.w <= b.w ? a.cx : b.cx; p = side(a, f); q = side(b, t); p[0] = q[0] = x + off * 1.2; } else { p = side(a, f, off); q = side(b, t, off); }
      if (e.o.fo) H(f) ? p[1] += e.o.fo : p[0] += e.o.fo; if (e.o.to2) H(t) ? q[1] += e.o.to2 : q[0] += e.o.to2;
      if (e.o.straight || (p[0] === q[0] || p[1] === q[1]) && f !== t) pts = [p, q];
      else if (H(f) && H(t)) { if (f === t) { const m = (f === 'r' ? Math.max(p[0], q[0]) + 26 : Math.min(p[0], q[0]) - 26) + (e.o.mid ?? 0); pts = [p, [m, p[1]], [m, q[1]], q]; } else { const m = (p[0] + q[0]) / 2 + (e.o.mid ?? 0) + off * .6; pts = [p, [m, p[1]], [m, q[1]], q]; } }
      else if (!H(f) && !H(t)) { if (f === t) { const m = (f === 'b' ? Math.max(p[1], q[1]) + 24 : Math.min(p[1], q[1]) - 24) + (e.o.mid ?? 0); pts = [p, [p[0], m], [q[0], m], q]; } else { const m = (p[1] + q[1]) / 2 + (e.o.mid ?? 0) + off * .6; pts = [p, [p[0], m], [q[0], m], q]; } }
      else pts = H(f) ? [p, [q[0], p[1]], q] : [p, [p[0], q[1]], q];
      for (let k = 1; k < pts.length; k++) for (const n of g.nodes) if (n !== a && n !== b && !(n.o.till && e.s > n.o.till) && !(e.o.till && n.s > e.o.till) && crossBox(pts[k - 1], pts[k], n)) warn(`${name}: the arrow ${e.a} ${e.op} ${e.b} runs through ${n.id}`);
    }
    lines.push({ e, pts });
  }
  const free = bb => { let bad = 0; for (const n of g.nodes) { const x0 = n.cx - n.w / 2 - 2, x1 = n.cx + n.w / 2 + (n.many > 1 ? 10 : 2), y0 = n.cy - n.h / 2 - (n.many > 3 ? 26 : n.many > 1 ? 10 : 2), y1 = n.cy + n.h / 2 + 2; if (bb[0] < x1 && bb[2] > x0 && bb[1] < y1 && bb[3] > y0) bad += 60; } for (const l of labels) if (bb[0] < l[2] + 3 && bb[2] > l[0] - 3 && bb[1] < l[3] + 1 && bb[3] > l[1] - 1) bad += 60; for (const b of boxes) if (b.q.title) { const t = [b.x0 + 10, b.y0 + 5, b.x0 + 16 + textWidth(b.q.title, 13), b.y0 + 22]; if (bb[0] < t[2] && bb[2] > t[0] && bb[1] < t[3] && bb[3] > t[1]) bad += 60; } for (const b of boxes) { if (bb[1] < b.y1 && bb[3] > b.y0 && ((bb[0] < b.x0 && bb[2] > b.x0) || (bb[0] < b.x1 && bb[2] > b.x1))) bad += 9; if (bb[0] < b.x1 && bb[2] > b.x0 && ((bb[1] < b.y0 && bb[3] > b.y0) || (bb[1] < b.y1 && bb[3] > b.y1))) bad += 9; } for (const { pts } of lines) for (let k = 1; k < pts.length; k++) { const [p, q] = [pts[k - 1], pts[k]]; if (Math.max(p[0], q[0]) > bb[0] && Math.min(p[0], q[0]) < bb[2] && Math.max(p[1], q[1]) > bb[1] && Math.min(p[1], q[1]) < bb[3]) bad += 7; } return bad; };
  for (const { e, pts } of lines) {
    const op = e.op, o = { s: Math.max(e.s, g.by[e.a].s ?? 0, g.by[e.b].s ?? 0) || undefined, till: e.o.till, c: e.o.c ?? (/x$/.test(op) || e.o.hot ? 'r' : 'line') }, dash = /^[~.<]*[~.]/.test(op) || op.includes('~') || op.includes('..');
    const er = /^(1|0\.\.1|1\.\.\*|\*|0\.\.\*)--(1|0\.\.1|1\.\.\*|\*|0\.\.\*)$/.exec(op), R = 9; let d = `M${P(...pts[0])}`;
    for (let k = 1; k < pts.length; k++) { const p = pts[k - 1], q = pts[k], r = pts[k + 1]; if (!r) { d += `L${P(...q)}`; break; } const l1 = Math.hypot(q[0] - p[0], q[1] - p[1]), l2 = Math.hypot(r[0] - q[0], r[1] - q[1]), m = Math.min(R, l1 / 2, l2 / 2); if (l1 < .5 || l2 < .5) { d += `L${P(...q)}`; continue; } d += `L${P(q[0] - (q[0] - p[0]) / l1 * m, q[1] - (q[1] - p[1]) / l1 * m)}Q${P(...q)} ${P(q[0] + (r[0] - q[0]) / l2 * m, q[1] + (r[1] - q[1]) / l2 * m)}`; }
    S.line(d, { ...o, dash: er ? 0 : dash });
    const N = pts.length, ge = Math.atan2(pts[N - 1][1] - pts[N - 2][1], pts[N - 1][0] - pts[N - 2][0]), gs = Math.atan2(pts[0][1] - pts[1][1], pts[0][0] - pts[1][0]);
    if (er) { S.head(...pts[0], gs, er[1], o); S.head(...pts[N - 1], ge, er[2], o); }
    else if (op.includes('|>')) S.head(...pts[N - 1], ge, 'tri', o); else if (op[0] === '*') S.head(...pts[0], gs, 'dot', o); else if (op[0] === 'o') S.head(...pts[0], gs, 'dia', o);
    else if (op === '-->' || op === '..>') S.head(...pts[N - 1], ge, 'v', o); else if (/>$/.test(op)) S.head(...pts[N - 1], ge, 'full', o); if (op[0] === '<') S.head(...pts[0], gs, 'full', o);
    if (/x$/.test(op)) { const k = pts.length > 2 ? 2 : 1, m = [(pts[k - 1][0] + pts[k][0]) / 2, (pts[k - 1][1] + pts[k][1]) / 2]; S.line(`M${P(m[0] - 8, m[1] - 8)}l16 16m0 -16l-16 16`, { ...o, w: 4 }); }
    if (e.o.a) { const p = pts[0]; S.text(p[0] - Math.cos(gs) * 22 + Math.abs(Math.sin(gs)) * 11, p[1] - Math.sin(gs) * 24 - Math.abs(Math.cos(gs)) * 6, String(e.o.a), { ...o, c: 'soft', size: 12.5, halo: 1, quiet: 1 }); }
    if (e.o.b) { const p = pts[N - 1]; S.text(p[0] - Math.cos(ge) * 22 + Math.abs(Math.sin(ge)) * 12, p[1] - Math.sin(ge) * 24 - Math.abs(Math.cos(ge)) * 6 + (Math.abs(Math.sin(ge)) > .5 ? 4 : 0), String(e.o.b), { ...o, c: 'soft', size: 12.5, halo: 1, quiet: 1 }); }
    if (e.label) {
      const L = wrapT(e.label), w = Math.max(...L.map(l => textWidth(l, 12.5))), h = L.length * 15.6; let best = null; const isX = /x$/.test(op);
      for (let k = 1; k < N; k++) { const p = pts[k - 1], q = pts[k], hor = Math.abs(p[0] - q[0]) >= Math.abs(p[1] - q[1]), len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        for (const t of [.5, .35, .65, .2, .8]) { const mx = p[0] + (q[0] - p[0]) * t, my = p[1] + (q[1] - p[1]) * t, C = hor ? (p[1] === q[1] ? [[mx, my - 7 - h / 2], [mx, my + 7 + h / 2]] : [[mx, my]]) : [[mx + 7 + w / 2, my], [mx - 7 - w / 2, my], [mx, my]];
          C.forEach(([cx, cy], j) => { const bb = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], sc = free(bb) + (hor && len < w ? 6 : 0) + Math.abs(t - .5) * 5 + j * 1.5 + (len < 22 ? 6 : 0) + (N === 4 && k === 2 && !hor ? -1 : 0) + (isX && Math.abs(t - .5) < .1 ? 0 : 0); if (!best || sc < best.sc) best = { sc, cx, cy, bb }; }); } }
      if (e.o.lx || e.o.ly) { best.cx += e.o.lx ?? 0; best.cy += e.o.ly ?? 0; best.bb = [best.cx - w / 2, best.cy - h / 2, best.cx + w / 2, best.cy + h / 2]; } else if (best.sc >= 50) warn(`${name}: no free place for the words "${e.label}" (move a box, shorten them, or use {lx= ly=})`);
      labels.push(best.bb); S.text(best.cx, best.cy - h / 2 + 11.4, e.label, { ...o, c: o.c === 'line' ? 'soft' : o.c, size: 12.5, halo: 1, quiet: 1 });
    }
  }
  for (const n of g.nodes) { const i = S.out.length; drawNode(S, n); const h = S.out.splice(i).join(''); S.out.push(`<g data-n="${esc(n.id)}">${h}</g>`); }
  // crop to what was drawn
  let X0 = 1e9, Y0 = 1e9, X1 = -1e9, Y1 = -1e9; const ext = (a, b, c, d) => { X0 = Math.min(X0, a); Y0 = Math.min(Y0, b); X1 = Math.max(X1, c); Y1 = Math.max(Y1, d); };
  for (const n of g.nodes) ext(n.cx - n.w / 2, n.cy - n.h / 2 - (n.many > 3 ? 26 : n.many > 1 ? 8 : 0), n.cx + n.w / 2 + (n.many > 1 ? 8 : n.o.x ? 6 : 0), n.cy + n.h / 2); for (const b of boxes) ext(b.x0, b.y0, b.x1, b.y1); for (const { pts } of lines) for (const p of pts) ext(p[0], p[1], p[0], p[1]); for (const l of labels) ext(...l);
  const m = 8, w = X1 - X0 + 2 * m, h = Y1 - Y0 + 2 * m; if (w > 1100) warn(`${name}: ${Math.round(w)} wide; over 1100 the words get too small. Use fewer columns.`);
  const svg = `<svg class="dia" viewBox="${P(X0 - m, Y0 - m, w, h)}" style="--w:${Math.round(w)}" role="img" aria-label="${esc(alt)}" xmlns="http://www.w3.org/2000/svg">${S.out.join('')}</svg>`;
  return { svg, steps: g.steps, w, graph: g };
}

// ---- sequence diagrams ----
export function sequence(code, { name = 'sequence', alt = '' } = {}, warn = console.warn) {
  const S = sheet(name, warn), A = [], by = {}, ev = [];
  const actor = (id, title, kind) => by[id] ?? (A.push(by[id] = { id, title: title ?? id, kind: kind ?? 'app', i: A.length }), by[id]);
  for (const raw of code.split('\n')) {
    const l = raw.trim(); if (!l || l.startsWith('#')) continue; let m;
    if (/^actors?:/.test(l)) { for (const t of l.replace(/^actors?:\s*/, '').split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)) { const [r, q] = quoted(t), [id, k] = r.trim().split(/\s+/); if (k && !KIND[k]) warn(`${name}: no kind called ${k}`); actor(id, q[0], k); } continue; }
    if ((m = /^(\S+)\s+(->>|-->>|->|-->|-x|--x)\s+(\S+?)\s*:\s*(.*)$/.exec(l))) { ev.push({ t: 'msg', a: actor(m[1]), op: m[2], b: actor(m[3]), text: m[4] }); continue; }
    if ((m = /^note\s+(?:over\s+)?([\w.,-]+)\s*:\s*(.*)$/.exec(l))) { ev.push({ t: 'note', who: m[1].split(',').map(x => actor(x.trim())), text: m[2] }); continue; }
    if ((m = /^(alt|loop|opt|par|critical)\s*(.*)$/.exec(l))) { ev.push({ t: 'open', k: m[1], text: m[2] }); continue; }
    if ((m = /^(else|and)\s*(.*)$/.exec(l))) { ev.push({ t: 'else', text: m[2] }); continue; }
    if (l === 'end') { ev.push({ t: 'close' }); continue; }
    if ((m = /^(gap|\.\.\.)\s*(.*)$/.exec(l))) { ev.push({ t: 'gap', text: m[2] }); continue; }
    if ((m = /^(busy|free)\s+(\S+)$/.exec(l))) { ev.push({ t: m[1], a: actor(m[2]) }); continue; }
    warn(`${name}: cannot read the line: ${l}`);
  }
  const size = 12.8, W = A.map(a => Math.max(92, Math.max(...wrapT(a.title).map(t => textWidth(t, 14))) + (KIND[a.kind][1] ? 50 : 28))), gap = A.map((a, i) => i ? W[i - 1] / 2 + W[i] / 2 + 22 : W[0] / 2 + 6);
  const spread = (i, j, need) => { let have = 0; for (let k = i + 1; k <= j; k++) have += gap[k]; if (need > have) for (let k = i + 1; k <= j; k++) gap[k] += (need - have) / (j - i); };
  for (const e of ev) if (e.t === 'msg') { const w = Math.max(...wrapT(e.text).map(t => textWidth(t, size))); if (e.a !== e.b) spread(Math.min(e.a.i, e.b.i), Math.max(e.a.i, e.b.i), w + 30); else if (A[e.a.i + 1]) spread(e.a.i, e.a.i + 1, w + 46); }
  let x = 0; A.forEach((a, i) => { x += gap[i]; a.x = x; }); let width = x + W[A.length - 1] / 2 + 6;
  for (const e of ev) { if (e.t === 'msg' && e.a === e.b) width = Math.max(width, e.a.x + 46 + Math.max(...wrapT(e.text).map(t => textWidth(t, size)))); if (e.t === 'note') { const w = Math.max(...wrapT(e.text).map(t => textWidth(t, size))) + 22, l = Math.min(...e.who.map(a => a.x)), r = Math.max(...e.who.map(a => a.x)); e.w = Math.max(w, r - l + 60); e.cx = Math.max((l + r) / 2, e.w / 2 + 4); width = Math.max(width, e.cx + e.w / 2 + 4); } }
  const top = Math.max(...A.map(a => wrapT(a.title).length)) * 17 + 28; let y = top + 22, n = 0; const open = [], frames = [], bars = [], busy = {}; const late = [];
  for (const e of ev) {
    if (e.t === 'msg') { n++; const L = wrapT(e.text), h = L.length * 16; e.s = n;
      if (e.a === e.b) { late.push([e, y]); y += Math.max(30, h + 12) + 8; } else { y += h - 4; late.push([e, y]); y += 24; } }
    else if (e.t === 'note') { const h = wrapT(e.text).length * 16 + 12; late.push([e, y - 10]); e.h = h; e.s = n; y += h + 6; }
    else if (e.t === 'open') { open.push({ ...e, y0: y - 12, cuts: [], d: open.length, lo: 1e9, hi: -1e9, s: n + 1 }); y += 22; }
    else if (e.t === 'else') { const f = open.at(-1); if (f) { f.cuts.push([y - 8, e.text]); y += 22; } }
    else if (e.t === 'close') { const f = open.pop(); if (!f) { warn(`${name}: "end" without a beginning`); continue; } f.y1 = y - 8; frames.push(f); y += 14; }
    else if (e.t === 'gap') { late.push([e, y]); e.s = n; y += 30; }
    else if (e.t === 'busy') busy[e.a.id] = y - 24; else if (e.t === 'free') { bars.push([e.a, busy[e.a.id] ?? y, y - 20]); delete busy[e.a.id]; }
    const xs = e.t === 'msg' ? [e.a.x, e.b.x, e.a === e.b ? e.a.x + 50 : e.a.x] : e.t === 'note' ? [e.cx - e.w / 2 + 20, e.cx + e.w / 2 - 20] : []; for (const f of open) for (const v of xs) { f.lo = Math.min(f.lo, v); f.hi = Math.max(f.hi, v); }
  }
  if (open.length) warn(`${name}: a frame is not closed with "end"`); for (const id in busy) bars.push([by[id], busy[id], y - 16]);
  for (const a of A) S.line(`M${P(a.x, top)}V${n1(y)}`, { c: 'edge', dash: 1 });
  for (const f of frames.sort((a, b) => a.d - b.d)) { const l = Math.max(2, f.lo - 34 + f.d * 7), r = Math.min(width - 2, f.hi + 34 - f.d * 7), rr = Math.max(r, l + textWidth(f.k + '  ' + f.text, 12) + 40); width = Math.max(width, rr + 2); S.rect(l, f.y0, rr - l, f.y1 - f.y0, { c: 'v', f: 'vz', r: 6 }); const kw = textWidth(f.k, 12) + 16; S.line(`M${P(l, f.y0 + 20)}H${n1(l + kw)}l7 -8V${n1(f.y0)}H${n1(l)}Z`, { c: 'v', f: 'vb' }); S.text(l + 8, f.y0 + 14, f.k, { size: 12, anchor: 'start', b: 1, quiet: 1 }); if (f.text) S.text(l + kw + 14, f.y0 + 14, f.text, { size: 12, anchor: 'start', c: 'v', quiet: 1, halo: 1 }); for (const [cy, t] of f.cuts) { S.line(`M${P(l, cy)}H${n1(rr)}`, { c: 'v', dash: 1 }); S.text(l + 10, cy + 15, t || 'else', { size: 12, anchor: 'start', c: 'v', quiet: 1, halo: 1 }); } }
  for (const [a, y0, y1] of bars) S.rect(a.x - 5, y0, 10, y1 - y0, { c: KIND[a.kind][0] === 'x' ? 'edge' : KIND[a.kind][0], f: KIND[a.kind][0] === 'x' ? 'bg' : KIND[a.kind][0] + 'b', r: 3 });
  for (const [e, yy] of late) {
    const o = { s: e.s || undefined };
    if (e.t === 'gap') { S.text(width / 2, yy + 6, e.text || 'time passes', { ...o, size: 12.5, c: 'soft', hand: 1, halo: 1 }); continue; }
    if (e.t === 'note') { S.rect(e.cx - e.w / 2, yy, e.w, e.h, { ...o, c: 'y', f: 'yb', r: 4 }); S.text(e.cx, yy + 17, e.text, { ...o, size, quiet: 1 }); continue; }
    const bad = /x$/.test(e.op), dash = e.op.startsWith('--'), c = bad ? 'r' : 'line';
    if (e.a === e.b) { S.line(`M${P(e.a.x + 5, yy)}h26q6 0 6 6v8q0 6 -6 6h-26`, { ...o, c }); S.head(e.a.x + 6, yy + 20, Math.PI, 'full', { ...o, c }); S.text(e.a.x + 44, yy + 8, e.text, { ...o, size, anchor: 'start', halo: 1 }); continue; }
    const d = Math.sign(e.b.x - e.a.x), x0 = e.a.x + d * 6, x1 = bad ? (e.a.x + e.b.x) / 2 + d * 10 : e.b.x - d * 6; S.line(`M${P(x0, yy)}H${n1(x1)}`, { ...o, c, dash }); if (bad) S.line(`M${P(x1 - 7, yy - 7)}l14 14m0 -14l-14 14`, { ...o, c: 'r', w: 3.6 }); else S.head(x1, yy, d > 0 ? 0 : Math.PI, /->>$/.test(e.op) ? 'v' : 'full', { ...o, c });
    const L = wrapT(e.text); S.text((e.a.x + e.b.x) / 2, yy - 7 - (L.length - 1) * 16, e.text, { ...o, size, c: bad ? 'r' : undefined, halo: 1 });
  }
  A.forEach((a, i) => { const n = { id: a.id, kind: a.kind, title: a.title, sub: '', o: {}, many: 1 }; measure(n); n.w = W[i]; n.h = top - 8; n.cx = a.x; n.cy = n.h / 2 + 4; drawNode(S, n); });
  if (width > 1100) warn(`${name}: ${Math.round(width)} wide; use fewer actors or shorter words`); S.fits(width, y + 6);
  return { svg: S.svg(width, y + 6, alt), steps: [], count: n, w: width };
}

// ---- the smaller kinds ----
const HUES = ['b', 'y', 'g', 'o', 'v', 'm', 'r'];
export function timeline(code, { name = 'time', alt = '', unit = '', max, from = 0, w: ww = 720 } = {}, warn = console.warn) {
  const S = sheet(name, warn), rows = [], marks = []; let m;
  for (const raw of code.split('\n')) { const l = raw.trim(); if (!l || l.startsWith('#')) continue; const [r, q] = quoted(l);
    if (/^at\b/.test(r)) { const [, v, c] = r.trim().split(/\s+/); marks.push([+v, q[0], c]); continue; }
    if ((m = /^\s*(-?[\d.]+)\s*\.\.\s*(-?[\d.]+)\s*(\w*)/.exec(r))) { const row = q.length > 1 || !rows.length ? (rows.push({ t: q[0], bars: [] }), rows.at(-1)) : rows.at(-1); row.bars.push([+m[1], +m[2], q.length > 1 ? q[1] : q[0] ?? '', m[3]]); continue; }
    if (q.length && !r.trim()) { rows.push({ t: q[0], bars: [] }); continue; }
    warn(`${name}: cannot read the line: ${l}`); }
  const lw = Math.max(20, ...rows.map(r => Math.max(...wrapT(r.t).map(t => textWidth(t, 13.5))))) + 16, w = +ww, hi = +(max ?? Math.max(...rows.flatMap(r => r.bars.map(b => b[1])), ...marks.map(k => k[0]))), lo = +from, X = v => lw + (v - lo) / (hi - lo) * (w - lw - 14), rh = 34, top = marks.length ? 26 : 8; let y = top;
  const step = (() => { const r = (hi - lo) / 6, p = 10 ** Math.floor(Math.log10(r)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= r); })(), H = top + rows.length * rh;
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) { S.line(`M${P(X(v), top)}V${n1(H + 4)}`, { c: 'grid' }); S.text(X(v), H + 19, `${+v.toFixed(3)}${v + step > hi + 1e-9 && unit ? ' ' + unit : ''}`, { size: 12, c: 'soft', quiet: 1, anchor: v + step > hi + 1e-9 ? 'end' : 'middle' }); }
  rows.forEach((r, i) => { S.text(lw - 12, y + 22, r.t, { size: 13.5, anchor: 'end' }); for (const [a, b, t, c] of r.bars) { const h = c || HUES[i % HUES.length], bw = Math.max(3, X(b) - X(a)); S.rect(X(a), y + 6, bw, rh - 12, { c: h, f: h + 'b', r: 5 }); if (t) { const tw = textWidth(t, 12.5); if (tw < bw - 6) S.text(X(a) + bw / 2, y + 21.5, t, { size: 12.5 }); else if (X(b) + 6 + tw < w) S.text(X(b) + 6, y + 21.5, t, { size: 12.5, anchor: 'start', c: 'soft', halo: 1 }); else S.text(X(a) - 6, y + 21.5, t, { size: 12.5, anchor: 'end', c: 'soft', halo: 1 }); } } y += rh; });
  for (const [v, t, c] of marks) { S.line(`M${P(X(v), 20)}V${n1(H + 4)}`, { c: c || 'r', w: 2 }); const tw = textWidth(t ?? '', 12.5), a = X(v) + tw / 2 > w - 4 ? 'end' : X(v) - tw / 2 < 4 ? 'start' : 'middle'; S.text(X(v), 14, t ?? '', { size: 12.5, c: c || 'r', anchor: a }); }
  S.fits(w, H + 26); return { svg: S.svg(w, H + 26, alt), steps: [], w };
}
export function chart(code, { name = 'chart', alt = '', x: xt = '', y: yt = '', ylog, xlog, min = 0, max, xmin, xmax, h: hh = 300, w: ww = 640 } = {}, warn = console.warn) {
  const S = sheet(name, warn), ser = [], marks = [], cats = [];
  for (const raw of code.split('\n')) { const l = raw.trim(); if (!l || l.startsWith('#')) continue; const [r, q] = quoted(l), p = r.trim().split(/\s+/); let m;
    if (p[0] === 'at') { if (!/^[xy]$/.test(p[1])) p.splice(1, 0, 'x'); marks.push([p[1], +p[2], q[0], p[3]]); continue; }
    if (p[0] === 'bar') { cats.push([q[0], +p[1], p[2], q[1]]); continue; }
    if ((m = /^fn\s*(\w?)\s*(-?[\d.]+)\.\.(-?[\d.]+)\s*:\s*(.+)$/.exec(r.replace(/\s+/g, ' ').trim()))) { if (/\^/.test(m[4])) warn(`${name}: use ** for a power, not ^`); const f = new Function('x', `const {exp,log,log2,log10,pow,min,max,sqrt}=Math;return ${m[4]}`), a = +m[2], b = +m[3], pts = []; for (let i = 0; i <= 120; i++) { const v = xlog ? a * (b / a) ** (i / 120) : a + (b - a) * i / 120; pts.push([v, f(v)]); } ser.push({ t: q[0], c: m[1], pts, fn: 1 }); continue; }
    if ((m = /^line\s*(\w?)\s*:?\s*(.+)$/.exec(r.trim()))) { ser.push({ t: q[0], c: m[1], pts: m[2].replace(/^:/, '').trim().split(/\s+/).map(t => t.split(',').map(Number)) }); continue; }
    warn(`${name}: cannot read the line: ${l}`); }
  const w = +ww, h = +hh;
  if (cats.length) { const lw = Math.max(...cats.map(c => textWidth(c[0], 13.5))) + 14, top = Math.max(...cats.map(c => c[1])), rh = 32, vw = Math.max(...cats.map(c => textWidth(c[3] ?? String(c[1]), 13))) + 12, L = v => ylog ? Math.log10(v / +(min || 1)) / Math.log10(top / +(min || 1)) : v / top; cats.forEach(([t, v, c, s], i) => { const y = 6 + i * rh, k = c || 'b'; S.text(lw - 10, y + 20, t, { size: 13.5, anchor: 'end' }); const bw = Math.max(2, L(v) * (w - lw - vw)); S.rect(lw, y + 5, bw, rh - 12, { c: k, f: k + 'b', r: 4 }); S.text(lw + bw + 7, y + 20, s ?? String(v), { size: 13, anchor: 'start', b: 1 }); }); const H = cats.length * rh + 12 + (xt ? 18 : 0); if (xt) S.text(lw, H - 6, xt, { size: 12.5, c: 'soft', anchor: 'start' }); S.fits(w, H); return { svg: S.svg(w, H, alt), steps: [], w }; }
  const all = ser.flatMap(s => s.pts), x0 = +(xmin ?? Math.min(...all.map(p => p[0]))), x1 = +(xmax ?? Math.max(...all.map(p => p[0]))), y0 = ylog ? +(min || Math.min(...all.map(p => p[1]))) : +min, y1 = +(max ?? Math.max(...all.map(p => p[1]).filter(Number.isFinite)) * 1.08), l = 58, r = 14, t = 26, b = 44;
  const X = v => l + (xlog ? Math.log(v / x0) / Math.log(x1 / x0) : (v - x0) / (x1 - x0)) * (w - l - r), Y = v => h - b - (ylog ? Math.log(v / y0) / Math.log(y1 / y0) : (v - y0) / (y1 - y0)) * (h - b - t), fmt = v => Math.abs(v) >= 1e6 ? +(v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1e4 ? +(v / 1e3).toFixed(1) + 'k' : String(+v.toPrecision(4));
  const ticks = (a, z, lg, n) => { if (lg) { const o = []; for (let p = Math.ceil(Math.log10(a) - 1e-9); p <= Math.log10(z) + 1e-9; p++) o.push(10 ** p); return o; } const q = (z - a) / n, p = 10 ** Math.floor(Math.log10(q)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= q), o = []; for (let v = Math.ceil(a / s) * s; v <= z + 1e-9; v += s) o.push(v); return o; };
  for (const v of ticks(y0, y1, ylog, 5)) { S.line(`M${P(l, Y(v))}H${w - r}`, { c: 'grid' }); S.text(l - 8, Y(v) + 4, fmt(v), { size: 12, c: 'soft', anchor: 'end' }); } for (const v of ticks(x0, x1, xlog, 7)) S.text(X(v), h - b + 18, fmt(v), { size: 12, c: 'soft', quiet: 1 });
  S.line(`M${P(l, t)}V${h - b}H${w - r}`, { c: 'edge' }); S.text(l, 14, yt, { size: 12.5, c: 'soft', anchor: 'start' }); S.text(w - r, h - 8, xt, { size: 12.5, c: 'soft', anchor: 'end' });
  for (const [k, v, m, c] of marks) { const q = c || 'r'; if (k === 'x') { S.line(`M${P(X(v), t)}V${h - b}`, { c: q, dash: 1 }); const tw = textWidth(m ?? '', 12.5); S.text(X(v) + (X(v) + tw + 8 > w ? -6 : 6), t + 12, m ?? '', { size: 12.5, c: q, anchor: X(v) + tw + 8 > w ? 'end' : 'start', halo: 1 }); } else { S.line(`M${P(l, Y(v))}H${w - r}`, { c: q, dash: 1 }); S.text(l + 8, Y(v) - 6, m ?? '', { size: 12.5, c: q, anchor: 'start', halo: 1 }); } }
  const id = 'c' + [...code].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36); S.out.unshift(`<clipPath id="${id}"><rect x="${l}" y="${t - 2}" width="${w - l - r}" height="${h - b - t + 4}"/></clipPath>`); const ends = [];
  ser.forEach((s, i) => { const c = s.c || HUES[i % HUES.length]; S.put(`<g clip-path="url(#${id})"><path class="ln nof s-${c}" stroke-width="3" d="M${s.pts.filter(p => Number.isFinite(p[1])).map(p => P(X(p[0]), Math.max(-999, Math.min(1999, Y(p[1]))))).join('L')}"/></g>`); if (!s.fn) s.pts.forEach(p => S.circle(X(p[0]), Y(p[1]), 3.6, { c, f: c })); if (ser.length > 1 || s.t) ends.push([s.t ?? '', c]); });
  if (ends.length) { let lx = w - r; for (const [m, c] of ends.reverse()) { const tw = textWidth(m, 13); S.text(lx, 14, m, { size: 13, c, anchor: 'end', b: 1 }); S.line(`M${P(lx - tw - 20, 10)}h13`, { c, w: 3 }); lx -= tw + 36; } }
  S.fits(w, h); return { svg: S.svg(w, h, alt), steps: [], w };
}
export function ring(code, { name = 'ring', alt = '' } = {}, warn = console.warn) { // node "A" 40 g   key "k1" 100   arc 40 120 g "owns"
  const S = sheet(name, warn), w = 460, h = 340, cx = w / 2, cy = h / 2, R = 112, p = (d, r = R) => [cx + Math.sin(d * Math.PI / 180) * r, cy - Math.cos(d * Math.PI / 180) * r]; S.circle(cx, cy, R, { c: 'edge', f: 'none' });
  for (const raw of code.split('\n')) { const l = raw.trim(); if (!l || l.startsWith('#')) continue; const [r, q] = quoted(l), a = r.trim().split(/\s+/);
    if (a[0] === 'arc') { const d0 = +a[1], d1 = +a[2]; S.line(`M${P(...p(d0))}A${R} ${R} 0 ${(d1 - d0 + 360) % 360 > 180 ? 1 : 0} 1 ${P(...p(d1))}`, { c: a[3] ?? 'g', w: 9 }); if (q[0]) S.text(...p((d0 + ((d1 - d0 + 360) % 360) / 2), R - 40), q[0], { size: 12.5, c: a[3] ?? 'g' }); }
    else if (a[0] === 'node') { const [x, y] = p(+a[1]); S.circle(x, y, 15, { c: a[2] ?? 'g', f: (a[2] ?? 'g') + 'b' }); S.text(x, y + 4.5, q[0], { size: 13, b: 1, quiet: 1 }); if (q[1]) { const [X, Y] = p(+a[1], R + 26), s = Math.sin(+a[1] * Math.PI / 180); S.text(X, Y + 4, q[1], { size: 12.5, c: 'soft', anchor: s > .3 ? 'start' : s < -.3 ? 'end' : 'middle' }); } }
    else if (a[0] === 'key') { const [x, y] = p(+a[1]); S.circle(x, y, 5, { c: a[2] ?? 'y', f: a[2] ?? 'y' }); const [X, Y] = p(+a[1], R + 16), s = Math.sin(+a[1] * Math.PI / 180); S.text(X, Y + 4, q[0], { size: 12.5, anchor: s > .3 ? 'start' : s < -.3 ? 'end' : 'middle' }); }
    else warn(`${name}: cannot read the line: ${l}`); }
  S.fits(w, h); return { svg: S.svg(w, h, alt), steps: [], w };
}
export function tree(code, { name = 'tree', alt = '', cells: asCells } = {}, warn = console.warn) { // indentation is the tree; "a | b | c" gives a node with cells; a last word in {} is the colour
  const S = sheet(name, warn), root = { k: [], d: -1 }, st = [root];
  for (const raw of code.split('\n')) { if (!raw.trim() || raw.trim().startsWith('#')) continue; const d = raw.search(/\S/) / 2, [l, o] = optsOf(raw), [t, note] = l.trim().split(/\s+:\s+/), n = { t, note, o, k: [], d }; while (st.at(-1).d >= d) st.pop(); st.at(-1).k.push(n); st.push(n); }
  const all = [], cellW = t => Math.max(34, textWidth(t, 13.5) + 16); let maxd = 0;
  const size = n => { n.cs = n.t.split('|').map(x => x.trim()); n.w = n.cs.length > 1 ? n.cs.reduce((a, c) => a + cellW(c), 0) : Math.max(...wrapT(n.t).map(l => textWidth(l, 14))) + 24; n.lh = n.cs.length > 1 ? 1 : wrapT(n.t).length; n.nw = n.note ? textWidth(n.note, 12) : 0; n.k.forEach(size); const kw = n.k.reduce((a, k) => a + k.tw, 0) + Math.max(0, n.k.length - 1) * 16; n.tw = Math.max(n.w, n.nw, kw); n.kw = kw; maxd = Math.max(maxd, n.d); };
  const lay = (n, x) => { n.x = x + n.tw / 2; let c = x + (n.tw - n.kw) / 2; for (const k of n.k) { lay(k, c); c += k.tw + 16; } if (n.k.length) n.x = (n.k[0].x + n.k.at(-1).x) / 2; all.push(n); }; let x = 6; for (const r of root.k) { size(r); lay(r, x); x += r.tw + 24; }
  const lh = Math.max(...all.map(n => n.lh)), rh = 62 + (lh - 1) * 17 + (all.some(n => n.note) ? 14 : 0), Y = n => 6 + n.d * rh, H = n => 30 + (n.lh - 1) * 17;
  for (const n of all) for (const k of n.k) S.line(`M${P(n.x, Y(n) + H(n))}C${P(n.x, Y(n) + H(n) + 16, k.x, Y(k) - 16, k.x, Y(k))}`, { c: k.o.hot ? 'y' : 'line', w: k.o.hot ? 3.4 : 0 });
  for (const n of all) { const c = n.o.c ?? (n.o.hot ? 'y' : Object.keys(n.o).find(k => /^[ybgovrmnk]$/.test(k)) ?? 'edge'), f = c === 'edge' ? 'card' : c + 'b'; if (n.cs.length > 1) { let cx = n.x - n.w / 2; for (const t of n.cs) { const cw = cellW(t); S.rect(cx, Y(n), cw, 30, { c, f, r: 3 }); S.text(cx + cw / 2, Y(n) + 20, t, { size: 13.5, mono: 0, quiet: 1 }); cx += cw; } } else { S.rect(n.x - n.w / 2, Y(n), n.w, H(n), { c, f, r: 7 }); S.text(n.x, Y(n) + 20, n.t, { size: 14, quiet: 1 }); } if (n.note) S.text(n.x, Y(n) + H(n) + 14, n.note, { size: 12, c: 'soft', halo: 1 }); }
  const w = x - 18, h = 6 + maxd * rh + 30 + (lh - 1) * 17 + (all.some(n => n.note && n.d === maxd) ? 20 : 6); if (w > 1100) warn(`${name}: ${Math.round(w)} wide`); S.fits(w, h); return { svg: S.svg(w, h, alt), steps: [], w };
}
export function cells(code, { name = 'cells', alt = '', cw } = {}, warn = console.warn) { // label | a | b {y} | c {r} | _ (empty)      a line "> text" is a note
  const S = sheet(name, warn), R = code.split('\n').filter(l => l.trim() && !l.trim().startsWith('#')).map(l => l.trim().startsWith('>') ? { note: l.trim().slice(1).trim() } : { c: l.split('|').map(x => { const [t, o] = optsOf(x); return [t.trim(), Object.keys(o)[0], o]; }) });
  const lw = Math.max(0, ...R.filter(r => r.c).map(r => textWidth(r.c[0][0], 13.5))), l0 = lw ? lw + 14 : 4, W = cw ? +cw : 0; let y = 6, w = 0;
  const widths = r => r.c.slice(1).map(([t, , o]) => (o.w ? +o.w : 1) * (W || Math.max(38, ...R.filter(q => q.c && q.c.length === r.c.length).flatMap(q => q.c.slice(1).map(c => textWidth(c[0], 13, 'mono') / (c[2].w ? +c[2].w : 1) + 16)))));
  for (const r of R) { if (r.note !== undefined) { S.text(l0, y + 12, r.note, { size: 12.5, c: 'soft', anchor: 'start' }); w = Math.max(w, l0 + textWidth(r.note, 12.5) + 6); y += 22; continue; } if (lw) S.text(lw + 4, y + 21, r.c[0][0], { size: 13.5, anchor: 'end' }); let x = l0; const ws = widths(r); r.c.slice(1).forEach(([t, c], i) => { const h = /^[ybgovrmnk]$/.test(c ?? '') ? c : 'edge'; if (t === '_') S.rect(x, y, ws[i], 32, { c: 'edge', f: 'none', dash: 1, r: 3 }); else if (t === '...') S.text(x + ws[i] / 2, y + 19, '...', { size: 15, c: 'soft' }); else { S.rect(x, y, ws[i], 32, { c: h, f: h === 'edge' ? 'card' : h + 'b', r: 3 }); if (textWidth(t, 13, 'mono') > ws[i] - 4) warn(`${name}: "${t}" is too wide for its cell`); S.text(x + ws[i] / 2, y + 20.5, t, { size: 13, mono: 1, quiet: 1 }); } x += ws[i]; }); w = Math.max(w, x + 4); y += 40; }
  if (w > 1100) warn(`${name}: ${Math.round(w)} wide`); S.fits(w, y); return { svg: S.svg(w, y, alt), steps: [], w };
}
export function layers(code, { name = 'layers', alt = '', shape, w: ww = 560 } = {}, warn = console.warn) { // "Title" "what it does" y       shape=pyramid narrows to the top
  const S = sheet(name, warn), R = code.split('\n').filter(l => l.trim()).map(l => { const [r, q] = quoted(l); return { q, c: r.trim() || null }; }), w = +ww, rh = 50, n = R.length, H = n * (rh + 6) + 6;
  R.forEach((r, i) => { const c = r.c ?? HUES[i % HUES.length], y = 6 + i * (rh + 6), top = shape === 'pyramid' ? (w - 12) * (.34 + .66 * i / n) : w - 12, bot = shape === 'pyramid' ? (w - 12) * (.34 + .66 * (i + 1) / n) - 8 : w - 12; if (shape === 'pyramid') S.line(`M${P(w / 2 - top / 2, y)}H${n1(w / 2 + top / 2)}L${P(w / 2 + bot / 2, y + rh)}H${n1(w / 2 - bot / 2)}Z`, { c, f: c + 'b' }); else S.rect(6, y, w - 12, rh, { c, f: c + 'b' }); S.text(w / 2, y + (r.q[1] ? 21 : 30), r.q[0], { size: 14.5, b: 1 }); if (r.q[1]) { if (textWidth(r.q[1], 12.5) > top - 16) warn(`${name}: "${r.q[1]}" is too wide for its layer`); S.text(w / 2, y + 39, r.q[1], { size: 12.5, c: 'soft' }); } });
  S.fits(w, H); return { svg: S.svg(w, H, alt), steps: [], w };
}
export function quad(code, { name = 'quad', alt = '', x: xt = '', y: yt = '' } = {}, warn = console.warn) { // "name" 0.2 0.8 g      axis words as "few|many"
  const S = sheet(name, warn), w = 560, h = 380, l = 34, b = 34, [xa, xb] = xt.split('|'), [ya, yb] = yt.split('|'), X = v => l + 14 + v * (w - l - 34), Y = v => h - b - 12 - v * (h - b - 34); S.rect(l, 10, w - l - 10, h - b - 10, { c: 'edge', f: 'zone', r: 10 }); S.line(`M${P((l + w - 10) / 2, 10)}V${h - b}M${P(l, (h - b + 10) / 2)}H${w - 10}`, { c: 'grid' });
  S.text(l, h - 10, xa ?? '', { size: 13, c: 'soft', anchor: 'start' }); S.text(w - 10, h - 10, xb ?? '', { size: 13, c: 'soft', anchor: 'end' }); const v = (y, t, a) => S.put(`<text class="sa t-soft" font-size="13" text-anchor="${a}" transform="translate(20 ${y}) rotate(-90)">${esc(t ?? '')}</text>`); v(h - b, ya, 'start'); v(10, yb, 'end');
  for (const raw of code.split('\n')) { const s = raw.trim(); if (!s || s.startsWith('#')) continue; const [r, q] = quoted(s), [a, c, k, p] = r.trim().split(/\s+/), x = X(+a), y = Y(+c), tw = textWidth(q[0], 13.5); S.circle(x, y, 7, { c: k ?? 'b', f: k ?? 'b' }); const right = p ? p !== 'l' : x + 14 + tw < w - 14; S.text(x + (right ? 13 : -13), y + 4.5, q[0], { size: 13.5, anchor: right ? 'start' : 'end', halo: 1 }); }
  S.fits(w, h); return { svg: S.svg(w, h, alt), steps: [], w };
}
export const DIAGRAMS = { arch: graph, flow: graph, state: graph, class: graph, er: graph, usecase: graph, seq: sequence, time: timeline, chart, ring, tree, cells, layers, quad };
