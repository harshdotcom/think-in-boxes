// Turns a lesson file (Markdown plus a few ::: blocks) into HTML.
import { createHash } from 'node:crypto';
import { marked } from './vendor/marked.esm.js';
import { highlight } from './highlight.mjs';
import { DIAGRAMS, esc } from './draw.mjs';
import { scene, CAST, whoHue } from './cast.mjs';
export { esc };
export const plainText = s => String(s).replace(/<[^>]+>|[`*]/g, '');
export const slug = s => s.toLowerCase().replace(/<[^>]+>|&\w+;/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
const MODES = { py: ['run', 'plain'], java: ['run', 'plain'], go: ['run', 'plain'], sql: ['run', 'plain'], sh: ['plain'] };
export function parseFence(info) {
  const [lang = '', ...rest] = info.trim().match(/\S+="[^"]*"|\S+/g) ?? [], o = { lang: lang === 'python' ? 'py' : lang };
  for (const r of rest) { const m = /^(\w+)="?([^"]*)"?$/.exec(r); if (m) o[m[1]] = m[2]; else o[r] = true; }
  if (MODES[o.lang]) o.mode = MODES[o.lang].find(m => o[m]) ?? (o.error ? 'error' : null);
  return o;
}
export const exampleKey = (code, o) => createHash('sha256').update(JSON.stringify([o.lang, code, o.mode, o.error ?? '', o.args ?? '', o.stdin ?? '', o.env ?? '', o.before ?? '', o.sessions ?? '', o.extra ?? {}])).digest('hex').slice(0, 16);
// Split a file into prose, fences and ::: blocks.
export function split(src) {
  const out = [], L = src.split('\n'); let buf = [];
  const flush = () => { if (buf.join('').trim()) out.push({ kind: 'md', text: buf.join('\n') }); buf = []; };
  for (let i = 0; i < L.length; i++) {
    const f = /^```(.*)$/.exec(L[i]);
    if (f) { flush(); const code = []; while (++i < L.length && !/^```\s*$/.test(L[i])) code.push(L[i]); out.push({ kind: 'code', info: parseFence(f[1]), code: code.join('\n') }); continue; }
    const c = /^::: (\w+)\s*(.*)$/.exec(L[i]);
    if (c) { flush(); const body = []; let depth = 1, fence = false;
      while (++i < L.length) { if (/^```/.test(L[i])) fence = !fence; if (!fence && /^::: \w/.test(L[i])) depth++; if (!fence && /^:::\s*$/.test(L[i]) && --depth === 0) break; body.push(L[i]); }
      if (depth) throw new Error(`unclosed ::: ${c[1]} ${c[2]}`);
      out.push({ kind: 'block', type: c[1], title: c[2], body: body.join('\n') }); continue; }
    buf.push(L[i]);
  }
  flush(); return out;
}
const halves = body => { const L = body.split('\n'); let fence = false, depth = 0;
  for (let i = 0; i < L.length; i++) { if (/^```/.test(L[i])) fence = !fence; if (!fence && /^::: \w/.test(L[i])) depth++; if (!fence && /^:::\s*$/.test(L[i])) depth--; if (!fence && !depth && L[i] === '---') return [L.slice(0, i).join('\n'), L.slice(i + 1).join('\n')]; }
  return [body, '']; };
// with=shop.py gives an earlier block (file=shop.py) to this one as a file. after=shop runs an earlier block (as=shop or file=) silently first, as in a notebook.
export function link(s, files) {
  const get = f => { if (files[f] === undefined) throw new Error(`no earlier block is called ${f}`); return files[f]; };
  if (s.info.with) s.info.extra = Object.fromEntries(s.info.with.split(',').map(f => [f, get(f).code]));
  if (s.info.after) s.info.before = s.info.after.split(',').map(f => { const x = get(f); return (x.before ? x.before + '\n\n' : '') + x.code; }).join('\n\n');
  for (const n of [s.info.file, s.info.as]) if (n) files[n] = { code: s.code, before: s.info.before };
}
export function allCode(src) { const r = [], files = {}; const walk = t => { for (const s of split(t)) { if (s.kind === 'code') { link(s, files); r.push(s); } if (s.kind === 'block') for (const h of halves(s.body)) walk(h); } }; walk(src); return r; }

export function renderer({ id, results, warn, sims = {}, faces = new Set() }) {
  const quizzes = [], toc = [], problems = [], figures = [], files = {}; let why = '', n = 0, k = 0, usedFiles = new Set(); const kinds = {};
  const fixLinks = h => h.replace(/href="@([\w-]+)(#[\w-]+)?"/g, (m, a, b) => `href="${a}.html${b ?? ''}"`).replace(/<a href="mailto:[^"]*">([^<]*)<\/a>/g, '$1').replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" rel="noopener"');
  const inline = s => fixLinks(marked.parseInline(s));
  const md = s => fixLinks(marked.parse(s.replace(/^## (.+)$/gm, (m, t) => { const p = t.split(' | ').map(x => x.trim()), a0 = slug(p[1] ?? p[0]) || slug(p[0]); toc.push({ a: toc.some(x => x.a === a0) ? a0 + '-2' : a0, t: inline(p[0]), key: p[1] ? inline(p[1]) : '', say: p[2] ? inline(p[2]) : '' }); return `## ${p[0]}`; })))
    .replace(/<h2>(.*?)<\/h2>/g, (m, t) => `<h2 id="${toc[k++].a}">${t}</h2>`).replace(/<h3>(.*?)<\/h3>/g, (m, t) => `<h3 id="${slug(t)}">${t}</h3>`)
    .replace(/<th[^>]*><\/th>/g, '<td></td>').replace(/<table>/g, '<div class="scroll" tabindex="0"><table>').replace(/<\/table>/g, '</table></div>');
  const av = (who, mood = 'calm', look = 'r') => { faces.add(`${who}-${mood}-${look}`); return `<svg class="av" viewBox="0 0 88 88" aria-hidden="true"><use href="#pt-${who}-${mood}-${look}"/></svg>`; };
  const result = (code, o) => { if (!o.mode || o.mode === 'plain') { if (MODES[o.lang] && !o.mode) problems.push(`${id}: a ${o.lang} block needs run, plain or error=: ${code.split('\n')[0]}`); return null; } const r = results[exampleKey(code, o)]; if (!r) { problems.push(`${id}: not run yet: ${code.split('\n').slice(0, 2).join(' / ')}`); return null; } return r; };
  const figure = (s, { hook } = {}) => {
    const o = s.info, kind = o.lang, name = `${id} ${kind} ${++n}`; kinds[kind] = (kinds[kind] ?? 0) + 1; if (!o.alt) warn(`${name}: has no alt text`);
    const cap = o.cap ? `<figcaption>${inline(o.cap)}</figcaption>` : '';
    if (kind === 'scene') { const svg = scene(s.code, { w: +(o.w ?? 480), h: +(o.h ?? 270), name, alt: o.alt ?? '' }, warn); figures.push(1); return hook ? svg : `<figure class="fig sc">${svg}${cap}</figure>`; }
    if (kind === 'strip') { const P = s.code.split(/^---$/m).map(x => x.trim()).filter(Boolean), svgs = P.map((c, i) => { const m = /^cap: (.*)\n/.exec(c + '\n'); const body = m ? c.slice(m[0].length) : c; return `<li>${scene(body, { w: +(o.w ?? 300), h: +(o.h ?? 230), name: `${name} panel ${i + 1}`, alt: i ? '' : o.alt ?? '' }, warn).replace(/role="img" aria-label=""/, 'aria-hidden="true"')}${m ? `<p>${inline(m[1])}</p>` : ''}</li>`; }); figures.push(1); return `<figure class="strip n${P.length}"><ol>${svgs.join('')}</ol>${cap}</figure>`; }
    const opts = { ...o, name, alt: o.alt ?? '' }; delete opts.lang; const d = DIAGRAMS[kind](s.code, opts, warn); figures.push(1);
    const st = kind === 'state' && d.graph ? d.graph.edges.filter(e => e.label && e.a !== '[*]').map(e => [e.a, e.label.replace(/\\n/g, ' '), e.b]) : [], first = d.graph?.edges.find(e => e.a === '[*]')?.b, names = d.graph && kind === 'state' ? Object.fromEntries(d.graph.nodes.map(x => [x.id, x.title.replace(/\\n/g, ' ')])) : 0;
    const play = d.steps.length ? ` data-steps="${d.steps.length}"` : kind === 'seq' && d.count > 2 && !o.still ? ` data-msgs="${d.count}"` : st.length > 1 && first ? ` data-state="${esc(JSON.stringify({ at: first, t: st, n: names }))}"` : '';
    return `<figure class="fig" data-kind="${kind}"${play}><div class="fs">${d.svg}</div>${d.steps.length ? `<ol class="caps">${d.steps.map(c => `<li>${inline(c)}</li>`).join('')}</ol>` : ''}${cap}</figure>`;
  };
  const box = (t, text, cls = '') => `<div class="out ${cls}"><p>${t}</p><pre tabindex="0"><code>${highlight(text, 'text')}</code></pre></div>`;
  const NAMES = { py: 'Python', java: 'Java', go: 'Go', sh: 'Terminal', http: 'HTTP', json: 'JSON', yaml: 'YAML', sql: 'SQL', proto: 'Protocol Buffers', text: 'Text', js: 'JavaScript', ts: 'TypeScript' };
  const outBox = (r, o) => { if (!r || o.quiet || o.sessions) return ''; const out = r.stdout.trimEnd(), er = r.stderr.trimEnd(); if (o.lang === 'sql') return out ? box('PostgreSQL answers', out) : ''; return (out.trim() ? box(o.vary ? 'Output (yours will differ)' : 'Output', out) : '') + (o.mode === 'error' ? box('Python stops with', er, 'err') : ''); };
  const code = (s, { hide } = {}) => {
    const o = s.info; if (DIAGRAMS[o.lang] || o.lang === 'scene' || o.lang === 'strip') return { html: figure(s), out: '' };
    link(s, files); const r = result(s.code, o), marks = /[^\d,-]/.test(o.hl ?? '') ? new Set(o.hl.split(' || ').flatMap(t => { const hit = s.code.split('\n').map((l, i) => l.includes(t) ? i + 1 : 0).filter(Boolean); if (!hit.length) warn(`${id}: hl: no line contains "${t}"`); return hit; })) : new Set((o.hl ?? '').split(',').flatMap(x => { const [a, b] = x.split('-').map(Number); return a ? Array.from({ length: (b || a) - a + 1 }, (_, i) => a + i) : []; }));
    if (['py', 'java', 'go', 'js', 'sql'].includes(o.lang)) for (const l of s.code.split('\n')) if (l.length > 80) warn(`${id}: a line of code is ${l.length} long: ${l.trim().slice(0, 50)}`);
    const badge = hide ? '' : o.mode === 'error' ? '<em class="bad">stops with an error</em>' : o.wrong ? '<em class="bad">wrong on purpose</em>' : o.mode === 'plain' && o.lang !== 'sh' && !usedFiles.has(o.file) ? '<em>not run here</em>' : '';
    const shown = o.sessions ? (r?.stdout ?? s.code).trimEnd() : s.code, whole = o.before ? o.before + '\n\n' + s.code : '';
    const html = `<div class="code${o.type ? ' typeit' : ''}" data-lang="${o.lang}"><div class="bar"><span>${esc(o.file ?? NAMES[o.lang] ?? '')}</span>${badge}<span class="acts"><button type="button" class="copy"${whole ? ` data-all="${esc(whole)}"` : ''}>${whole ? 'Copy with the code before it' : 'Copy'}</button></span></div><pre tabindex="0"><code>${highlight(shown, o.sessions ? 'sessions' : o.lang, marks)}</code></pre></div>`, out = outBox(r, o);
    return { html: html + (hide ? '' : out), out };
  };
  const seq = (src, opts) => { let html = '', outs = ''; for (const s of split(src)) { if (s.kind === 'md') html += md(s.text); else if (s.kind === 'code') { const c = code(s, opts); html += c.html; if (opts?.hide) outs += c.out; } else html += block(s); } return { html, outs }; };
  const block = s => {
    const [a, b] = halves(s.body), T = inline(s.title);
    const open = (cls, kind, who, mood, q, sum, ansHead = '') => { const x = seq(a, { hide: true }), y = seq(b); if (!b.trim()) warn(`${id}: ${s.type} "${s.title}" has no answer (after ---)`); return `<section class="try ${cls}">${who ? av(who, mood) : ''}<h3><span class="kind">${kind}<i>: </i></span>${T}</h3>${x.html}<details><summary>${sum}</summary><div>${x.outs}${y.html}</div></details></section>`; };
    switch (s.type) {
      case 'why': why = seq(s.body).html; return '';
      case 'predict': return open('predict', 'Predict', '', '', a, 'Show what happens');
      case 'exercise': return open('exercise', 'Exercise', '', '', a, 'Show a solution');
      case 'draw': return open('drawit', 'Draw it first', 'juhi', 'happy', a, 'Compare with this drawing');
      case 'gadbad': return open('gad', 'Gadbad’s turn', 'gadbad', 'grin', a, 'What happens, and what saves you');
      case 'bhola': return open('bho', 'Bhola wants one more thing', 'bhola', 'happy', a, 'One good answer');
      case 'ask': return `<details class="ask"><summary><span>${T}</span></summary><div>${seq(s.body).html}</div></details>`;
      case 'talk': { const L = s.body.split('\n').filter(l => l.trim()); let last = ''; return `<div class="talk">${L.map(l => { const m = /^(\w+)(?:\s+(\w+))?:\s+(.*)$/.exec(l.trim()); if (!m || !CAST[m[1]]) { problems.push(`${id}: talk: who says "${l.slice(0, 40)}"?`); return ''; } const same = last === m[1]; last = m[1]; return `<div class="tk h-${whoHue(m[1])}${m[1] === 'juhi' ? ' me' : ''}">${av(m[1], m[2] ?? 'calm', m[1] === 'juhi' ? 'l' : 'r')}<p>${same ? '' : `<b>${CAST[m[1]][0]}</b>`}${inline(m[3])}</p></div>`; }).join('')}</div>`; }
      case 'trade': { const rows = s.body.split('\n').filter(l => /^- /.test(l)).map(l => l.slice(2).split(' | ').map(x => inline(x.trim()))); for (const r of rows) if (r.length !== 4) problems.push(`${id}: trade "${s.title}": a line needs name | you get | you pay | choose it when`); const rest = s.body.split('\n').filter(l => !/^- /.test(l)).join('\n'); return `<section class="trade"><h3><span class="kind">What each choice costs<i>: </i></span>${T}</h3><div class="tr0" aria-hidden="true"><span></span><span>You get</span><span>You pay</span><span>Choose it when</span></div><ul>${rows.map(r => `<li><b>${r[0]}</b><span><i>You get: </i>${r[1]}</span><span><i>You pay: </i>${r[2]}</span><span><i>Choose it when: </i>${r[3]}</span></li>`).join('')}</ul>${seq(rest).html}</section>`; }
      case 'quiz': { const items = [], rest = []; for (const l of a.split('\n')) { const m = /^- \[( |x)\] (.*)$/.exec(l); m ? items.push([m[1] === 'x', m[2]]) : rest.push(l); }
        if (items.filter(i => i[0]).length !== 1) warn(`${id}: quiz "${s.title}" needs exactly one right answer`);
        const qid = `${id}-q${quizzes.length + 1}`, extra = seq(rest.join('\n'), { hide: true }).html, w = seq(b).html;
        const html = `<section class="quiz" id="${qid}"><h3>${T}</h3>${extra}<div class="opts">${items.map(([ok, t]) => `<button type="button"${ok ? ' data-ok' : ''}>${inline(t)}</button>`).join('')}</div><div class="why" hidden aria-live="polite">${w}</div><noscript>${w}</noscript></section>`; quizzes.push({ qid, html }); return html; }
      case 'sim': { const [name, ...t] = s.title.split(' '); if (!sims[name]) warn(`${id}: no machine called ${name}`); return `<section class="sim" data-sim="${name}"><h3><span class="kind">Play with it<i>: </i></span>${inline(t.join(' '))}</h3>${seq(s.body).html}<div class="sim-ui"></div><noscript><p>This one needs JavaScript.</p></noscript></section>`; }
      case 'deep': return `<details class="deep"><summary>Going deeper: ${T}</summary><div>${seq(s.body).html}</div></details>`;
      case 'idea': return `<aside class="idea"><p class="tag">${T || 'The rule'}</p>${seq(s.body).html}</aside>`;
      case 'trap': return `<aside class="trap"><p class="tag">${T || 'Watch out'}</p>${seq(s.body).html}</aside>`;
      case 'note': return `<aside class="note"><p class="tag">${T || 'Note'}</p>${seq(s.body).html}</aside>`;
      default: throw new Error(`${id}: unknown block ${s.type}`);
    }
  };
  // the first block of a lesson is its picture
  const render = src => { usedFiles = new Set(allCode(src).flatMap(c => [...(c.info.with ?? '').split(','), ...(c.info.after ?? '').split(',')])); let s = split(src), hook = ''; if (s[0]?.kind === 'code' && s[0].info.lang === 'scene') { hook = figure(s[0], { hook: 1 }); src = src.replace(/^\s*```scene[^\n]*\n[\s\S]*?\n```\n/, ''); } const html = seq(src).html; return { hook, html, why }; };
  return { render, inline, quizzes, toc, problems, figures, kinds };
}
export function frontmatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text), o = {};
  if (m) for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i < 0) continue; const v = l.slice(i + 1).trim(); o[l.slice(0, i).trim()] = /^".*"$/.test(v) ? v.slice(1, -1).replace(/\\"/g, '"') : v; }
  return { meta: o, body: m ? text.slice(m[0].length) : text };
}
