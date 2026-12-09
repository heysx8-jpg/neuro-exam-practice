/* OCTY71-102 neuroscience exam practice: a static single-page app with no dependencies.
   Data: window.EXAM_DATA, from data.js (built by exam-prep/tools/build_site.py).
   Everything the user does is saved in localStorage under the "nx102:" prefix
   (the OCTY71-101 site on the same origin uses "otx:", so the two never clash). */
(() => {
  'use strict';

  const D = window.EXAM_DATA;
  const app = document.getElementById('app');
  const timerSlot = document.getElementById('timer-slot');
  const SETS = Object.fromEntries(D.sets.map(s => [s.id, s]));
  const BLOCKS = D.blocks;
  const NS = 'nx102:';
  const SITE_TITLE = 'OCTY71-102 neuroscience exam practice';

  // ---------------------------------------------------------------- helpers
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(NS + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch { /* storage blocked or full */ } },
    del(k) { try { localStorage.removeItem(NS + k); } catch { /* ignore */ } },
  };
  const pad = n => String(n).padStart(2, '0');
  function clock(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }
  const dateTime = ms => new Date(ms).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const today = () => new Date().toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  const blockName = b => BLOCKS[b] || b;
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  let toastTimer;
  function toast(msg, ms = 3500) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function closeDropdowns(except) {
    document.querySelectorAll('details.dropdown[open]').forEach(d => { if (d !== except && !d.contains(except)) d.removeAttribute('open'); });
  }
  // Two-click confirmation instead of browser dialogs.
  function confirmThen(btn, text, fn) {
    if (btn.dataset.armed) { fn(); return; }
    const old = btn.innerHTML;
    btn.dataset.armed = '1';
    btn.innerHTML = esc(text);
    btn.classList.add('btn-confirm');
    setTimeout(() => {
      if (!btn.isConnected) return;
      delete btn.dataset.armed;
      btn.innerHTML = old;
      btn.classList.remove('btn-confirm');
    }, 4000);
  }

  // ---------------------------------------------------------------- set info
  const mcqs = set => set.items.filter(i => i.type === 'mcq');
  const saqs = set => set.items.filter(i => i.type === 'saq');
  const saqMarks = set => saqs(set).reduce((a, i) => a + i.marks, 0);
  // Exam technique (135 min for 100 marks): about 1 min per MCQ and 1.3 min per short-answer mark.
  const suggestedMinutes = set => Math.max(1, Math.round(mcqs(set).length + 1.3 * saqMarks(set)));

  // ---------------------------------------------------------------- answer meter (one point per mark, parts a), b)...)
  const LINKERS = /\b(and|because|which|so that|but|while|whereas|as well as)\b/gi;
  function sentences(text) {
    return String(text || '')
      .split(/\n+/)
      .flatMap(line => line.split(/(?<=[.!?])\s+(?=["'“‘(]?[A-Z0-9])/))
      .map(s => s.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '').trim())
      .filter(s => /[A-Za-z]/.test(s));
  }
  const wordCount = s => s.replace(/\[[^\]]*\]/g, ' ').split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
  const PART_RE = /^\s*\(?([a-f])\)\s*/i;
  // Split one answer box into its parts, using the a) b) c) labels the student types (as in Respondus).
  function splitParts(text, labels) {
    const out = Object.fromEntries(labels.map(l => [l, '']));
    let curL = labels[0] || '';
    for (const line of String(text || '').split('\n')) {
      const m = line.match(PART_RE);
      if (m && labels.includes(m[1].toLowerCase())) { curL = m[1].toLowerCase(); out[curL] += line.replace(PART_RE, '') + '\n'; }
      else if (curL) out[curL] += line + '\n';
    }
    return out;
  }
  function meterHtml(text, it) {
    const by = splitParts(text, it.parts.map(p => p.label));
    let long = 0, comp = 0;
    const chips = it.parts.map(p => {
      const ss = sentences(by[p.label]);
      ss.forEach(x => { if (wordCount(x) > 20) long++; else if ((x.match(LINKERS) || []).length >= 2) comp++; });
      const n = ss.length;
      const cls = !n ? 'long' : n >= p.marks ? 'ok' : 'comp';
      const tip = !n ? 'Blank part: write your best attempt (partial marks count)' : n >= p.marks ? 'Enough points for the marks' : `Only ${n} point(s) for ${plural(p.marks, 'mark')}`;
      return `<span class="chip ${cls}" title="${tip}">${esc(p.label)}) ${n}/${p.marks}</span>`;
    }).join('');
    return `<span class="status">Points per part:</span>${chips}`
      + (long ? `<span class="status bad">${long} over 20 words</span>` : '')
      + (comp ? `<span class="status">${comp} with several linking words: two ideas in one?</span>` : '');
  }

  // ---------------------------------------------------------------- timer
  const PRESET_LABEL = {
    full: 'Full exam: 135 min (no perusal)',
    saq: 'Short answers only: 95 min',
    mcq: 'MCQs only: 30 min',
    suggested: 'Suggested',
    custom: 'Custom',
    up: 'Stopwatch (counts up)',
  };
  const presetIds = set => (set.kind === 'mock'
    ? (mcqs(set).length ? ['full', 'saq', 'mcq', 'custom', 'up'] : ['saq', 'custom', 'up'])
    : ['suggested', 'custom', 'up']);
  const defaultPreset = (set, mode) => (mode === 'exam' ? (set.kind === 'mock' ? (mcqs(set).length ? 'full' : 'saq') : 'suggested') : 'up');
  function makeTimer(set, preset, customMin) {
    const t = { kind: 'down', total: 0, perusal: 0, elapsed: 0, since: null, preset, timeUpShown: false, perusalDoneShown: false };
    if (preset === 'full') t.total = 135 * 60;
    else if (preset === 'saq') t.total = 95 * 60;
    else if (preset === 'mcq') t.total = 30 * 60;
    else if (preset === 'suggested') t.total = suggestedMinutes(set) * 60;
    else if (preset === 'custom') { t.custom = Math.min(600, Math.max(1, Math.round(customMin) || 30)); t.total = t.custom * 60; }
    else t.kind = 'up';
    return t;
  }
  const elapsed = t => t.elapsed + (t.since ? (Date.now() - t.since) / 1000 : 0);
  function phaseOf(t) {
    if (t.kind === 'up') return 'up';
    const e = elapsed(t);
    return e < t.perusal ? 'perusal' : e < t.total ? 'writing' : 'over';
  }
  function pauseTimer(t) { if (t.since) { t.elapsed = elapsed(t); t.since = null; } }
  function resumeTimer(t) { if (!t.since) t.since = Date.now(); }
  function presetChoices(set, selected, customMin) {
    const mins = customMin || (set.kind === 'mock' ? (mcqs(set).length ? 135 : 95) : suggestedMinutes(set));
    return presetIds(set).map(id => {
      let label = PRESET_LABEL[id];
      if (id === 'suggested') label = `Suggested: ${suggestedMinutes(set)} min (1 min per MCQ, 1.3 min per mark)`;
      const extra = id === 'custom' ? ` <input type="number" min="1" max="600" value="${mins}" data-custom aria-label="Minutes"> min` : '';
      return `<label><input type="radio" name="preset" value="${id}" ${id === selected ? 'checked' : ''}> ${esc(label)}${extra}</label>`;
    }).join('');
  }
  function readPreset(form) {
    const r = form.querySelector('input[name="preset"]:checked');
    const c = form.querySelector('[data-custom]');
    return { id: r ? r.value : 'up', mins: c ? Number(c.value) : 30 };
  }

  // ---------------------------------------------------------------- run state
  let navOpen = null; // question navigator open? (collapsed by default on phones)
  let S = null;    // the current attempt
  let SET = null;  // the current question set
  let saveTimer;
  const stateKey = (setId, mode) => `run:${setId}:${mode}`;
  const loadState = (set, mode) => store.get(stateKey(set.id, mode), null);
  function freshState(set, mode, preset, customMin) {
    return {
      v: 1, id: Date.now(), setId: set.id, mode, started: true, cur: 0,
      answers: {}, saq: {}, flags: {}, checked: {}, revealed: {}, self: {},
      submitted: false, submittedAt: null,
      timer: makeTimer(set, preset, customMin),
    };
  }
  function save(now) {
    if (!S) return;
    clearTimeout(saveTimer);
    const st = S;
    const go = () => store.set(stateKey(st.setId, st.mode), st);
    if (now) go(); else saveTimer = setTimeout(go, 300);
  }
  const cur = () => SET.items[S.cur];
  const isLocked = () => S.submitted || phaseOf(S.timer) === 'perusal';
  const isRevealed = it => S.submitted || (it.type === 'mcq' ? !!S.checked[it.id] : !!S.revealed[it.id]);
  const saqTemplate = it => it.parts.map(p => `${p.label}) `).join('\n\n');
  // st is an attempt state; anything else (e.g. an index from Array.filter) means the current attempt S.
  const stOf = st => (st && typeof st === 'object' && st.saq ? st : S);
  const saqText = (it, st) => { const v = stOf(st).saq[it.id]; return typeof v === 'string' ? v : ''; };
  const saqFilled = (it, st) => saqText(it, st).replace(/^\s*\(?[a-f]\)\s*$/gim, '').trim().length > 0;
  // Self-marks are kept per part: S.self[id] = { a: 1, b: 2 }.
  function selfOf(it, st) {
    const o = stOf(st).self[it.id];
    if (!o || typeof o !== 'object') return { total: null, done: false };
    const vals = it.parts.map(p => o[p.label]);
    const any = vals.some(v => v != null);
    return { total: any ? vals.reduce((a, v) => a + (v || 0), 0) : null, done: vals.every(v => v != null) };
  }

  function scores(set, st) {
    const r = { mcq: 0, mcqT: 0, saq: 0, saqT: 0, saqMarked: 0, saqCount: 0, by: {} };
    for (const it of set.items) {
      const b = r.by[it.block] || (r.by[it.block] = { mcq: 0, mcqT: 0, saq: 0, saqT: 0, saqMarked: 0, saqCount: 0 });
      if (it.type === 'mcq') {
        r.mcqT++; b.mcqT++;
        if (st.answers[it.id] === it.answer) { r.mcq++; b.mcq++; }
      } else {
        r.saqT += it.marks; b.saqT += it.marks; r.saqCount++; b.saqCount++;
        const sv = selfOf(it, st);
        if (sv.total != null) { r.saq += sv.total; b.saq += sv.total; }
        if (sv.done) { r.saqMarked++; b.saqMarked++; }
      }
    }
    return r;
  }
  function recordHistory() {
    const sc = scores(SET, S);
    const e = elapsed(S.timer);
    const row = {
      id: S.id, setId: SET.id, title: SET.title, mode: S.mode, date: S.submittedAt || Date.now(),
      mcq: sc.mcq, mcqT: sc.mcqT, saq: sc.saq, saqT: sc.saqT, saqMarked: sc.saqMarked, saqCount: sc.saqCount,
      secs: Math.round(e), over: S.timer.kind === 'down' ? Math.max(0, Math.round(e - S.timer.total)) : 0,
    };
    const hist = store.get('history', []);
    const i = hist.findIndex(h => h.id === row.id && h.setId === row.setId && h.mode === row.mode);
    if (i >= 0) hist[i] = row; else hist.unshift(row);
    store.set('history', hist.slice(0, 200));
  }

  // ---------------------------------------------------------------- export (Markdown)
  function absImages(md) {
    const base = new URL('images/', location.href.split('#')[0]).href;
    return md.replace(/\]\(images\//g, '](' + base);
  }
  function exportMarkdown(set, what, st) {
    const L = [];
    const suffix = what === 'q' ? 'questions' : what === 'qa' ? 'questions and answers' : 'my attempt and feedback';
    L.push(`# ${set.title} · ${suffix}`, '', `_${SITE_TITLE} · ${set.desc} · exported ${today()}_`, '');
    if (what === 'attempt') {
      const sc = scores(set, st);
      const e = elapsed(st.timer);
      const over = st.timer.kind === 'down' ? e - st.timer.total : 0;
      L.push(`- **Mode:** ${st.mode === 'exam' ? 'exam' : 'practice'}${st.submittedAt ? ` · submitted ${dateTime(st.submittedAt)}` : ' · not submitted yet'}`);
      L.push(`- **MCQs:** ${sc.mcq}/${sc.mcqT} (${pct(sc.mcq, sc.mcqT)}%)`);
      if (sc.saqCount) L.push(`- **Short answers (self-marked):** ${sc.saq}/${sc.saqT} (${sc.saqMarked} of ${sc.saqCount} marked)`);
      L.push(`- **Time used:** ${clock(e)}${over > 0 ? ` (${clock(over)} over time)` : ''}`, '');
      L.push('| Block | MCQs | Short answers |', '|---|---|---|');
      for (const b of Object.keys(BLOCKS)) {
        const x = sc.by[b];
        if (x) L.push(`| ${blockName(b)} | ${x.mcq}/${x.mcqT} | ${x.saqCount ? `${x.saq}/${x.saqT}` : '–'} |`);
      }
      L.push('');
    }
    L.push('## Section A · Multiple-choice questions', '');
    mcqs(set).forEach((it, i) => {
      L.push(`### ${it.number || i + 1}. ${it.id} · ${blockName(it.block)}`, '', absImages(it.q_md), '');
      if (what === 'attempt') {
        const a = st.answers[it.id];
        L.push(`**Your answer:** ${a || '(none)'} ${a === it.answer ? '✅' : '❌'} · **Correct answer:** ${it.answer}${st.flags[it.id] ? ' · flagged' : ''}`, '');
      }
      if (what !== 'q') L.push(absImages(it.a_md), '');
    });
    const sq = saqs(set);
    if (sq.length) {
      L.push('## Section B · Short-answer questions', '', '_One clear point per mark. Label your parts a), b), c)… in the one box._', '');
      sq.forEach((it, i) => {
        L.push(`### ${it.number ? 'Question ' + it.number : 'S' + (i + 1)}. ${it.id} · ${blockName(it.block)}${it.meta ? ' · ' + it.meta : ''} (${it.marks} marks)`, '', absImages(it.q_md), '');
        if (what === 'attempt') {
          const text = saqText(it, st);
          L.push('**Your answer:**', '', saqFilled(it, st) ? text.trim().split('\n').map(x => x + '  ').join('\n') : '_(blank)_', '');
          const o = st.self[it.id] || {};
          const sv = selfOf(it, st);
          L.push(`**Self-mark:** ${it.parts.map(p => `${p.label}) ${o[p.label] ?? '–'}/${p.marks}`).join(' · ')} · **total ${sv.total ?? '–'}/${it.marks}**`, '');
        }
        if (what !== 'q') L.push('**Mark points and marking guide**', '', absImages(it.a_md), '');
      });
    }
    return L.join('\n').replace(/\n{3,}/g, '\n\n');
  }
  function doExport(setId, what) {
    const set = SETS[setId];
    if (!set) return;
    let st = null;
    if (what === 'attempt') {
      st = S && S.setId === setId ? S : null;
      if (!st) { toast('Open an attempt first.'); return; }
    }
    const name = `${slug(set.title)}-${what === 'q' ? 'questions' : what === 'qa' ? 'questions-and-answers' : 'my-attempt'}.md`;
    download(name, exportMarkdown(set, what, st));
    toast(`Downloaded ${name}`);
  }
  function exportMenu(setId, withAttempt) {
    return `<details class="dropdown"><summary class="btn btn-sm">Export ▾</summary><div class="dropdown-menu">
      <div class="dropdown-header">Download as Markdown (.md)</div>
      <button class="dropdown-item" data-act="export" data-set="${setId}" data-what="q">Questions only</button>
      <button class="dropdown-item" data-act="export" data-set="${setId}" data-what="qa">Questions + answers</button>
      ${withAttempt ? `<button class="dropdown-item" data-act="export" data-set="${setId}" data-what="attempt">My attempt + feedback</button>` : ''}
      <div class="dropdown-divider"></div>
      <div class="dropdown-header">Print, or save as PDF</div>
      <a class="dropdown-item" href="#/print/${setId}/q">Questions only</a>
      <a class="dropdown-item" href="#/print/${setId}/qa">Questions + answers</a>
    </div></details>`;
  }

  // ---------------------------------------------------------------- home
  function renderHome() {
    timerSlot.innerHTML = '';
    const mocks = D.sets.filter(s => s.kind === 'mock');
    const banks = D.sets.filter(s => s.kind === 'bank');
    const nMcq = D.sets.reduce((a, s) => a + mcqs(s).length, 0);
    const nSaq = D.sets.reduce((a, s) => a + saqs(s).length, 0);
    app.innerHTML = `<div class="stack">
      <div class="hero">
        <h1>Neuroscience exam practice</h1>
        <p class="muted">${nMcq} MCQs and ${nSaq} short answers: two full mock exams, a short-answer mock and ${banks.length} topic banks. Every option has feedback, and every short answer has mark points with course citations.</p>
      </div>
      <div class="flash flash-info small">
        <strong>Exam mode:</strong> timed, with feedback after you submit. <strong>Practice mode:</strong> check each answer as you go.
        Each short answer has <strong>one box</strong>, as in Respondus: keep the a), b), c) labels and write one point per line. The meter counts your points in each part against its marks. Spellcheck is off, as in the real exam.
        Keys: <span class="kbd">A</span>–<span class="kbd">E</span> choose · <span class="kbd">←</span> <span class="kbd">→</span> move · <span class="kbd">F</span> flag · <span class="kbd">Enter</span> check.
      </div>
      ${setsBox('Mock exams', 'Mocks 1 and 2 match the real paper: 30 MCQs + 9 short answers (70 marks) in 135 minutes. Mock 3 is short answers only, with integrative cases.', mocks)}
      ${setsBox('Topic banks', 'Separate from the mocks, so you can drill one week at a time. Week 10 (MS and Parkinson\'s) appears inside other weeks\' questions.', banks)}
      ${historyBox()}
      <p class="muted small">Question data built ${esc(D.built)}.</p>
    </div>`;
  }
  function setsBox(title, note, sets) {
    return `<div class="Box"><div class="Box-header"><h2 class="h3">${esc(title)}</h2><div class="muted small">${esc(note)}</div></div>${sets.map(setRow).join('')}</div>`;
  }
  function setRow(set) {
    const tag = mode => {
      const s = loadState(set, mode);
      if (!s || !s.started) return '';
      const done = s.submitted;
      return `<a class="Label ${done ? 'success' : 'attention'}" href="#/${done ? 'results' : 'run'}/${set.id}/${mode}">${mode === 'exam' ? 'Exam' : 'Practice'}: ${done ? 'submitted' : 'in progress'}</a>`;
    };
    const primary = set.kind === 'mock' ? 'exam' : 'practice';
    return `<div class="Box-row set-row">
      <div class="grow"><a class="set-title" href="#/run/${set.id}/${primary}">${esc(set.title)}</a>
        <div class="muted small">${esc(set.desc)}</div></div>
      <div class="row">${tag('exam')}${tag('practice')}
        <a class="btn btn-sm ${primary === 'exam' ? 'btn-primary' : ''}" href="#/run/${set.id}/exam">Exam mode</a>
        <a class="btn btn-sm ${primary === 'practice' ? 'btn-primary' : ''}" href="#/run/${set.id}/practice">Practice</a>
        ${exportMenu(set.id, false)}
      </div></div>`;
  }
  function historyBox() {
    const hist = store.get('history', []);
    if (!hist.length) return '';
    const rows = hist.slice(0, 30).map(h => `<tr>
      <td>${esc(dateTime(h.date))}</td><td>${esc(h.title)}</td><td>${h.mode === 'exam' ? 'Exam' : 'Practice'}</td>
      <td class="num">${h.mcq}/${h.mcqT} (${pct(h.mcq, h.mcqT)}%)</td>
      <td class="num">${h.saqCount ? (h.saqMarked ? `${h.saq}/${h.saqT}` : 'not marked') : '–'}</td>
      <td class="num">${clock(h.secs)}${h.over ? ` <span style="color:var(--danger)">+${clock(h.over)}</span>` : ''}</td></tr>`).join('');
    return `<div class="Box"><div class="Box-header row between"><h2 class="h3">Your attempts</h2>
      <button class="btn btn-sm btn-danger" data-act="clear-history">Clear</button></div>
      <div style="overflow:auto"><table class="data"><thead><tr><th>Submitted</th><th>Set</th><th>Mode</th><th class="num">MCQs</th><th class="num">Short answers</th><th class="num">Time</th></tr></thead>
      <tbody>${rows}</tbody></table></div></div>`;
  }

  // ---------------------------------------------------------------- start screen
  function renderStart(set, mode) {
    timerSlot.innerHTML = '';
    const exam = mode === 'exam';
    app.innerHTML = `<div class="stack" style="max-width:760px">
      <div class="crumbs"><a href="#/">Home</a> / <strong>${esc(set.title)}</strong></div>
      <div class="Box">
        <div class="Box-header"><h2>${esc(set.title)}</h2><div class="muted">${exam ? 'Exam mode' : 'Practice mode'} · ${esc(set.desc)}</div></div>
        <div class="Box-body stack">
          <p>${exam
            ? `Answer everything, then submit. You then see your score by week${mcqs(set).length ? ', feedback on every MCQ option' : ''} and the mark points for every short answer. You self-mark each part: one mark per correct, case-relevant point.`
            : 'Check each MCQ as you go, and show the mark points for each short answer when you are ready. Your answers stay editable, so you can rewrite after seeing the mark points.'}</p>
          ${set.kind === 'mock' ? (mcqs(set).length
            ? `<div class="flash flash-warn small"><strong>Exam plan:</strong> 3 min scanning Section B → short answers, about 90 min (1.3 min per mark) → MCQs, about 32 min → 10 min to check. There is no perusal time. Never leave a part blank: partial marks count.</div>`
            : `<div class="flash flash-warn small"><strong>Plan:</strong> 9 integrative short answers, about 10 min each. On exam morning, do only the 3 from your weakest weeks (about 30 min).</div>`) : ''}
          <div class="Box" data-timer-form><div class="Box-header sm"><strong>Timer</strong></div>
            <div class="dropdown-form">${presetChoices(set, defaultPreset(set, mode))}</div></div>
          <div class="row"><button class="btn btn-primary" data-act="start" data-mode="${mode}">Start ${exam ? 'exam' : 'practice'}</button>
            <a class="btn" href="#/run/${set.id}/${exam ? 'practice' : 'exam'}">Switch to ${exam ? 'practice' : 'exam'} mode</a></div>
        </div>
      </div>
    </div>`;
  }

  // ---------------------------------------------------------------- runner
  function renderRun() {
    const exam = S.mode === 'exam';
    S.cur = Math.min(Math.max(0, S.cur || 0), SET.items.length - 1);
    app.innerHTML = `<div class="stack">
      <div class="row between">
        <div class="crumbs"><a href="#/">Home</a> / <strong>${esc(SET.title)}</strong>
          <span class="Label ${exam ? 'accent' : ''}">${exam ? 'Exam mode' : 'Practice mode'}</span>
          ${S.submitted ? '<span class="Label success">Submitted</span>' : ''}</div>
        <div class="row">
          ${S.submitted ? `<a class="btn btn-sm btn-primary" href="#/results/${SET.id}/${S.mode}">Results</a>` : ''}
          ${exportMenu(SET.id, true)}
          <button class="btn btn-sm btn-danger" data-act="reset">${S.submitted ? 'Try again' : 'Reset'}</button>
          ${S.submitted ? '' : `<button class="btn btn-sm btn-primary" data-act="submit">${exam ? 'Submit' : 'Finish'}</button>`}
        </div>
      </div>
      <div id="banner"></div>
      <div class="run-grid">
        <aside class="Box nav-panel" id="nav"></aside>
        <section id="qcard"></section>
      </div>
    </div>`;
    renderNav();
    renderCard();
    renderBanner();
    renderTimer();
  }

  function renderNav() {
    const el = document.getElementById('nav');
    if (!el) return;
    const reviewing = S.mode === 'practice' || S.submitted;
    const btn = (it, i, label) => {
      const c = ['navbtn'];
      if (i === S.cur) c.push('current');
      if (S.flags[it.id]) c.push('flagged');
      if (it.type === 'mcq') {
        const a = S.answers[it.id];
        if (isRevealed(it)) c.push(a === it.answer ? 'right' : 'wrong');
        else if (a) c.push('answered');
      } else if (saqFilled(it)) c.push('answered');
      return `<button class="${c.join(' ')}" data-act="go" data-i="${i}" title="${esc(it.id)}${S.flags[it.id] ? ' · flagged' : ''}">${label}</button>`;
    };
    let qn = 0, sn = 0;
    const qb = [], sb = [];
    SET.items.forEach((it, i) => { if (it.type === 'mcq') qb.push(btn(it, i, it.number || ++qn)); else { ++sn; sb.push(btn(it, i, it.number || 'S' + sn)); } });
    const answered = mcqs(SET).filter(i => S.answers[i.id]).length;
    const filled = saqs(SET).filter(saqFilled).length;
    if (navOpen == null) navOpen = !window.matchMedia('(max-width: 820px)').matches;
    el.innerHTML = `<details class="nav-details" ${navOpen ? 'open' : ''}>
      <summary class="Box-header sm row between nav-summary"><strong>Questions</strong>
        <span class="muted small">${answered}/${qb.length} MCQs${sb.length ? ` · ${filled}/${sb.length} short answers` : ''} ▾</span></summary>
      <div class="Box-header sm row between"><strong>Section A · MCQs</strong><span class="Counter">${answered}/${qb.length}</span></div>
      <div class="navgrid">${qb.join('')}</div>
      ${sb.length ? `<div class="Box-header sm row between" style="border-top:1px solid var(--border);border-radius:0"><strong>Section B · Short answers</strong><span class="Counter">${filled}/${sb.length}</span></div>
      <div class="navgrid">${sb.join('')}</div>` : ''}
      <div class="legend"><span><i class="a"></i>answered</span><span><i class="f"></i>flagged</span>${reviewing ? '<span><i class="r"></i>right</span><span><i class="w"></i>wrong</span>' : ''}</div>
      </details>`;
    el.querySelector('details').addEventListener('toggle', e => { navOpen = e.target.open; });
  }

  function position(it) {
    const list = it.type === 'mcq' ? mcqs(SET) : saqs(SET);
    const n = list.indexOf(it) + 1;
    return it.type === 'mcq' ? `Question ${it.number || n} · MCQ ${n} of ${list.length}` : `Question ${it.number || n} · short answer ${n} of ${list.length}`;
  }
  function cardHead(it) {
    const f = !!S.flags[it.id];
    return `<div class="Box-header qhead">
      <span class="qnum">${position(it)}</span>
      ${S.mode !== 'exam' || S.submitted ? `<span class="Label">${esc(blockName(it.block))}</span>` : ''}
      ${it.type === 'saq' ? `<span class="Label accent">${it.marks} marks</span>` : ''}
      ${it.meta && (S.mode !== 'exam' || S.submitted) ? `<span class="muted small">${esc(it.meta)}</span>` : ''}
      <span class="grow"></span>
      ${S.mode !== 'exam' || S.submitted ? `<span class="muted small mono">${esc(it.id)}</span>` : ''}
      <button class="btn btn-sm btn-icon ${f ? 'on' : ''}" data-act="flag" title="Flag for review (F)">${f ? '⚑ Flagged' : '⚐ Flag'}</button>
    </div>`;
  }
  function cardFoot() {
    const last = SET.items.length - 1;
    return `<div class="Box-footer qfoot">
      <button class="btn btn-sm" data-act="prev" ${S.cur === 0 ? 'disabled' : ''}>← Previous</button>
      <span class="grow"></span>
      <button class="btn btn-sm" data-act="next" ${S.cur === last ? 'disabled' : ''}>Next →</button>
    </div>`;
  }
  function optionsHtml(it, chosen, reveal, lock) {
    return it.options.map(o => {
      const c = ['opt'];
      if (reveal) { if (o.l === it.answer) c.push('correct'); else if (o.l === chosen) c.push('wrong'); }
      else if (o.l === chosen) c.push('selected');
      return `<button class="${c.join(' ')}" data-act="choose" data-l="${o.l}" ${lock ? 'disabled' : ''}><span class="opt-l">${o.l}</span><span>${o.html}</span></button>`;
    }).join('');
  }
  function verdict(it, chosen) {
    const ok = chosen === it.answer;
    const msg = ok ? `<strong>Correct.</strong> The answer is ${it.answer}.`
      : chosen ? `<strong>Incorrect.</strong> You chose ${chosen}; the answer is ${it.answer}.`
        : `<strong>Not answered.</strong> The answer is ${it.answer}.`;
    return `<div class="flash ${ok ? 'flash-success' : 'flash-error'}" style="margin-top:16px">${msg}</div>`;
  }
  function mcqCard(it) {
    const chosen = S.answers[it.id];
    const reveal = isRevealed(it);
    const lock = reveal || isLocked();
    let tail = '';
    if (reveal) tail = verdict(it, chosen) + `<div class="markdown" style="margin-top:12px">${it.a_html}</div>`;
    else if (S.mode === 'practice') {
      tail = `<div class="row" style="margin-top:16px"><button class="btn btn-sm btn-primary" data-act="check" ${chosen && !isLocked() ? '' : 'disabled'}>Check answer</button><span class="hint">or press Enter</span></div>`;
    }
    return `<div class="Box">${cardHead(it)}<div class="Box-body">
      <div class="markdown stem">${it.stem_html}</div>
      <div class="options">${optionsHtml(it, chosen, reveal, lock)}</div>${tail}</div>${cardFoot()}</div>`;
  }
  function stepper(it) {
    const o = S.self[it.id] && typeof S.self[it.id] === 'object' ? S.self[it.id] : {};
    const sv = selfOf(it, S);
    const parts = it.parts.map(p => {
      const v = o[p.label];
      return `<span class="stepper"><span class="small muted">${esc(p.label)})</span>
        <button class="btn btn-sm" data-act="self" data-id="${esc(it.id)}" data-part="${esc(p.label)}" data-d="-1" aria-label="One mark less for part ${esc(p.label)}">−</button>
        <span class="val" data-self-val="${esc(it.id)}:${esc(p.label)}">${v == null ? '–' : v} / ${p.marks}</span>
        <button class="btn btn-sm" data-act="self" data-id="${esc(it.id)}" data-part="${esc(p.label)}" data-d="1" aria-label="One mark more for part ${esc(p.label)}">+</button></span>`;
    }).join('');
    return `<div class="row" style="flex-wrap:wrap;gap:10px"><span class="small muted">Your marks:</span>${parts}
      <strong data-self-total="${esc(it.id)}">Total ${sv.total == null ? '–' : sv.total} / ${it.marks}</strong></div>`;
  }
  function modelBox(it) {
    return `<div class="model"><div class="Box-header sm"><strong>Mark points and marking guide</strong>
      <div class="muted small">One mark per correct, case-relevant point. Partial marks count.</div></div>
      <div class="Box-body markdown">${it.a_html}</div><div class="Box-footer">${stepper(it)}</div></div>`;
  }
  const partLabel = (it, p) => `<strong>${esc(p.label)})</strong> ${p.html} <span class="marks">(${esc(p.format || '')}) (${plural(p.marks, 'mark')})</span>`;
  function saqCard(it) {
    const stored = S.saq[it.id];
    const text = typeof stored === 'string' ? stored : saqTemplate(it);
    const lock = isLocked();
    const rows = Math.max(8, it.marks + 2 * it.parts.length + 2);
    const tail = isRevealed(it) ? modelBox(it)
      : S.mode === 'practice' ? '<div class="row" style="margin-top:16px"><button class="btn btn-sm btn-primary" data-act="reveal">Show mark points</button><span class="hint">Write your answer first</span></div>' : '';
    return `<div class="Box">${cardHead(it)}<div class="Box-body">
      <div class="markdown stem">${it.pre_html}</div>
      ${it.parts.map(p => `<div class="part-q">${partLabel(it, p)}</div>`).join('')}
      <div class="part"><textarea data-saq rows="${rows}" spellcheck="false" autocomplete="off" autocapitalize="off"
        placeholder="Label each part a), b), c)… One point per line, 20 words or fewer." ${lock ? 'readonly' : ''}>${esc(text)}</textarea>
      <div class="meter" data-meter>${meterHtml(text, it)}</div></div>
      ${tail}</div>${cardFoot()}</div>`;
  }
  function renderCard() {
    const el = document.getElementById('qcard');
    if (!el) return;
    const it = cur();
    el.innerHTML = it.type === 'mcq' ? mcqCard(it) : saqCard(it);
  }
  function renderBanner() {
    const el = document.getElementById('banner');
    if (!el || !S) return;
    const ph = phaseOf(S.timer);
    let html = '';
    if (!S.submitted && ph === 'perusal') {
      html = `<div class="flash flash-info row between"><span><strong>Perusal.</strong> Read the questions, short-answer cases first. Answering unlocks in <strong data-perusal-left>${clock(S.timer.perusal - elapsed(S.timer))}</strong>.</span>
        <button class="btn btn-sm" data-act="skip-perusal">Skip perusal</button></div>`;
    } else if (!S.submitted && ph === 'over') {
      html = `<div class="flash flash-error row between"><span><strong>Time's up.</strong> In the real exam your answers would be submitted now. You can carry on; the overtime is recorded.</span>
        <button class="btn btn-sm btn-primary" data-act="submit">${S.mode === 'exam' ? 'Submit now' : 'Finish now'}</button></div>`;
    }
    el.innerHTML = html;
  }
  function renderTimer() {
    if (!S) { timerSlot.innerHTML = ''; return; }
    const settings = S.submitted ? '' : `<details class="dropdown"><summary class="btn btn-sm btn-icon" title="Timer settings">⚙</summary>
      <div class="dropdown-menu" style="min-width:300px"><div class="dropdown-header">Restart the timer as…</div>
      <div class="dropdown-form" data-timer-form>${presetChoices(SET, S.timer.preset, S.timer.custom)}
      <div class="row" style="margin-top:8px"><button class="btn btn-sm btn-primary" data-act="tapply">Restart timer</button></div></div></div></details>`;
    timerSlot.innerHTML = `<div class="timer" id="timer" title="Timer">
      <span class="timer-phase" id="t-phase"></span><span class="timer-time" id="t-time"></span>
      ${S.submitted ? '' : '<button class="btn btn-sm btn-icon" data-act="tpause" id="t-pause" title="Pause or resume"></button>'}${settings}</div>`;
    tick();
  }
  function tick() {
    if (!S || !SET) return;
    const box = document.getElementById('timer');
    if (!box) return;
    const t = S.timer, e = elapsed(t), ph = phaseOf(t);
    let text, label, cls = '';
    if (S.submitted) { text = clock(e); label = 'Used'; }
    else if (t.kind === 'up') { text = clock(e); label = 'Elapsed'; }
    else if (ph === 'perusal') { text = clock(t.perusal - e); label = 'Perusal'; cls = 'perusal'; }
    else if (ph === 'writing') { const left = t.total - e; text = clock(left); label = 'Left'; cls = left <= 300 ? 'danger' : left <= 900 ? 'warn' : ''; }
    else { text = '+' + clock(e - t.total); label = 'Over'; cls = 'over'; }
    if (!S.submitted && !t.since) cls += ' paused';
    box.className = 'timer ' + cls;
    document.getElementById('t-time').textContent = text;
    document.getElementById('t-phase').textContent = !S.submitted && !t.since ? 'Paused' : label;
    const pb = document.getElementById('t-pause');
    if (pb) pb.textContent = t.since ? '⏸' : '▶';
    document.title = `${text} · ${SET.title}`;
    if (S.submitted) return;
    if (t.perusal && ph !== 'perusal' && !t.perusalDoneShown) {
      t.perusalDoneShown = true; save();
      toast('Perusal is over. You can answer now.');
      renderCard(); renderBanner();
    }
    if (ph === 'over' && !t.timeUpShown) {
      t.timeUpShown = true; save();
      toast("Time's up!", 6000);
      renderBanner();
    }
    if (ph === 'perusal') {
      const pl = document.querySelector('[data-perusal-left]');
      if (pl) pl.textContent = clock(t.perusal - e);
    }
  }

  // ---------------------------------------------------------------- results
  function bar(p) { return `<div class="bar ${p >= 70 ? '' : p >= 50 ? 'mid' : 'low'}"><span style="width:${p}%"></span></div>`; }
  function scoresHtml() {
    const sc = scores(SET, S);
    const e = elapsed(S.timer);
    const over = S.timer.kind === 'down' ? e - S.timer.total : 0;
    const total = sc.mcq + sc.saq, totalT = sc.mcqT + sc.saqT;
    const unmarked = sc.saqCount - sc.saqMarked;
    const weak = Object.keys(BLOCKS).filter(b => sc.by[b] && sc.by[b].mcqT)
      .map(b => ({ b, p: pct(sc.by[b].mcq, sc.by[b].mcqT) })).filter(x => x.p < 100).sort((x, y) => x.p - y.p).slice(0, 2);
    const rows = Object.keys(BLOCKS).filter(b => sc.by[b]).map(b => {
      const x = sc.by[b], p = pct(x.mcq, x.mcqT);
      return `<tr><td>${esc(blockName(b))}</td><td class="num">${x.mcqT ? `${x.mcq}/${x.mcqT}` : '–'}</td><td style="width:30%">${x.mcqT ? bar(p) : ''}</td>
        <td class="num">${x.saqCount ? (x.saqMarked ? `${x.saq}/${x.saqT}` : `?/${x.saqT}`) : '–'}</td></tr>`;
    }).join('');
    return `<div class="Box"><div class="score-grid">
        <div class="score"><div class="muted small">MCQs</div><div class="big">${sc.mcq}/${sc.mcqT}</div>${bar(pct(sc.mcq, sc.mcqT))}</div>
        ${sc.saqCount ? `<div class="score"><div class="muted small">Short answers (self-marked)</div><div class="big">${sc.saqMarked ? sc.saq : '–'}/${sc.saqT}</div>
          <div class="small ${unmarked ? '' : 'muted'}" style="${unmarked ? 'color:var(--attention)' : ''}">${unmarked ? `${unmarked} still to mark below` : 'all marked'}</div></div>` : ''}
        <div class="score"><div class="muted small">Total${unmarked ? ' so far' : ''}</div><div class="big">${total}/${totalT}</div>${bar(pct(total, totalT))}</div>
        <div class="score"><div class="muted small">Time used</div><div class="big">${clock(e)}</div>
          <div class="small ${over > 0 ? '' : 'muted'}" style="${over > 0 ? 'color:var(--danger)' : ''}">${over > 0 ? `${clock(over)} over time` : S.timer.kind === 'down' ? `of ${clock(S.timer.total)}` : 'stopwatch'}</div></div>
      </div></div>
      ${weak.length ? `<div class="flash flash-warn small"><strong>Revise first:</strong> ${weak.map(w => `${esc(blockName(w.b))} (${w.p}%)`).join(' · ')}. The matching topic bank is on the home page.</div>` : ''}
      <div class="Box"><div class="Box-header"><h3>Score by week</h3></div><div style="overflow:auto"><table class="data">
        <thead><tr><th>Block</th><th class="num">MCQs</th><th></th><th class="num">Short answers</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  function saqReview(it) {
    const text = saqText(it);
    const sv = selfOf(it, S);
    return `<details class="review" ${sv.done ? '' : 'open'}><summary><strong>${it.number ? 'Question ' + it.number : esc(it.id)}</strong> <span class="muted small">${esc(it.id)} · ${esc(blockName(it.block))} · ${esc(it.meta)}</span>
      <span class="Label ${sv.done ? 'success' : 'attention'}" data-self-label="${esc(it.id)}">${sv.total == null ? 'not marked' : `${sv.total}/${it.marks}`}</span></summary>
      <div class="Box-body"><div class="markdown">${it.pre_html}</div>
      ${it.parts.map(p => `<div class="part-q">${partLabel(it, p)}</div>`).join('')}
      <div class="part"><div class="your">${saqFilled(it) ? esc(text) : '<span class="muted">(blank)</span>'}</div>
      <div class="meter">${meterHtml(text, it)}</div></div>${modelBox(it)}</div></details>`;
  }
  let reviewFilter = 'all';
  function mcqReviewHtml() {
    const list = mcqs(SET).map((it, k) => ({ it, n: k + 1 })).filter(({ it }) => {
      const a = S.answers[it.id];
      if (reviewFilter === 'wrong') return a !== it.answer;
      if (reviewFilter === 'flagged') return !!S.flags[it.id];
      return true;
    });
    if (!list.length) return '<div class="Box-body muted">Nothing to show.</div>';
    return list.map(({ it, n }) => {
      const a = S.answers[it.id], ok = a === it.answer;
      return `<details class="review"><summary>${ok ? '✅' : a ? '❌' : '⬜'} <strong>Q${n}</strong>
        <span class="muted small">${esc(it.id)} · ${esc(blockName(it.block))}</span> · ${a ? `you chose ${a}` : 'not answered'}${ok ? '' : `, answer ${it.answer}`}
        ${S.flags[it.id] ? '<span class="Label attention">flagged</span>' : ''}</summary>
        <div class="Box-body"><div class="markdown stem">${it.stem_html}</div>
        <div class="options">${optionsHtml(it, a, true, true)}</div>
        <div class="markdown" style="margin-top:12px">${it.a_html}</div></div></details>`;
    }).join('');
  }
  function renderResults() {
    timerSlot.innerHTML = '';
    document.title = `Results · ${SET.title}`;
    const sq = saqs(SET);
    const tabs = [['all', 'All'], ['wrong', 'Incorrect'], ['flagged', 'Flagged']]
      .map(([k, l]) => `<button class="tab ${reviewFilter === k ? 'on' : ''}" data-act="filter" data-f="${k}">${l}</button>`).join('');
    app.innerHTML = `<div class="stack">
      <div class="row between">
        <div class="crumbs"><a href="#/">Home</a> / <a href="#/run/${SET.id}/${S.mode}">${esc(SET.title)}</a> / <strong>Results</strong>
          <span class="Label">${S.mode === 'exam' ? 'Exam mode' : 'Practice mode'}</span></div>
        <div class="row">${exportMenu(SET.id, true)}
          <button class="btn btn-sm" data-act="print">Print</button>
          <a class="btn btn-sm" href="#/run/${SET.id}/${S.mode}">Review question by question</a>
          <button class="btn btn-sm btn-danger" data-act="reset">Try again</button></div>
      </div>
      <div id="res-scores" class="stack">${scoresHtml()}</div>
      ${sq.length ? `<div class="Box"><div class="Box-header"><h3>Mark your short answers</h3>
        <div class="muted small">Compare your points with the mark points, part by part, and set each part's mark. One mark per correct, case-relevant point; partial marks count. Watch the flags in the guide: wrong side, eye vs field, no procedure, memory vs perception.</div></div>
        ${sq.map(saqReview).join('')}</div>` : ''}
      <div class="Box"><div class="Box-header row between"><h3>MCQ review</h3><div class="tabs">${tabs}</div></div>
        <div id="mcq-review">${mcqReviewHtml()}</div></div>
    </div>`;
  }

  // ---------------------------------------------------------------- print view
  function renderPrint(set, what) {
    timerSlot.innerHTML = '';
    const withA = what === 'qa';
    document.title = `${set.title} · print`;
    const mc = mcqs(set).map((it, k) => `<div class="Box print-item">
      <div class="Box-header sm"><strong>${it.number || k + 1}.</strong> <span class="muted small">${esc(it.id)} · ${esc(blockName(it.block))}</span></div>
      <div class="Box-body"><div class="markdown">${it.stem_html}${it.options.map(o => `<p><strong>${o.l}.</strong> ${o.html}</p>`).join('')}</div>
      ${withA ? `<div class="model"><div class="Box-header sm"><strong>Answer: ${it.answer}</strong></div><div class="Box-body markdown">${it.a_html}</div></div>` : ''}</div></div>`).join('');
    const sq = saqs(set).map((it, k) => `<div class="Box print-item">
      <div class="Box-header sm"><strong>${it.number ? 'Question ' + it.number : 'S' + (k + 1)}.</strong> <span class="muted small">${esc(it.id)} · ${esc(blockName(it.block))} · ${esc(it.meta)} · ${it.marks} marks</span></div>
      <div class="Box-body"><div class="markdown">${it.pre_html}</div>
      ${it.parts.map(p => (p.html ? `<p class="part-q">${partLabel(it, p)}</p>` : '')).join('')}
      ${it.post_html ? `<div class="markdown muted small">${it.post_html}</div>` : ''}
      ${withA ? `<div class="model"><div class="Box-header sm"><strong>Mark points and marking guide</strong></div><div class="Box-body markdown">${it.a_html}</div></div>` : ''}</div></div>`).join('');
    app.innerHTML = `<div class="stack">
      <div class="row between no-print">
        <div class="crumbs"><a href="#/">Home</a> / <strong>${esc(set.title)}</strong> / Print</div>
        <div class="row"><a class="btn btn-sm" href="#/print/${set.id}/${withA ? 'q' : 'qa'}">${withA ? 'Hide answers' : 'Show answers'}</a>
          <button class="btn btn-sm btn-primary" data-act="print">Print / save as PDF</button></div>
      </div>
      <div><h1>${esc(set.title)}${withA ? ' · questions and answers' : ''}</h1><p class="muted">${esc(set.desc)}</p></div>
      <h2>Section A · Multiple-choice questions</h2>${mc}
      ${sq ? `<h2>Section B · Short-answer questions</h2><p class="muted">One clear point per mark. Label your parts a), b), c)… and keep each point to 20 words or fewer.</p>${sq}` : ''}
    </div>`;
  }

  // ---------------------------------------------------------------- actions
  function afterMove() {
    save();
    renderCard();
    renderNav();
    const card = document.getElementById('qcard');
    if (card) {
      const top = card.getBoundingClientRect().top + window.scrollY - 70;
      if (window.scrollY > top) window.scrollTo({ top });
    }
  }
  function move(d) {
    const n = S.cur + d;
    if (n < 0 || n >= SET.items.length) return;
    S.cur = n;
    afterMove();
  }
  function choose(l) {
    const it = cur();
    if (it.type !== 'mcq' || isRevealed(it)) return;
    if (isLocked()) { toast('Perusal: you can answer when it ends.'); return; }
    S.answers[it.id] = l;
    save(); renderCard(); renderNav();
  }
  function check() {
    const it = cur();
    if (it.type !== 'mcq' || S.mode !== 'practice' || isRevealed(it)) return;
    if (!S.answers[it.id]) { toast('Choose an option first.'); return; }
    S.checked[it.id] = true;
    save(); renderCard(); renderNav();
  }
  function toggleFlag() {
    const it = cur();
    if (S.flags[it.id]) delete S.flags[it.id]; else S.flags[it.id] = true;
    save(); renderCard(); renderNav();
  }
  function selfMark(id, part, d) {
    const it = SET.items.find(i => i.id === id);
    if (!it) return;
    const p = it.parts.find(x => x.label === part);
    if (!p) return;
    if (!S.self[id] || typeof S.self[id] !== 'object') S.self[id] = {};
    const v = S.self[id][part];
    const nv = Math.max(0, Math.min(p.marks, v == null ? (d > 0 ? 1 : 0) : v + d));
    S.self[id][part] = nv;
    save();
    if (S.submitted) recordHistory();
    const sv = selfOf(it, S);
    document.querySelectorAll(`[data-self-val="${id}:${part}"]`).forEach(x => { x.textContent = `${nv} / ${p.marks}`; });
    document.querySelectorAll(`[data-self-total="${id}"]`).forEach(x => { x.textContent = `Total ${sv.total} / ${it.marks}`; });
    document.querySelectorAll(`[data-self-label="${id}"]`).forEach(x => { x.textContent = `${sv.total}/${it.marks}`; x.className = 'Label ' + (sv.done ? 'success' : 'attention'); });
    const sc = document.getElementById('res-scores');
    if (sc) sc.innerHTML = scoresHtml();
  }
  function blankSummary() {
    const q = mcqs(SET).filter(i => !S.answers[i.id]).length;
    const s = saqs(SET).filter(i => !saqFilled(i)).length;
    const bits = [];
    if (q) bits.push(plural(q, 'MCQ'));
    if (s) bits.push(plural(s, 'short answer'));
    return bits.length ? `Submit with ${bits.join(' and ')} blank?` : 'Click again to submit';
  }
  function submit() {
    pauseTimer(S.timer);
    S.submitted = true;
    S.submittedAt = Date.now();
    save(true);
    recordHistory();
    location.hash = `#/results/${SET.id}/${S.mode}`;
  }
  function reset() {
    clearTimeout(saveTimer);
    store.del(stateKey(SET.id, S.mode));
    const mode = S.mode;
    S = null;
    if (location.hash === `#/run/${SET.id}/${mode}`) route(); else location.hash = `#/run/${SET.id}/${mode}`;
  }

  function onClick(e) {
    const dd = e.target.closest('details.dropdown');
    closeDropdowns(dd);
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.dataset.act;
    switch (act) {
      case 'go': S.cur = Number(el.dataset.i); afterMove(); break;
      case 'prev': move(-1); break;
      case 'next': move(1); break;
      case 'choose': choose(el.dataset.l); break;
      case 'check': check(); break;
      case 'reveal': S.revealed[cur().id] = true; save(); renderCard(); renderNav(); break;
      case 'flag': toggleFlag(); break;
      case 'self': selfMark(el.dataset.id, el.dataset.part, Number(el.dataset.d)); break;
      case 'submit': confirmThen(el, S.mode === 'exam' ? blankSummary() : 'Click again to finish', submit); break;
      case 'reset': confirmThen(el, 'Click again: this clears your answers', reset); break;
      case 'start': {
        const form = app.querySelector('[data-timer-form]');
        const p = readPreset(form);
        S = freshState(SET, el.dataset.mode, p.id, p.mins);
        S.timer.since = Date.now();
        save(true);
        renderRun();
        break;
      }
      case 'tpause':
        if (S.timer.since) pauseTimer(S.timer); else resumeTimer(S.timer);
        save(); tick(); break;
      case 'tapply': {
        const p = readPreset(el.closest('[data-timer-form]'));
        S.timer = makeTimer(SET, p.id, p.mins);
        S.timer.since = Date.now();
        save(); renderTimer(); renderBanner(); renderCard();
        toast('Timer restarted.');
        break;
      }
      case 'skip-perusal': {
        const t = S.timer;
        const left = t.perusal - elapsed(t);
        if (left > 0) t.elapsed += left;
        save(); tick(); renderBanner(); renderCard();
        break;
      }
      case 'export': doExport(el.dataset.set, el.dataset.what); closeDropdowns(); break;
      case 'print': window.print(); break;
      case 'filter': {
        reviewFilter = el.dataset.f;
        document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.f === reviewFilter));
        document.getElementById('mcq-review').innerHTML = mcqReviewHtml();
        break;
      }
      case 'clear-history': confirmThen(el, 'Click again to clear', () => { store.del('history'); renderHome(); }); break;
      default: break;
    }
  }
  document.addEventListener('click', onClick);

  app.addEventListener('input', e => {
    const ta = e.target.closest('textarea[data-saq]');
    if (!ta || !S || S.submitted) return;
    const it = cur();
    S.saq[it.id] = ta.value;
    save();
    const m = app.querySelector('[data-meter]');
    if (m) m.innerHTML = meterHtml(ta.value, it);
    renderNav();
  });

  document.addEventListener('keydown', e => {
    if (!S || !SET || !document.getElementById('qcard')) return;
    if (e.target.closest('textarea, input, select, summary') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Enter' && e.target.closest('button, a')) return;
    if (k === 'ArrowRight') { move(1); e.preventDefault(); }
    else if (k === 'ArrowLeft') { move(-1); e.preventDefault(); }
    else if (/^[a-eA-E1-5]$/.test(k) && cur().type === 'mcq') choose(/\d/.test(k) ? 'ABCDE'[Number(k) - 1] : k.toUpperCase());
    else if (k === 'f' || k === 'F') toggleFlag();
    else if (k === 'Enter' && S.mode === 'practice' && cur().type === 'mcq') { check(); e.preventDefault(); }
  });

  // Open every collapsed review item while printing, then restore.
  let closedForPrint = [];
  window.addEventListener('beforeprint', () => {
    closedForPrint = [...document.querySelectorAll('details.review:not([open])')];
    closedForPrint.forEach(d => { d.open = true; });
  });
  window.addEventListener('afterprint', () => { closedForPrint.forEach(d => { d.open = false; }); closedForPrint = []; });
  window.addEventListener('beforeunload', () => save(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });

  // ---------------------------------------------------------------- routing
  function route() {
    if (S) {
      // A practice stopwatch pauses while you're away from the questions; an exam timer keeps running.
      if (S.mode === 'practice' && !S.submitted && S.timer.since) { pauseTimer(S.timer); S.timer.autoPaused = true; }
      save(true);
    }
    S = null; SET = null; navOpen = null;
    document.title = SITE_TITLE;
    closeDropdowns();
    const [view, setId, arg] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    const set = SETS[setId];
    const mode = arg === 'exam' || arg === 'practice' ? arg : null;
    if (view === 'run' && set && mode) {
      SET = set;
      S = loadState(set, mode);
      if (!S || !S.started) { S = null; renderStart(set, mode); }
      else {
        if (S.timer.autoPaused) { delete S.timer.autoPaused; if (!S.submitted) resumeTimer(S.timer); }
        renderRun();
      }
    } else if (view === 'results' && set && mode) {
      SET = set;
      S = loadState(set, mode);
      if (!S || !S.submitted) { S = null; location.hash = `#/run/${set.id}/${mode}`; return; }
      renderResults();
    } else if (view === 'print' && set) {
      renderPrint(set, arg === 'qa' ? 'qa' : 'q');
    } else {
      renderHome();
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  setInterval(tick, 1000);
  route();
})();
