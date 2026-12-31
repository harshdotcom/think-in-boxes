// Runs every example in the lessons and records exactly what happened, one file per lesson in verified/.
//   node tools/verify.mjs [lesson or part ...]   only what changed (in these lessons)
//   node tools/verify.mjs --all                  everything again, and report any difference
//   node tools/verify.mjs --show                 also print what the new examples printed
// Needs Linux, Python 3.13 with mypy and ruff; for the SQL examples PostgreSQL 16 (socket folder in COURSE_PG, user course);
// for the comparison page Java 21 and Go. As root, each example runs without a network.
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, renameSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { tmpdir, cpus } from 'node:os';
import { join, dirname } from 'node:path';
import { lessonFiles } from './course.mjs';
import { allCode, exampleKey, frontmatter } from './lesson.mjs';
const root = new URL('..', import.meta.url).pathname, args = process.argv.slice(2), all = args.includes('--all'), only = args.filter(a => !a.startsWith('--')), store = join(root, 'verified'), pg = process.env.COURSE_PG ?? '/var/run/postgresql';
const version = execFileSync('python3', ['--version']).toString().trim(), work = join(tmpdir(), 'tib-' + process.pid); mkdirSync(work, { recursive: true }); mkdirSync(store, { recursive: true });
const ns = process.getuid() === 0 ? ['unshare', '-n', 'python3', join(root, 'tools/box.py')] : [];
const baseEnv = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C.UTF-8', TZ: 'UTC', TERM: 'dumb', NO_COLOR: '1', PGUSER: 'course', PGHOST: pg, PAGER: 'cat', PSQLRC: '/dev/null', PYTHONHASHSEED: '0', PYTHONDONTWRITEBYTECODE: '1', GOFLAGS: '-mod=mod', GOPROXY: 'off', GOCACHE: join(tmpdir(), 'tib-go') };
const sh = (cmd, o = {}) => new Promise(res => { const full = o.net ? [...ns, ...cmd] : cmd, p = spawn(full[0], full.slice(1), { cwd: o.cwd, detached: true, env: { ...baseEnv, ...(o.env ?? {}) } }); let stdout = '', stderr = '', late = false; const kill = () => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* gone */ } }, t = setTimeout(() => { late = true; kill(); }, o.limit ?? 60000);
  p.stdout.on('data', d => { if (stdout.length < 2e5) stdout += d; }); p.stderr.on('data', d => { if (stderr.length < 2e5) stderr += d; }); p.on('error', e => { clearTimeout(t); res({ code: -1, stdout, stderr: String(e) }); }); p.on('close', (code, sig) => { clearTimeout(t); res({ code: late ? 'timeout' : code ?? sig, stdout, stderr }); }); p.stdin.on('error', () => {}); p.stdin.end(o.stdin ?? ''); });
const jobs = new Map(), problems = [];
for (const f of lessonFiles()) { if (only.length && !only.includes(f.id) && !only.includes(f.part?.id)) continue; let code; try { code = allCode(frontmatter(readFileSync(f.path, 'utf8')).body); } catch (e) { problems.push(`${f.id}: ${e.message}`); continue; }
  for (const c of code) if (['py', 'sql', 'java', 'go'].includes(c.info.lang)) { if (!c.info.mode) problems.push(`${f.id}: a block needs run, plain or error=: ${c.code.split('\n')[0]}`); else if (c.info.mode !== 'plain') jobs.set(exampleKey(c.code, c.info), { ...c, id: f.id }); } }
