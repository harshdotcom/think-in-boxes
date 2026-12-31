// Everything here is an extra: each lesson can be read in full without it.
(() => {
  const doc = document, root = doc.documentElement, $ = (s, e = doc) => e.querySelector(s), $$ = (s, e = doc) => [...e.querySelectorAll(s)];
  const single = !!$('template[data-page]');
  root.classList.add('js');
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: progress lasts for this visit only */ } },
  };
  let done = store.get('tib-done', {}), boxes = store.get('tib-boxes', {});

  // theme
  const themeBtn = $('#theme'), setTheme = (t, save) => {
    root.dataset.look = t; themeBtn.textContent = t === 'dark' ? 'Light' : 'Dark';
    themeBtn.setAttribute('aria-label', `Switch to ${t === 'dark' ? 'light' : 'dark'} mode`);
    if (save) try { localStorage.setItem('tib-look', t); } catch { /* not saved */ }
  };
  setTheme(root.dataset.look === 'light' ? 'light' : 'dark');
  themeBtn.onclick = () => setTheme(root.dataset.look === 'dark' ? 'light' : 'dark', true);

  // lesson list on small screens
  const menu = $('#menu'), openNav = on => { doc.body.classList.toggle('nav-open', on); menu.setAttribute('aria-expanded', on); };
  menu.onclick = () => { const on = !doc.body.classList.contains('nav-open'); openNav(on); if (on) $('#side summary')?.focus(); };
  doc.addEventListener('keydown', e => {
    if (e.key === 'Escape' && doc.body.classList.contains('nav-open')) { openNav(false); menu.focus(); }
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(doc.activeElement.tagName)) { e.preventDefault(); openSearch(); }
  });

  const paint = () => {
    $$('li[data-id]').forEach(li => { li.toggleAttribute('data-done', !!done[li.dataset.id]); const a = $('a', li); if (done[li.dataset.id]) a.setAttribute('aria-label', a.textContent + ', done'); else a.removeAttribute('aria-label'); });
    $$('.prog').forEach(p => { const ids = p.dataset.part.split(' '), n = ids.filter(i => done[i]).length; p.textContent = n ? `${n} of ${ids.length} lessons done` : `${ids.length} lessons`; });
  };

  const codeText = el => $$('.ln1', el).map(l => l.textContent.replace(/\n$/, '')).join('\n');

  // The first line where typed text and target differ, compared character by character.
  function typing(block) {
    const target = codeText($('pre', block)), box = doc.createElement('div'); box.className = 'typebox';
    box.innerHTML = '<div class="paper"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" aria-label="Type the program here"></textarea></div><p aria-live="polite"></p>';
    const pre = $('pre', box), ta = $('textarea', box), msg = $('p', box);
    const draw = () => {
      const v = ta.value; let ok = 0; while (ok < v.length && v[ok] === target[ok]) ok++;
      const put = (tag, s) => { const n = tag ? doc.createElement(tag) : doc.createTextNode(s); if (tag) n.textContent = s; return n; };
      const wrong = v.slice(ok).length, show = target.slice(ok, ok + wrong).replace(/\n/g, '\u21b5\n') || ' ';
      pre.replaceChildren(put('i', target.slice(0, ok)), ...(wrong ? [put('u', show)] : [put('b', target[ok] === '\n' ? ' \n' : target[ok] ?? ' ')]), put('', target.slice(ok + (wrong || 1))));
      msg.textContent = v === target ? 'Exactly right. Now run it on your own machine.' : wrong ? `That character should be ${target[ok] === '\n' ? 'a new line' : target[ok] === ' ' ? 'a space' : target[ok] === '\t' ? 'a tab' : target[ok] === undefined ? 'nothing, you are at the end' : '"' + target[ok] + '"'}. Go back one step and fix it.` : `Line ${target.slice(0, ok).split('\n').length} of ${target.split('\n').length}`;
    };
    ta.addEventListener('keydown', e => {
      // Enter also types the indentation of the next line, as an editor would.
      if (e.key === 'Tab' && !e.shiftKey && target.startsWith(ta.value) && target[ta.value.length] === '\t') { e.preventDefault(); ta.value += '\t'; draw(); }
      if (e.key === 'Enter' && target.startsWith(ta.value) && target[ta.value.length] === '\n') { e.preventDefault(); const rest = target.slice(ta.value.length); ta.value += /^\n+[\t ]*/.exec(rest)[0]; draw(); }
    });
    ta.addEventListener('input', draw); draw();
    return { box, ta };
  }

  function initPage(el) {
    $$('.code', el).forEach(b => {
      const copy = $('.copy', b), label = copy?.textContent, text = () => copy.dataset.all ?? codeText($('pre', b));
      if (copy) copy.onclick = async () => {
        let ok = true; try { await navigator.clipboard.writeText(b.dataset.lang === 'sh' && /^\$ /m.test(text()) ? text().split('\n').filter(l => l.startsWith('$ ')).map(l => l.slice(2)).join('\n') : text()); } catch { ok = false; }
        copy.textContent = ok ? 'Copied' : 'Select and copy by hand'; setTimeout(() => copy.textContent = label, 1600);
      };
      if (b.classList.contains('typeit')) {
        const btn = doc.createElement('button'); btn.type = 'button'; btn.textContent = 'Type it here'; let t;
        btn.onclick = () => { if (t) { t.box.remove(); t = null; btn.textContent = 'Type it here'; } else { t = typing(b); b.before(t.box); btn.textContent = 'Close typing'; t.ta.focus(); } };
        $('.acts', b).prepend(btn);
      }
    });
    $$('.fig[data-steps]', el).forEach(steps); $$('.fig[data-msgs]', el).forEach(messages); $$('.fig[data-state]', el).forEach(machine);
    $$('.quiz', el).forEach(q => wireQuiz(q));
    const art = $('article[data-id]', el), btn = $('.done', el);
    if (art && btn) {
      const id = art.dataset.id, draw = () => { btn.setAttribute('aria-pressed', !!done[id]); btn.textContent = done[id] ? 'Done. Press to undo' : 'Mark this lesson as done'; };
      btn.onclick = () => { if (done[id]) delete done[id]; else done[id] = 1; store.set('tib-done', done); draw(); paint(); }; draw();
    }
    if ($('.review', el)) withData(review);
    $$('.rc li', el).forEach(li => cover(li)); $$('.sim', el).forEach(x => window.SIMS?.[x.dataset.sim]?.($('.sim-ui', x)));
    spy(el);
    paint();
  }

  function wireQuiz(q, after) {
    let first = true;
    $$('.opts button', q).forEach(b => b.onclick = () => {
      const ok = 'ok' in b.dataset; b.classList.add(ok ? 'right' : 'wrong');
      if (first) { score(q.dataset.q || q.id, ok); after?.(ok); first = false; }
      if (ok) { $('.why', q).hidden = false; $$('.opts button', q).forEach(x => x.disabled = x !== b); }
    });
  }
  // marks the section you are reading in the list beside the text
  let spying;
  function spy(el) {
    spying?.disconnect(); const links = $$('.toc a', el); if (!links.length || !window.IntersectionObserver) return;
    const at = new Map(links.map(a => [doc.getElementById(a.getAttribute('href').slice(1).split('--').pop()), a]));
    spying = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { links.forEach(a => a.removeAttribute('data-here')); at.get(e.target).setAttribute('data-here', ''); } }), { rootMargin: '-90px 0px -65% 0px' });
    at.forEach((a, h) => h && spying.observe(h));
  }
  // Leitner boxes: a right answer moves a question to a longer gap, a wrong one back to today.
  const gaps = [0, 1, 3, 7, 16, 35], day = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
  function score(id, ok) { const b = boxes[id]?.[0] ?? 0, n = ok ? Math.min(b + 1, gaps.length - 1) : 0; boxes[id] = [n, day() + gaps[n]]; store.set('tib-boxes', boxes); }

  function withData(f) {
    if (window.COURSE) return f(window.COURSE);
    const s = doc.createElement('script'); s.src = 'assets/course-data.js' + (doc.querySelector('script[src*="app.js"]')?.getAttribute('src').match(/\?.*/)?.[0] ?? ''); s.onload = () => f(window.COURSE); doc.head.append(s);
  }
  // a twig that is covered: say it first, then look, then tell the truth
  function cover(li, after) {
    const ans = $('.ans', li), say = ans.innerHTML, id = li.dataset.t, b = doc.createElement('button'); b.type = 'button'; b.className = 'cov'; b.textContent = 'Say it, then press here'; ans.replaceChildren(b);
    b.onclick = () => {
      const p = doc.createElement('p'); p.innerHTML = say; const yes = doc.createElement('button'), no = doc.createElement('button'); [[yes, 'I had it'], [no, 'Not yet']].forEach(([x, t], i) => { x.type = 'button'; x.className = 'g'; x.textContent = t; x.onclick = () => { score(id, !i); yes.setAttribute('aria-pressed', !i); no.setAttribute('aria-pressed', !!i); after?.(!i); }; });
      ans.replaceChildren(p, yes, no); yes.focus();
    };
  }
  const mk = (t, a = {}, ...k) => { const n = doc.createElement(t); for (const i in a) i.startsWith('on') ? n[i] = a[i] : i === 'text' ? n.textContent = a[i] : n.setAttribute(i, a[i]); n.append(...k); return n; };
  // a drawing that grows step by step, with one sentence for each step
  function steps(f) {
    const n = +f.dataset.steps, caps = $$('.caps li', f), parts = $$('[data-s]', f), back = mk('button', { type: 'button', text: 'Back' }), next = mk('button', { type: 'button', text: 'Next step' }), lab = mk('span', { 'aria-live': 'polite' }); let i = 1;
    const show = () => { parts.forEach(p => { const s = +p.dataset.s, t = +(p.dataset.till ?? 99); p.classList.toggle('off', s > i || t < i); p.classList.toggle('new', s === i && i > 1); }); caps.forEach((c, k) => { c.hidden = k !== i - 1; }); back.disabled = i === 1; next.disabled = i === n; lab.textContent = `Step ${i} of ${n}`; };
    back.onclick = () => { i--; show(); if (back.disabled) next.focus(); }; next.onclick = () => { i++; show(); if (next.disabled) back.focus(); };
    f.append(mk('div', { class: 'player' }, back, lab, next)); f.classList.add('stepped'); show();
  }
  // a conversation that can be played one message at a time
  function messages(f) {
    const n = +f.dataset.msgs, parts = $$('[data-s]', f), go = mk('button', { type: 'button', text: 'Play it, one message at a time' }), all = mk('button', { type: 'button', text: 'Show all' }), lab = mk('span', { 'aria-live': 'polite' }); let i = 0; all.hidden = true;
    const show = () => { parts.forEach(p => { p.classList.toggle('off', i > 0 && +p.dataset.s > i); p.classList.toggle('new', i > 0 && +p.dataset.s === i); }); all.hidden = i === 0; go.textContent = i === 0 ? 'Play it, one message at a time' : i < n ? 'Next message' : 'Again from the start'; lab.textContent = i ? `Message ${i} of ${n}` : ''; };
    go.onclick = () => { i = i >= n ? 1 : i + 1; show(); }; all.onclick = () => { i = 0; show(); go.focus(); }; f.append(mk('div', { class: 'player' }, go, lab, all)); show();
  }
  // a state machine that can be driven: legal events move it, all others are refused
  function machine(f) {
    const m = JSON.parse(f.dataset.state), row = mk('div', { class: 'row' }), say = mk('p', { class: 'say', 'aria-live': 'polite' }), go = mk('button', { type: 'button', text: 'Drive this machine' }), evs = [...new Set(m.t.map(t => t[1]))]; let at = m.at; const name = s => m.n[s] || s, node = s => $(`[data-n="${CSS.escape(s)}"]`, f);
    const show = t => { $$('[data-n]', f).forEach(x => x.classList.remove('here')); node(at)?.classList.add('here'); say.textContent = t; if (!m.t.some(x => x[0] === at)) say.textContent += ' There is no way out of this state.'; };
    const box = mk('div', { class: 'player drive' }, go); f.append(box);
    go.onclick = () => { go.remove(); evs.forEach(e => row.append(mk('button', { type: 'button', text: e, onclick: () => { const t = m.t.find(x => x[0] === at && x[1] === e); if (t) { at = t[2]; show(`${e}: now ${name(at)}.`); } else show(`"${e}" is refused in the state ${name(at)}.`); } }))); row.append(mk('button', { type: 'button', class: 'quiet', text: 'Start again', onclick: () => { at = m.at; show(`Back to ${name(at)}.`); } })); box.append(row, say); show(`You are in ${name(at)}. Press an event, also one that should not work here.`); $('button', row).focus(); };
  }
  function review(data) {
    const scope = $('#rv-scope'), card = $('#rv-card'), count = $('#rv-count'); let skip = new Set();
    const items = [...data.twigs, ...data.quiz], inScope = x => scope.value === 'all' || (scope.value === 'done' ? done[x.id] : String(x.n) === scope.value);
    const next = () => {
      const pool = items.filter(inScope), due = pool.filter(x => !skip.has(x.q) && (boxes[x.q]?.[1] ?? 0) <= day());
      count.textContent = pool.length ? `${due.length} of ${pool.length} due today` : ''; card.replaceChildren();
      if (!due.length) { const p = doc.createElement('p'); p.textContent = !pool.length ? 'You have not marked a lesson as done yet. Finish one, or choose "everything" above.' : 'Nothing is due. Come back tomorrow, or choose a wider set above.'; card.append(p); return; }
      const x = due[Math.floor(Math.random() * due.length)], after = ok => { if (!ok) skip.add(x.q); else skip.delete(x.q); go.hidden = false; };
      const go = doc.createElement('button'); go.type = 'button'; go.textContent = 'Next'; go.hidden = true; go.onclick = () => { next(); $('button', card)?.focus(); };
      if (x.h) { card.innerHTML = x.h; const q = $('.quiz', card); q.dataset.q = x.q; q.removeAttribute('id'); wireQuiz(q, after); }
      else { card.innerHTML = `<section class="rvt"><span class="kind">From ${x.l}</span><h2>${x.k}</h2><div class="ans">${x.s}</div></section>`; const s = $('.rvt', card); s.dataset.t = x.q; cover(s, after); }
      const from = doc.createElement('p'), a = doc.createElement('a'); a.href = single ? '#' + x.id : x.id + '.html'; a.textContent = x.t; from.append('From the lesson ', a, '.'); from.style.marginTop = '16px'; card.append(from, go);
    };
    scope.onchange = () => { skip = new Set(); next(); }; next();
  }

  // search
  const dlg = $('#search'), q = $('#q'), hits = $('#hits');
  const openSearch = () => { dlg.showModal(); q.focus(); withData(() => find()); };
  $('#find').onclick = openSearch;
  const find = () => {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean); hits.replaceChildren();
    if (!words.length || !window.COURSE) return;
    COURSE.index.map(([id, t, h, b]) => {
      const T = t.toLowerCase(), H = h.toLowerCase(), B = b.toLowerCase(); let s = 0;
      for (const w of words) { const x = (T.includes(w) ? 12 : 0) + (H.includes(w) ? 5 : 0) + Math.min(B.split(w).length - 1, 4); if (!x) return null; s += x; }
      const at = B.indexOf(words[0]), cut = at < 0 ? h.slice(0, 110) : (at > 45 ? '... ' : '') + b.slice(Math.max(0, at - 45), at + 85) + ' ...';
      return { id, t, cut, s };
    }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 10).forEach(r => {
      const li = doc.createElement('li'), a = doc.createElement('a'), sm = doc.createElement('small'); a.href = single ? '#' + r.id : r.id + '.html'; a.textContent = r.t; sm.textContent = r.cut; a.append(sm); a.onclick = () => dlg.close(); li.append(a); hits.append(li);
    });
    if (!hits.children.length) { const li = doc.createElement('li'); li.textContent = 'No lesson has all of those words.'; hits.append(li); }
  };
  q.addEventListener('input', () => withData(find));
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('a', hits)?.click(); } });

  // one-file edition: every page is a template, chosen by the address after #
  if (single) {
    const main = $('#main'); let cur = null;
    const route = first => {
      let [id, sec] = decodeURIComponent(location.hash.slice(1)).split('--'); if (id === 'main') return;
      const t = $(`template[data-page="${CSS.escape(id || 'index')}"]`) ?? $('template[data-page="index"]'); id = t.dataset.page;
      if (id !== cur) {
        cur = id; main.replaceChildren(t.content.cloneNode(true)); doc.title = t.dataset.t; doc.body.className = t.dataset.c; openNav(false);
        $$('#side [aria-current]').forEach(a => a.removeAttribute('aria-current'));
        const a = $(`#side a[href="#${CSS.escape(id)}"]`); if (a) { a.setAttribute('aria-current', 'page'); a.closest('details')?.setAttribute('open', ''); }
        initPage(main); if (!sec) scrollTo(0, 0); if (!first) main.focus({ preventScroll: true });
      }
      if (sec) doc.getElementById(sec)?.scrollIntoView();
    };
    addEventListener('hashchange', () => route()); route(true);
  } else initPage($('#main'));
  const here = $('#side a[aria-current]'), side = $('#side'); if (here && !single) side.scrollTop = here.offsetTop - side.clientHeight / 2;
})();