const old = {}; for (const f of readdirSync(store)) if (/^r-.*\.json$/.test(f)) try { Object.assign(old, JSON.parse(readFileSync(join(store, f)))); } catch { /* being written */ }
const results = {}, todo = [...jobs].filter(([k]) => all || !old[k]); for (const [k] of jobs) if (old[k]) results[k] = old[k];
const sessions = async (code, db) => { // two psql programs side by side, fed in the order of the lines
  const mk = () => { const p = spawn('psql', ['-X', '-q', '-d', db, '-v', 'VERBOSITY=terse'], { env: baseEnv }), s = { p, buf: '', sent: 0 }, on = d => { s.buf += d; }; p.stdout.on('data', on); p.stderr.on('data', on); return s; }, S = { A: mk(), B: mk() }, out = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const collect = async (n, ms) => { const s = S[n], mark = `#${s.sent}#`; for (let t = 0; t < ms; t += 25) { if (s.buf.includes(mark)) { const r = s.buf.slice(0, s.buf.indexOf(mark)).trimEnd(); s.buf = s.buf.slice(s.buf.indexOf(mark) + mark.length).replace(/^\n/, ''); s.busy = false; return r; } await wait(25); } return null; }, show = t => t.split('\n').map(l => '   ' + l.replace(/\s+$/, '')).join('\n');
  for (const l of code.split('\n')) { const m = /^([AB])> (.*)$/.exec(l); if (!m) { if (l.trim()) throw new Error('a sessions line must start with A> or B>: ' + l); continue; } const [, n, q] = m, s = S[n]; if (s.busy) throw new Error(`${n} is still waiting before: ${q}`); s.sent++; s.busy = true; s.p.stdin.write(`${q}\n\\echo '#${s.sent}#'\n`); out.push(l); const r = await collect(n, 700); if (r === null) out.push('   (waits for the other)'); else if (r) out.push(show(r)); const o = n === 'A' ? 'B' : 'A'; if (S[o].busy) { const r2 = await collect(o, 400); if (r2 !== null) out.push(`   (${o} goes on)` + (r2 ? '\n' + show(r2) : '')); } }
  for (const s of Object.values(S)) s.p.kill('SIGKILL'); return out.join('\n') + '\n'; };
const RUN = `import sys, io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(open('_before.py').read(), 'before.py', 'exec'), globals())
exec(compile(open('main.py').read(), 'main.py', 'exec'), globals())
`;
const one = async ([key, j]) => {
  const dir = join(work, key), o = j.info; mkdirSync(dir, { recursive: true }); const write = (f, t) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t + '\n'); }; const extra = Object.entries(o.extra ?? {}), db = 'x' + key; let r, bad = '';
  const env = Object.fromEntries((o.env ?? '').split(' ').filter(Boolean).map(x => x.split(/=(.*)/s)));
  try {
    if (o.lang === 'py') {
      for (const [f, t] of extra) write(f, t); write('main.py', j.code); const pre = o.before ? o.before.split('\n').length + 1 : 0; if (o.before) { write('_before.py', o.before); write('run.py', RUN); }
      r = await sh(['python3', '-X', 'dev', '-W', 'ignore', o.before ? 'run.py' : 'main.py', ...(o.args ?? '').split(' ').filter(Boolean)], { cwd: dir, env, net: true, stdin: (o.stdin ?? '').replaceAll('\\n', '\n'), limit: 30000 });
      if (o.mode === 'error') { if (r.code === 0) bad = 'should stop with an error, but it does not'; const L = r.stderr.trimEnd().split('\n'); let i = L.length - 1; while (i > 0 && !/^\w[\w.]*(Error|Exception|Exit|Interrupt|Group)?\b.*/.test(L[i])) i--; for (let q = 0; q < L.length; q++) if (/^\S/.test(L[q]) && !/^(Traceback|During|The above|Exception ignored)/.test(L[q])) { i = q; } r.stderr = L.slice(i).join('\n').replace(/__main__\./g, '') + '\n'; if (typeof o.error === 'string' && !r.stderr.includes(o.error)) bad ||= `the error is not "${o.error}"`; }
      else if (r.stderr.trim()) { if (r.code === 0) bad = 'wrote to stderr'; }
      const whole = (o.before ? o.before + '\n\n' : '') + j.code; writeFileSync(join(dir, 'check.py'), whole + '\n');
      const f = await sh(['ruff', 'check', '--isolated', '--no-cache', '--select', 'F,E9,B006,B904', '--ignore', 'F401,F811', '--output-format', 'concise', 'check.py'], { cwd: dir }); if (f.code) bad ||= 'ruff: ' + f.stdout.replace(/check\.py:(\d+)/g, (m, n) => 'line ' + (n - pre));
      if (!o.notype && o.mode !== 'error') { const t = await sh(['mypy', '--no-error-summary', '--no-color-output', '--cache-dir', join(tmpdir(), 'tib-mypy'), '--python-version', '3.13', '--explicit-package-bases', 'check.py'], { cwd: dir, limit: 120000 }); if (t.code) bad ||= 'mypy (add notype if the point is the missing types): ' + t.stdout.replace(/check\.py:(\d+)/g, (m, n) => 'line ' + (n - pre)); }
    } else if (o.lang === 'java') { const n = /public (?:final )?class (\w+)/.exec(j.code)?.[1] ?? 'Main'; write(n + '.java', j.code); r = await sh(['java', n + '.java'], { cwd: dir, net: true }); }
    else if (o.lang === 'go') { write('main.go', j.code); r = await sh(['go', 'run', 'main.go'], { cwd: dir }); const v = await sh(['gofmt', '-l', 'main.go'], { cwd: dir }); if (v.stdout) bad = 'not in gofmt form'; }
    else { const c = await sh(['createdb', db]); if (c.code) throw new Error('createdb: ' + c.stderr); for (const [f, t] of extra) { const q = await sh(['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', db], { stdin: t }); if (q.code) problems.push(`${j.id}: ${f}: ${q.stderr}`); } r = o.sessions ? { code: 0, stderr: '', stdout: await sessions(j.code, db) } : await sh(['psql', '-X', '-q', '-v', 'VERBOSITY=terse', '-d', db], { stdin: j.code + '\n' }); if (!o.sessions) { if (/ERROR/.test(r.stderr) && !o.fails) bad = 'an SQL error (add fails if it is the point)'; r.stdout += r.stderr.replace(/^psql:.*?:\d+: /gm, ''); r.stderr = ''; } await sh(['dropdb', '--force', db]); }
  } catch (e) { r ??= { code: 1, stdout: '', stderr: String(e) }; bad ||= e.message; }
  const out = { stdout: r.stdout.replaceAll(dir + '/', '').replace(/[ \t]+$/gm, ''), stderr: r.stderr.replaceAll(dir + '/', ''), id: j.id }; if (o.mode === 'run' && r.code !== 0) bad ||= `exit ${r.code}`; if (o.mode === 'run' && !bad) out.stderr = '';
  if (all && old[key] && !o.vary && (old[key].stdout !== out.stdout || old[key].stderr !== out.stderr)) bad ||= `differs from the recorded result:\n${old[key].stdout.slice(0, 400)}\n--- now`;
  if (bad) problems.push(`--- ${j.id} [${o.lang} ${o.mode}] ${j.code.split('\n').find(l => /\S/.test(l))}\n${bad}\n${out.stderr.slice(-1500)}${out.stdout.slice(-900)}`); else results[key] = out; rmSync(dir, { recursive: true, force: true });
};
const queue = [...todo]; await Promise.all(Array.from({ length: Math.max(2, cpus().length) }, async () => { while (queue.length) await one(queue.shift()); }));
const byId = {}; for (const [k, j] of jobs) if (results[k]) (byId[j.id] ??= {})[k] = results[k];
for (const [p, r] of Object.entries(byId)) { const f = join(store, `r-${p}.json`); writeFileSync(f + '.tmp' + process.pid, JSON.stringify(Object.fromEntries(Object.entries(r).sort((a, b) => a[0] < b[0] ? -1 : 1)))); renameSync(f + '.tmp' + process.pid, f); }
writeFileSync(join(store, 'version.json'), JSON.stringify({ version }));
if (args.includes('--show')) for (const [k, j] of todo) if (results[k]) console.log(`\n### ${j.id}: ${j.code.split('\n').find(l => /\S/.test(l))}\n${results[k].stdout.slice(0, +(process.env.SHOW ?? 1500))}${results[k].stderr.slice(-700)}`);
rmSync(work, { recursive: true, force: true }); if (problems.length) { console.log(problems.join('\n\n')); process.exitCode = 1; } console.log(`${version}: ${jobs.size} examples, ${todo.length} run now, ${problems.length} problems`);
