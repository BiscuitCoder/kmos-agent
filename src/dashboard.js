// Panel rendering and SVG animations adapted from https://skillsui.app/previews/jarvis.html
export function startDashboard(goPage) {
  const events = new AbortController();
  const intervals = new Set();
  const timeouts = new Set();
  function listen(target, type, handler) {
    target.addEventListener(type, handler, { signal: events.signal });
  }
  function setInterval(fn, ms) {
    const id = window.setInterval(fn, ms);
    intervals.add(id);
    return id;
  }
  function setTimeout(fn, ms) {
    const id = window.setTimeout(() => {
      timeouts.delete(id);
      fn();
    }, ms);
    timeouts.add(id);
    return id;
  }

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const tod = n => String(n).padStart(2, '0'); // time-of-day digits only (06:00), never counts
  const ease = p => 1 - Math.pow(1 - p, 3);
  // Elements marked data-bump get a little elastic pop whenever their text changes.
  const setText = (el, v) => { if (el.textContent !== v) { const had = el.textContent.trim() !== ''; el.textContent = v; if (had && el.dataset && 'bump' in el.dataset) pop(el); } };
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let UID = 0; const uid = () => 'u' + (UID++);

  const C = { sig: 'var(--signal)', hi: 'var(--signal-hi)', dim: 'var(--signal-dim)', line: 'var(--line)', grid: 'var(--grid)', text: 'var(--text)', muted: 'var(--muted)', sec: 'var(--second)', warn: 'var(--warn)', alert: 'var(--alert)' };
  const WARN35 = 'color-mix(in srgb,var(--warn) 35%,transparent)';
  const GLOW = 'drop-shadow(0 0 6px color-mix(in srgb,var(--signal) 60%,transparent))';

  // anime.js v4 for page staggers, card exits and count-ups. Everything still
  // renders in its final state if the import fails or motion is reduced.
  let A = null;
  if (!REDUCE) import('animejs').then(m => { A = m; }).catch(() => {});

  /* ---------------- Micro-animation helpers (anime.js v4) ----------------
     Every helper is a no-op when anime.js isn't loaded or motion is reduced,
     so the page always shows its final state. */
  const fx = (t, p) => { if (!A || REDUCE || !t || (Array.isArray(t) && !t.length)) return null; try { return A.animate(t, p); } catch (e) { return null; } };
  const stag = (ms, o) => A ? A.stagger(ms, o) : 0;
  // Elastic pop for a value that just changed.
  function pop(el) { return fx(el, { scale: [{ to: 1.22, duration: 110, ease: 'out(2)' }, { to: 1, duration: 560, ease: 'outElastic(1,.45)' }] }); }
  // Staggered entrance: hide first so nothing flashes, then rise in.
  function enter(els, o = {}) {
    els = (els || []).filter(Boolean);
    if (!A || REDUCE || !els.length) return;
    els.forEach(e => { e.style.opacity = 0; });
    const a = fx(els, { opacity: [0, 1], y: [o.y ?? 10, 0], x: [o.x ?? 0, 0], duration: o.d ?? 560, ease: 'outExpo', delay: stag(o.s ?? 40, { start: o.start ?? 0 }) });
    if (!a) els.forEach(e => { e.style.opacity = ''; });
  }
  // Decode text into place, terminal style.
  function scramble(el, text, chars = 'uppercase') {
    if (!el) return;
    if (!A || REDUCE || !A.scrambleText) { el.textContent = text; return; }
    A.animate(el, { innerHTML: A.scrambleText({ text, chars }), duration: 560, ease: 'linear' });
  }
  // Count a number element from 0 (or `from`) to its value.
  function countUp(el, to, f, from = 0, d = 900) {
    if (!el) return;
    if (!A || REDUCE) { el.textContent = f(to); return; }
    const o = { v: from };
    A.animate(o, { v: [from, to], duration: d, ease: 'outExpo', onUpdate: () => { el.textContent = f(o.v); } });
  }
  // Ring plus sparks at a screen point: the "approved" moment.
  function burst(x, y, color = 'var(--signal-hi)') {
    if (!A || REDUCE) return;
    const ring = document.createElement('span'); ring.className = 'burst'; ring.style.borderColor = color;
    Object.assign(ring.style, { left: x + 'px', top: y + 'px' });
    document.body.appendChild(ring);
    A.animate(ring, { scale: [0.2, 4.2], opacity: [1, 0], duration: 620, ease: 'out(3)', onComplete: () => ring.remove() });
    for (let i = 0; i < 10; i++) {
      const sp = document.createElement('span'); sp.className = 'spark'; sp.style.background = color;
      Object.assign(sp.style, { left: x + 'px', top: y + 'px' });
      document.body.appendChild(sp);
      const ang = (i / 10) * Math.PI * 2 + Math.random() * .4, dist = 26 + Math.random() * 26;
      A.animate(sp, { x: [0, Math.cos(ang) * dist], y: [0, Math.sin(ang) * dist], scale: [1, 0], opacity: [1, 0], duration: 560 + Math.random() * 200, ease: 'out(3)', onComplete: () => sp.remove() });
    }
  }
  const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  // Animates p 0→1 over dur ms on rAF, with a timer fallback so hidden tabs,
  // screenshots and print never get stuck on the initial (empty) state.
  function settle(dur, cb) {
    if (REDUCE) { cb(1); return () => {}; }
    let raf, done = false;
    const t0 = performance.now();
    const f = t => { const p = Math.min(1, (t - t0) / dur); cb(p); if (p < 1) raf = requestAnimationFrame(f); else done = true; };
    raf = requestAnimationFrame(f);
    const fb = setTimeout(() => { if (!done) { cancelAnimationFrame(raf); done = true; cb(1); } }, dur + 100);
    return () => { done = true; cancelAnimationFrame(raf); clearTimeout(fb); };
  }

  // Global 1s tick shared by every panel.
  let T = 0;
  const tickers = new Set();
  setInterval(() => { T++; tickers.forEach(f => f()); }, 1000);

  /* ---------------- Formatting ---------------- */
  const SIM0 = 11 * 3600 + 17 * 60 + 47;          // simulated "now" for schedules and countdowns
  const simNow = () => SIM0 + T;
  const hm = min => `${tod(Math.floor(min / 60) % 24)}:${tod(min % 60)}`;
  const inS = s => { s = Math.max(0, Math.round(s)); const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, x = s % 60;
    return d ? `in ${d}d ${h}h` : h ? `in ${h}h ${m}m` : m ? `in ${m}m ${x}s` : `in ${x}s`; };
  const ago = m => m < 1 ? 'just now' : m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
  const usd = v => '$' + v.toFixed(2);

  /* ---------------- Shared state ---------------- */
  const S = {
    agents: [
      { id: 'jarvis', name: 'JARVIS', role: 'Orchestrator', model: 'Claude Opus', state: 'working', task: "Planning today's queue", last: 1, ctx: 38, tin: '412K', tout: '61K', cost: 1.34, tasks: 9, tools: ['Delegate', 'Memory', 'Schedule', 'Read'],
        log: ['Read overnight log', '41 tasks closed, 2 blocked', 'Route SEO report to Quill', 'Route pricing scan to Scout', 'Hold Relay emails for approval', 'Draft morning brief', 'Brief ready'] },
      { id: 'forge', name: 'FORGE', role: 'Code', model: 'Claude Code', state: 'working', task: 'Fix login redirect loop', last: 2, ctx: 71, tin: '1.2M', tout: '188K', cost: 1.71, tasks: 7, tools: ['Read', 'Edit', 'Bash', 'Git'],
        log: ['Read src/auth/session.ts', 'Read src/middleware.ts', 'Found it: the redirect runs before the cookie is set', 'Edit 3 files', 'Run npm test', '212 passed, 0 failed', 'Push fix/login-redirect', 'Open pull request #131'] },
      { id: 'patch', name: 'PATCH', role: 'QA and tests', model: 'Codex', state: 'needs', task: 'Upgrade Next.js', last: 18, ctx: 44, tin: '318K', tout: '42K', cost: 0.52, tasks: 11, tools: ['Read', 'Bash', 'Test runner'],
        log: ['Run npm outdated', 'next 16.0.4 to 16.1.0 available', 'Read the upgrade guide', 'Plan: bump next and react together', 'Waiting: permission to run npm install next@latest'] },
      { id: 'scout', name: 'SCOUT', role: 'Research', model: 'Gemini', state: 'working', task: 'Scan 12 competitor pricing pages', last: 1, ctx: 52, tin: '540K', tout: '37K', cost: 0.48, tasks: 5, tools: ['Browser', 'Search', 'Memory'],
        log: ['Open 12 pricing pages', 'Compare against last week', '8 of 12 checked', 'Two plans changed price', 'Writing a summary for Jarvis'] },
      { id: 'quill', name: 'QUILL', role: 'Content', model: 'Claude Sonnet', state: 'working', task: 'Draft Thursday newsletter', last: 4, ctx: 29, tin: '164K', tout: '52K', cost: 0.31, tasks: 4, tools: ['Read', 'Write', 'Brand voice'],
        log: ['Pull last 4 newsletters for tone', 'Outline: 3 sections', 'Draft intro', '1,240 words so far', 'Cut the second joke. Jarvis insisted.'] },
      { id: 'relay', name: 'RELAY', role: 'Sales and inbox', model: 'Claude Sonnet', state: 'needs', task: 'Follow up with 14 leads', last: 11, ctx: 33, tin: '142K', tout: '48K', cost: 0.27, tasks: 6, tools: ['Gmail', 'CRM', 'Calendar'],
        log: ["Pull this week's leads from the CRM", '14 leads, 3 already replied', 'Draft 11 follow-ups', 'Match tone to each thread', 'Waiting: approval to send 11 emails'] },
      { id: 'ledger', name: 'LEDGER', role: 'Ops and finance', model: 'Codex', state: 'working', task: 'Watching uptime and spend', last: 6, ctx: 18, tin: '96K', tout: '12K', cost: 0.19, tasks: 3, tools: ['Stripe', 'Sheets', 'Uptime'],
        log: ['Uptime check: all 4 sites up', 'Spend check: under budget', 'Next: reconcile Stripe payouts at 15:00'] }
    ],
    approvals: [
      { id: 'a1', agent: 'patch', type: 'COMMAND', risk: 'MEDIUM', waited: 18, title: 'Run npm install next@latest', sub: 'Needed to finish the Next.js upgrade', kind: 'cmd', task: 't7',
        body: { cmd: 'npm install next@latest react@latest react-dom@latest', cwd: '~/apps/web', touches: 'package.json, package-lock.json' },
        why: 'Lockfile changes only. Patch runs the full test suite right after, and rolls back if anything breaks.', rule: 'npm install in ~/apps/web' },
      { id: 'a2', agent: 'forge', type: 'MERGE', risk: 'HIGH', waited: 9, title: 'Merge #128 auth refactor', sub: '+412 / −96 across 4 files', kind: 'merge', task: 't3',
        body: { branch: 'refactor/auth into main', checks: '212 tests passed', review: 'Reviewed by Patch', files: [['src/auth/session.ts', '+188 −41'], ['src/auth/cookies.ts', '+96 −12'], ['src/middleware.ts', '+44 −39'], ['tests/auth.spec.ts', '+84 −4']] },
        why: 'Every test passes and Patch signed off. I left your variable names alone. Mostly.', rule: 'Merges with passing checks' },
      { id: 'a3', agent: 'relay', type: 'SEND', risk: 'MEDIUM', waited: 11, title: 'Send 11 lead follow-ups', sub: "This week's demo calls, 3 already replied", kind: 'email', task: 't8',
        body: { to: '11 leads from this week', subject: 'Quick follow-up from Tuesday', text: 'Hi Dana, thanks again for the call on Tuesday. You mentioned onboarding was the sticking point, so I put together a short walkthrough. Want me to send a few times for a second call?' },
        why: 'Each draft matches the tone of its thread. Three leads who already replied are left out.', rule: 'Follow-up emails to existing leads' },
      { id: 'a4', agent: 'quill', type: 'PUBLISH', risk: 'LOW', waited: 6, title: 'Publish "Pricing page teardown"', sub: 'Blog post, 1,840 words', kind: 'publish', task: 't9',
        body: { where: 'Blog, then Thursday newsletter', words: '1,840', excerpt: 'We pulled apart 12 SaaS pricing pages to see what actually gets people to click the expensive plan. Spoiler: it is rarely the price.' },
        why: 'Scout checked every number. Brand voice check passed. One headline option was too clever, so I cut it.', rule: 'Publishing blog posts' },
      { id: 'a5', agent: 'ledger', type: 'SPEND', risk: 'MEDIUM', waited: 3, title: 'Top up API credits by $18', sub: 'Balance covers about 2 days', kind: 'spend',
        body: { amount: '$18.00', what: 'API credits', card: 'Team card', after: 'covers about 6 days' },
        why: 'Balance runs out Tuesday at the current pace. Spend is still under the monthly budget.', rule: 'Credit top-ups under $25' },
      { id: 'a6', agent: 'scout', type: 'BROWSER', risk: 'LOW', waited: 1, title: 'Open 3 new browser sessions', sub: 'For the competitor scan', kind: 'browser', task: 't5',
        body: { sites: ['pricing pages for 3 competitors', 'read only, no sign-in', 'closed when the scan ends'] },
        why: 'Read-only research. No accounts, no forms, no downloads.', rule: 'Read-only browsing' }
    ],
    decided: { ok: 23, no: 2 },
    tasks: [
      { id: 't1', col: 'queued', title: 'Weekly SEO report', agent: 'quill', meta: 'starts 17:00' },
      { id: 't2', col: 'queued', title: 'Reconcile Stripe payouts', agent: 'ledger', meta: 'starts 15:00' },
      { id: 't15', col: 'queued', title: 'Refresh onboarding emails', agent: 'quill', meta: 'after the newsletter' },
      { id: 't4', col: 'running', title: 'Fix login redirect loop', agent: 'forge', meta: 'fix/login-redirect', el: 23 },
      { id: 't5', col: 'running', title: 'Scan 12 competitor pricing pages', agent: 'scout', meta: '8 of 12 checked', el: 8 },
      { id: 't6', col: 'running', title: 'Draft Thursday newsletter', agent: 'quill', meta: '1,240 words', el: 14 },
      { id: 't7', col: 'running', title: 'Upgrade Next.js', agent: 'patch', meta: 'needs your OK to run npm install', el: 31, blocked: 'a1' },
      { id: 't8', col: 'running', title: 'Follow up with 14 leads', agent: 'relay', meta: '11 drafts waiting to send', el: 19, blocked: 'a3' },
      { id: 't3', col: 'review', title: 'Auth refactor', agent: 'forge', meta: '#128 +412 / −96', blocked: 'a2' },
      { id: 't9', col: 'review', title: 'Pricing page teardown', agent: 'quill', meta: 'draft ready', blocked: 'a4' },
      { id: 't10', col: 'review', title: 'Write tests for checkout', agent: 'patch', meta: '#127 with 18 tests' },
      { id: 't11', col: 'done', title: 'Nightly test run', agent: 'patch', meta: '212 passed, 1 flaky' },
      { id: 't12', col: 'done', title: 'Dependency audit', agent: 'patch', meta: 'PR #126 opened' },
      { id: 't13', col: 'done', title: 'Morning brief', agent: 'jarvis', meta: 'ready at 06:00' },
      { id: 't14', col: 'done', title: 'Inbox triage', agent: 'relay', meta: '38 sorted, 4 flagged' }
    ],
    rules: [['Read-only commands', 'auto'], ['Edits inside /src', 'auto'], ['Anything that sends email', 'ask'], ['Spend over $5', 'ask'], ['Merging to main', 'ask']],
    closed: 41,
    selAgent: 'forge',
    selApproval: 'a1'
  };
  const subs = new Set();
  const emit = () => subs.forEach(f => f());
  const ag = id => S.agents.find(a => a.id === id);
  const tk = id => S.tasks.find(t => t.id === id);
  const WORD = { working: 'WORKING', needs: 'NEEDS YOU', idle: 'IDLE', stuck: 'STUCK' };
  const stw = a => `<span class="st ${a.state}">${WORD[a.state]}</span>`;
  const workingN = () => S.agents.filter(a => a.state === 'working').length;
  const RISK = { LOW: 'ok-t', MEDIUM: 'warn-t', HIGH: 'alert-t' };

  function decide(id, ok, always) {
    const i = S.approvals.findIndex(a => a.id === id);
    if (i < 0) return;
    const a = S.approvals[i];
    S.approvals.splice(i, 1);
    ok ? S.decided.ok++ : S.decided.no++;
    const t = a.task && tk(a.task);
    if (t) {
      t.blocked = null;
      if (ok) {
        if (a.id === 'a1') t.meta = 'installing, tests next';
        if (a.id === 'a2') { t.col = 'done'; t.meta = 'merged into main'; S.closed++; }
        if (a.id === 'a3') t.meta = 'sending 11 emails';
        if (a.id === 'a4') { t.col = 'done'; t.meta = 'published'; S.closed++; }
        if (a.id === 'a6') t.meta = '3 sessions open';
      } else {
        t.meta = 'Denied. Back to planning.';
      }
    }
    if (always && a.rule) S.rules.unshift([a.rule, 'auto']);
    const agent = ag(a.agent);
    if (agent && agent.state === 'needs' && !S.approvals.some(x => x.agent === a.agent)) { agent.state = ok ? 'working' : 'idle'; agent.last = 0; }
    if (S.selApproval === id) S.selApproval = S.approvals[0] ? S.approvals[0].id : null;
    emit();
  }
  // Slide the approval's rows out (anime.js), then commit the decision.
  function decideFx(id, ok, always, src) {
    const els = $$(`[data-aid="${id}"]`).filter(e => e.offsetParent);
    if (src) { const [x, y] = center(src); burst(x, y, ok ? 'var(--signal-hi)' : 'var(--alert)'); }
    if (!A || REDUCE || !els.length) { decide(id, ok, always); return; }
    if (ok) A.animate(els, { opacity: [1, 0], x: [0, 56], scale: [1, .97], duration: 300, ease: 'in(2)' });
    else A.animate(els, { x: [0, -7, 7, -5, 4, -60], opacity: [1, 1, 1, 1, 1, 0], duration: 460, ease: 'inOut(2)' });
    setTimeout(() => { decide(id, ok, always); }, ok ? 310 : 470);
  }

  /* ---------------- Palette ---------------- */
  const PALS = [
    ['CYAN', 'Arc Cyan', { void: '#05080C', glass: '#0A1219', grid: '#0F1E28', line: '#1D3A48', signal: '#3FD8F0', 'signal-hi': '#A8F2FF', 'signal-dim': '#2A6F82', second: '#5FA8B8', text: '#CDEBF2', muted: '#6A8A95', warn: '#FFB547', alert: '#FF4D3D' }],
    ['BLUE', 'Deep Blue', { void: '#030B18', glass: '#06142A', grid: '#0B2140', line: '#163E70', signal: '#2E9BFF', 'signal-hi': '#8CCBFF', 'signal-dim': '#1D5A9E', second: '#4FC3F7', text: '#CFE4FA', muted: '#5F7FA3', warn: '#FFB547', alert: '#FF5A4F' }],
    ['EMBER', 'Ember Ops', { void: '#0A0E12', glass: '#10161C', grid: '#18212A', line: '#2A3540', signal: '#F0A060', 'signal-hi': '#FFD2A8', 'signal-dim': '#8A5A38', second: '#3BB3A6', text: '#EADBCB', muted: '#8C8073', warn: '#FFD166', alert: '#FF4D3D' }],
    ['ICE', 'Ice Mono', { void: '#07080A', glass: '#0E1013', grid: '#16191D', line: '#2A2E33', signal: '#D9E4EC', 'signal-hi': '#FFFFFF', 'signal-dim': '#6B7680', second: '#8F9AA3', text: '#E6EBEF', muted: '#7D858C', warn: '#FFB547', alert: '#FF3B30' }]
  ];
  let pal = 0;
  function setPal(i) {
    if (i === pal) return;
    pal = i;
    const v = PALS[i][2], root = document.documentElement;
    Object.keys(v).forEach(k => root.style.setProperty('--' + k, v[k]));
    $$('.pc').forEach(b => { const on = +b.dataset.i === i; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    [['#desk', '900px'], ['#mob', '2600px']].forEach(([s, h]) => {
      const w = document.createElement('div');
      w.className = 'wipe'; w.style.setProperty('--h', h);
      $(s).appendChild(w);
      setTimeout(() => w.remove(), 950);
    });
  }
  $$('[data-pal]').forEach(host => {
    host.innerHTML = PALS.map((p, i) => `<button type="button" class="pc${i === 0 ? ' on' : ''}" data-i="${i}" title="${p[1]}" aria-pressed="${i === 0}"><span class="sw" style="background:${p[2].signal}"></span>${p[0]}</button>`).join('');
  });
  $$('.pc').forEach(b => b.addEventListener('click', () => setPal(+b.dataset.i)));

  /* ---------------- Clock ---------------- */
  const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], MONS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function clock() {
    const n = new Date();
    $$('[data-clock]').forEach(el => setText(el, `${tod(n.getHours())}:${tod(n.getMinutes())}:${tod(n.getSeconds())}`));
    $$('[data-date]').forEach(el => setText(el, `${DAYS[n.getDay()]} ${n.getDate()} ${MONS[n.getMonth()]} ${n.getFullYear()}`));
  }
  clock(); setInterval(clock, 1000);

  /* ---------------- Live labels (greeting, pending counts) ---------------- */
  function syncLabels() {
    const n = S.approvals.length;
    $$('[data-pending]').forEach(el => setText(el, n ? String(n) : ''));
    $$('[data-greet]').forEach(el => {
      el.innerHTML = n
        ? `Six agents worked overnight. ${S.closed} tasks closed, <strong>${n} ${n === 1 ? 'needs' : 'need'} your OK.</strong>`
        : `Queue's clear. ${S.closed} tasks closed and nothing needs you right now.`;
    });
  }
  subs.add(syncLabels); syncLabels();

  /* ---------------- Panel bodies ---------------- */
  function cells(spans, pct, color, thr) {
    const f = Math.round(spans.length * pct / 100);
    spans.forEach((s, i) => { s.style.background = i < f ? (thr != null && i >= thr ? C.warn : color) : (i === thr ? WARN35 : C.grid); });
  }
  const meter = n => `<div class="meter">${'<span></span>'.repeat(n)}</div>`;
  const spans = el => [...el.children];

  const LIMITS = [
    ['CLAUDE', '5H WINDOW', 62, 2 * 3600 + 14 * 60, 24],
    ['CLAUDE', 'WEEKLY', 41, 3 * 86400 + 6 * 3600, 24],
    ['CODEX', 'WEEKLY', 31, 4 * 86400 + 2 * 3600, 24],
    ['GEMINI', 'DAILY', 8, 12 * 3600 + 42 * 60, 24]
  ];

  const SCHED = [
    [6 * 60, 'Morning brief', 'JARVIS', "Brief's ready. Three things matter, the rest can wait."],
    [9 * 60, 'Inbox triage', 'RELAY', '38 emails sorted, 4 flagged. One is your accountant, again.'],
    [12 * 60, 'Competitor scan', 'SCOUT', 'Scout checks 12 pricing pages. Last week two of them moved.'],
    [15 * 60, 'Stripe reconcile', 'LEDGER', 'Ledger matches payouts to invoices. Usually boring. Hopefully boring.'],
    [17 * 60, 'Weekly SEO report', 'QUILL', 'Rerouted to Quill, since Scout is busy. Draft lands by 17:30.'],
    [23 * 60, 'Nightly test run', 'PATCH', '212 tests last night. One flaky. I have given it a name.']
  ];

  const JOBS = [
    { name: 'Memory backup', agent: 'jarvis', cad: 'Every day 04:30', runs: [[270, 4]], res: 'OK' },
    { name: 'Morning brief', agent: 'jarvis', cad: 'Every day 06:00', runs: [[360, 6]], res: 'OK' },
    { name: 'Social post queue', agent: 'quill', cad: 'Weekdays 08:30', runs: [[510, 3]], res: 'FAILED', note: 'X rate limit hit. Retrying at 12:30.' },
    { name: 'Inbox triage', agent: 'relay', cad: 'Weekdays 09:00', runs: [[540, 12]], res: 'OK' },
    { name: 'Uptime check', agent: 'ledger', cad: 'Every 30 min', runs: Array.from({ length: 48 }, (_, i) => [i * 30, 2]), res: 'OK' },
    { name: 'Competitor scan', agent: 'scout', cad: 'Every day 12:00', runs: [[720, 25]], res: 'OK' },
    { name: 'Stripe reconcile', agent: 'ledger', cad: 'Every day 15:00', runs: [[900, 10]], res: 'OK' },
    { name: 'Weekly SEO report', agent: 'quill', cad: 'Every day 17:00', runs: [[1020, 15]], res: 'OK' },
    { name: 'Weekly review', agent: 'jarvis', cad: 'Sundays 20:00', runs: [[1200, 20]], res: 'SKIPPED', note: 'Skipped last week. You were on a plane.' },
    { name: 'Dependency audit', agent: 'patch', cad: 'Every day 02:00', runs: [[120, 9]], res: 'OK' },
    { name: 'Nightly test run', agent: 'patch', cad: 'Every day 23:00', runs: [[1380, 14]], res: 'OK' }
  ];
  const WORK = { forge: [[600, 77], [1405, 35]], scout: [[690, 40], [72, 25]], quill: [[640, 50]], relay: [[555, 30]], patch: [[620, 40]], jarvis: [[355, 15], [660, 30]] };
  const nextRun = job => {
    const now = simNow() / 60;
    const starts = job.runs.map(r => r[0]).sort((a, b) => a - b);
    const nx = starts.find(s => s > now);
    return ((nx != null ? nx : starts[0] + 1440) * 60) - simNow();
  };
  let selJob = 5;

  const DAYS14 = {
    claude: [2.1, 1.9, 2.6, 2.4, 2.2, 1.2, 1.0, 2.3, 2.8, 2.5, 2.2, 2.6, 2.0, 3.63],
    codex: [0.6, 0.5, 0.7, 0.8, 0.6, 0.3, 0.2, 0.5, 0.9, 0.7, 0.6, 0.7, 0.5, 0.71],
    gemini: [0.4, 0.3, 0.5, 0.4, 0.4, 0.2, 0.1, 0.3, 0.5, 0.4, 0.3, 0.4, 0.3, 0.48]
  };
  const dayTotal = i => DAYS14.claude[i] + DAYS14.codex[i] + DAYS14.gemini[i];

  const DEMO = { done: false };   // the Tasks command demo runs once, in whichever layout is visible
  /* Page switch hook so panels can link to other pages (set below). */


  const BODY = {
    /* ===== OVERVIEW ===== */
    limits(bd, st) {
      const L = LIMITS.filter((_, i) => i !== 1).slice(0, 3);
      bd.innerHTML = `<div class="col" style="gap:12px">${L.map(l => `<div class="col" style="gap:5px">
        <div style="display:flex;align-items:baseline;gap:8px">
          <span style="font:600 11px var(--chakra);letter-spacing:.14em;color:var(--text)">${l[0]}</span><span class="m10">${l[1]}</span>
          <span data-r="p" class="m11" style="margin-left:auto"></span><span data-r="r" class="m10 tab" style="min-width:86px;text-align:right"></span>
        </div>${meter(24)}</div>`).join('')}</div>`;
      const ps = $$('[data-r=p]', bd), rs = $$('[data-r=r]', bd), ms = $$('.meter', bd).map(spans);
      return { chip: 'OK', enter() { enter($$('.meter', bd).map(m => m.parentElement), { x: -10, y: 0, s: 80 }); }, render() {
        L.forEach((l, i) => {
          const v = Math.round(l[2] * st.e);
          setText(ps[i], v + '%'); ps[i].style.color = l[2] >= 60 ? C.warn : C.text;
          setText(rs[i], 'resets ' + inS(l[3] - T).slice(3));
          cells(ms[i], v, C.sig, 19);
        });
      } };
    },

    sched(bd) {
      const E = SCHED;
      bd.innerHTML = `<div class="col" style="gap:1px">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px">
          <span class="lbl">NEXT RUN</span><span class="tab" data-r="cd" style="font:500 12px var(--mono);color:var(--signal)"></span>
        </div>
        ${E.map(x => `<div class="row ev" data-int><span class="ev-t">${hm(x[0])}</span><span class="ev-n">${x[1]}</span><span class="ev-g">${x[2]}</span></div>`).join('')}
        <div data-r="note" style="margin-top:4px;font:400 12px/1.4 var(--saira);color:var(--second)"></div>
      </div>`;
      const rows = $$('.ev', bd), cd = $('[data-r=cd]', bd), note = $('[data-r=note]', bd);
      const nextIdx = () => { const now = simNow() / 60; const i = E.findIndex(x => x[0] > now); return i < 0 ? 0 : i; };
      let sel = nextIdx();
      const paint = anim => {
        const nx = nextIdx(), now = simNow() / 60;
        rows.forEach((r, i) => {
          r.classList.toggle('sel', i === sel);
          r.children[0].style.color = i === sel ? C.hi : i === nx ? C.sig : C.muted;
          r.children[1].style.color = E[i][0] < now ? C.muted : C.text;
        });
        if (anim) { scramble(note, '> ' + E[sel][3], 'lowercase'); pop(rows[sel].children[0]); } else note.textContent = '> ' + E[sel][3];
      };
      rows.forEach((r, i) => r.addEventListener('click', e => { e.stopPropagation(); sel = i; paint(true); }));
      paint();
      return { chip: 'ON TIME', enter() { enter(rows, { x: -8, y: 0, s: 45 }); }, render() {
        const nx = E[nextIdx()];
        setText(cd, `${nx[1]} ${inS(nx[0] * 60 - simNow())}`);
      } };
    },

    pulse(bd, st) {
      const seg = o => `M${o} 22 L${o + 40} 22 L${o + 46} 17 L${o + 52} 22 L${o + 70} 22 L${o + 74} 26 L${o + 80} 3 L${o + 86} 35 L${o + 91} 22 L${o + 110} 22 L${o + 118} 15 L${o + 128} 22 L${o + 200} 22`;
      const M = [['FORGE CONTEXT WINDOW', 71, 24, v => v + '%'], ['QUEUE DEPTH', 45, null, v => Math.round(v / 5) + ' tasks'], ['SUCCESS RATE', 96, null, v => v + '%']];
      bd.innerHTML = `<div class="col" style="gap:10px">
        <div style="display:flex;align-items:center;gap:12px">
          <div style="display:flex;align-items:baseline;gap:6px"><span class="n30 tab" data-r="tph">0</span><span class="lbl">TASKS / H</span></div>
          <div style="flex:1;min-width:0;height:34px;overflow:hidden">
            <svg viewBox="0 0 200 40" preserveAspectRatio="none" width="100%" height="100%" style="display:block"><g class="ecg"><path d="${seg(0) + seg(200)}" fill="none" stroke-width="1.2" vector-effect="non-scaling-stroke" style="stroke:var(--signal)"/></g></svg>
          </div>
        </div>
        ${M.map(m => `<div class="col" style="gap:4px">
          <div style="display:flex;justify-content:space-between;align-items:baseline"><span class="lbl">${m[0]}</span><span data-r="v" class="m11"></span></div>
          ${meter(30)}
        </div>`).join('')}
        <div class="gap m10" style="color:var(--second)"><span>RETRIES 2</span><span>AVG TASK 6M 40S</span><span>HANDOFFS 14</span></div>
      </div>`;
      const tph = $('[data-r=tph]', bd), vals = $$('[data-r=v]', bd), ms = $$('.meter', bd).map(spans);
      return { chip: 'CONTEXT WATCH', warn: true, enter() { enter(ms.map(m => m[0].parentElement.parentElement), { y: 8, s: 70 }); }, render() {
        tph.textContent = String(Math.round((18 + Math.sin(T * 0.5) * 1.2) * st.e));
        M.forEach(([, pct, thr, f], i) => {
          const v = Math.round(pct * st.e);
          vals[i].textContent = f(v); vals[i].style.color = thr != null ? C.warn : C.sig;
          cells(ms[i], v, C.sig, thr);
        });
      } };
    },

    spend(bd, st) {
      const rows = [['CLAUDE', 3.63], ['CODEX', 0.71], ['GEMINI', 0.48]];
      bd.innerHTML = `<div class="col" style="gap:8px">
        <div style="display:flex;align-items:baseline;gap:10px">
          <span class="n30 tab" data-r="px">$0.00</span>
          <span style="font:500 12px var(--mono);color:var(--warn)">+48% vs avg</span>
          <span class="lbl" style="margin-left:auto">TODAY</span>
        </div>
        <div data-r="sp" data-int style="position:relative;cursor:crosshair">
          <svg viewBox="0 0 200 60" preserveAspectRatio="none" style="width:100%;height:56px;display:block">
            <line x1="0" y1="59.5" x2="200" y2="59.5" stroke-width="1" vector-effect="non-scaling-stroke" style="stroke:var(--line)"/>
            <path data-r="ar" style="fill:color-mix(in srgb,var(--signal) 8%,transparent)"/>
            <path data-r="ln" fill="none" stroke-width="1.25" vector-effect="non-scaling-stroke" style="stroke:var(--signal)"/>
            <line data-r="cx" x1="0" x2="0" y1="0" y2="60" vector-effect="non-scaling-stroke" style="stroke:var(--signal-hi);stroke-width:1;opacity:0"/>
          </svg>
          <div class="tip" data-r="tip"></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">
          ${rows.map(([k, v]) => `<div class="kv"><span class="lbl">${k}</span><span style="font:500 13px var(--mono);color:var(--text)">${usd(v)}</span></div>`).join('')}
        </div>
      </div>`;
      const px = $('[data-r=px]', bd), sp = $('[data-r=sp]', bd), ar = $('[data-r=ar]', bd), ln = $('[data-r=ln]', bd), cx = $('[data-r=cx]', bd), tip = $('[data-r=tip]', bd);
      let hx = null, step = 0;
      bd.style.position = 'relative';
      // Cumulative spend since midnight, 48 samples up to now.
      const raw = Array.from({ length: 48 }, (_, i) => { const x = i / 47; return Math.pow(x, 1.6) + 0.04 * Math.sin(i * 0.9) * x; });
      const scale = 4.82 / raw[47];
      function render() {
        const st9 = Math.floor(T / 9), top = 4.82 + st9 * 0.02;
        if (st9 !== step) {
          step = st9;
          if (A && !REDUCE && bd.offsetParent) {
            const f = document.createElement('span'); f.className = 'floatv'; f.textContent = '+$0.02';
            const pb = px.parentElement;
            f.style.left = (px.offsetLeft + px.offsetWidth + 4) + 'px'; f.style.top = (pb.offsetTop - 6) + 'px';
            bd.appendChild(f);
            fx(f, { y: [6, -16], opacity: [0, 1, 1, 0], duration: 1500, ease: 'out(2)', onComplete: () => f.remove() });
            pop(px);
          }
        }
        const pts = raw.map((v, i) => Math.max(0, v * scale * (i === 47 ? top / 4.82 : 1)));
        const hi = top * 1.05;
        const line = 'M' + pts.map((v, i) => ((i / 47) * 200).toFixed(1) + ' ' + (58 - (v / hi) * 54).toFixed(1)).join(' L');
        ln.setAttribute('d', line);
        ar.setAttribute('d', line + ' L200 60 L0 60 Z');
        px.textContent = usd(top * st.e);
        if (hx == null) { cx.style.opacity = 0; tip.style.opacity = 0; return; }
        const idx = Math.round(hx * 47), x = (idx / 47 * 200).toFixed(1);
        cx.setAttribute('x1', x); cx.setAttribute('x2', x); cx.style.opacity = 1;
        tip.style.left = (idx / 47 * 100) + '%';
        tip.style.transform = `translateX(${idx > 30 ? 'calc(-100% - 6px)' : '6px'})`;
        const min = Math.round(idx / 47 * (SIM0 / 60));
        tip.textContent = `${idx === 47 ? 'NOW' : hm(min)}  ${usd(pts[idx])}`;
        tip.style.opacity = 1;
      }
      sp.addEventListener('mousemove', e => { const b = sp.getBoundingClientRect(); hx = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)); render(); });
      sp.addEventListener('mouseleave', () => { hx = null; render(); });
      return { chip: 'UNDER BUDGET', render, enter() {
        if (!A || REDUCE) return;
        fx(A.createDrawable(ln), { draw: ['0 0', '0 1'], duration: 1400, ease: 'inOut(3)' });
        fx(ar, { opacity: [0, 1], duration: 900, delay: 600 });
        enter($$('.kv', bd), { y: 8, s: 70, start: 300 });
      } };
    },

    roster(bd) {
      const prev = {};
      const paint = () => {
        const changed = S.agents.filter(a => prev[a.id] && prev[a.id] !== a.state);
        bd.innerHTML = `<div class="col">${S.agents.map(a => `<div class="row rs" data-int data-ag="${a.id}">
          <span class="m11">${a.name}</span><span class="ell" style="font:400 12.5px var(--saira);color:var(--second)">${a.role}</span>
          <span class="st ${a.state}" data-stw>${WORD[changed.includes(a) ? prev[a.id] : a.state]}</span><span class="m10 tab" style="text-align:right">${a.last < 1 ? 'now' : a.last + 'm'}</span></div>`).join('')}</div>`;
        changed.forEach(a => { const r = $(`[data-ag="${a.id}"]`, bd); scramble($('[data-stw]', r), WORD[a.state]); fx(r, { x: [10, 0], duration: 700, ease: 'outElastic(1,.6)' }); });
        S.agents.forEach(a => { prev[a.id] = a.state; });
        $$('.rs', bd).forEach(r => r.addEventListener('click', e => { e.stopPropagation(); S.selAgent = r.dataset.ag; emit(); goPage('agents'); }));
      };
      subs.add(paint); paint();
      return { chip: () => `${workingN()} / 7 WORKING`, enter() { enter($$('.rs', bd), { x: 10, y: 0, s: 45 }); }, render() {} };
    },

    activity(bd) {
      const P = [
        ['FORGE', 'Opened pull request #131: login redirect fix.'],
        ['PATCH', '212 tests passing. One flaky, and I have notes.'],
        ['SCOUT', "Two competitors raised prices. You didn't."],
        ['RELAY', 'Drafted 11 follow-ups. Waiting on you, sir.', 1],
        ['QUILL', 'Draft ready: Pricing page teardown.'],
        ['LEDGER', 'Payouts match invoices. Boring, as hoped.'],
        ['JARVIS', 'Rerouted the SEO report to Quill. Scout is busy.'],
        ['PATCH', 'Needs your OK to run npm install.', 1],
        ['FORGE', 'Refactor done. I left your variable names alone.'],
        ['SCOUT', 'Saved 3 sources to memory for later.'],
        ['RELAY', '4 replies came in overnight. 2 want a call.'],
        ['JARVIS', 'Spend is under budget. I checked twice.']
      ];
      bd.innerHTML = `<div class="col">${'<div class="row lg"><span class="lg-t tab"></span><span class="lg-c"></span><span class="lg-m"></span></div>'.repeat(7)}</div>`;
      const rowEls = $$('.lg', bd), rows = rowEls.map(r => [...r.children]);
      const t0 = Date.now();
      let lastNewest = null;
      const upd = () => {
        const el = (Date.now() - t0) / 1000, newest = 5 + Math.floor(el / 6), typed = REDUCE ? 999 : Math.floor((el % 6) * 45);
        if (lastNewest !== null && newest !== lastNewest && bd.offsetParent) {
          fx(rowEls[0], { x: [-14, 0], opacity: [.2, 1], duration: 650, ease: 'outExpo' });
          fx(rowEls.slice(1), { y: [-6, 0], duration: 450, ease: 'outExpo', delay: stag(25) });
          setTimeout(() => pop(rows[0][1]), 60);
        }
        lastNewest = newest;
        rows.forEach(([tm, cd, ms], j) => {
          const i = newest - j, m = P[((i % P.length) + P.length) % P.length], sec = 11 * 3600 + 2 * 60 + i * 37;
          setText(tm, `${tod(Math.floor(sec / 3600) % 24)}:${tod(Math.floor(sec / 60) % 60)}:${tod(sec % 60)}`);
          setText(cd, m[0]);
          cd.style.color = m[2] ? C.warn : C.sig;
          setText(ms, j === 0 && newest > 5 && typed < m[1].length ? m[1].slice(0, typed) + '_' : m[1]);
          ms.style.color = m[2] ? C.warn : j === 0 ? C.hi : C.text;
        });
      };
      upd(); setInterval(upd, 50);
      return { chip: 'LIVE', enter() { enter(rowEls, { y: 8, s: 50 }); }, render() {} };
    },

    /* ===== AGENTS ===== */
    agentlist(bd) {
      const paint = () => {
        bd.innerHTML = `<div class="col">${S.agents.map(a => `<div class="row al${a.id === S.selAgent ? ' sel' : ''}" data-int data-ag="${a.id}">
          <div style="display:flex;align-items:baseline;gap:10px"><span style="font:600 12px var(--chakra);letter-spacing:.16em;color:${a.id === S.selAgent ? C.hi : C.text}">${a.name}</span><span style="margin-left:auto">${stw(a)}</span></div>
          <div class="gap m10"><span>${a.role}</span><span style="color:var(--second)">${a.model}</span></div>
          <div class="ell" style="font:400 13px var(--saira);color:${a.state === 'needs' ? C.warn : C.text}">${a.task}</div>
        </div>`).join('')}
        <div class="gap m10" style="padding:12px 10px 0"><span class="ok-t">${workingN()} WORKING</span><span class="warn-t">${S.agents.filter(a => a.state === 'needs').length} NEED YOU</span><span>${S.agents.filter(a => a.state === 'idle').length} IDLE</span></div></div>`;
        $$('.al', bd).forEach(r => r.addEventListener('click', e => { e.stopPropagation(); S.selAgent = r.dataset.ag; emit(); }));
        if (lastSel && lastSel !== S.selAgent) { const r = $('.al.sel', bd); fx(r, { x: [-8, 0], duration: 600, ease: 'outElastic(1,.6)' }); }
        lastSel = S.selAgent;
      };
      let lastSel = null;
      subs.add(paint); paint();
      return { chip: '7 AGENTS', enter() { enter($$('.al', bd), { x: -10, y: 0, s: 50 }); }, render() {} };
    },

    agentdetail(bd, st, stack) {
      let lastSel = null;
      const meterFill = () => { const m = $('.meter', bd); if (m) cells(spans(m), ag(S.selAgent).ctx * st.e, C.sig, 28); };
      // New agent selected: decode the name, restack the stats, refill the context meter.
      const intro = () => {
        scramble($('[data-r=nm]', bd), ag(S.selAgent).name);
        enter($$('.kv', bd), { y: 8, s: 45 });
        fx($$('.tool', bd), { scale: [0, 1], opacity: [0, 1], duration: 520, ease: 'outBack(2)', delay: stag(55, { start: 220 }) });
        fx(st, { e: [0, 1], duration: 1000, ease: 'outExpo', onUpdate: meterFill });
      };
      const paint = () => {
        const a = ag(S.selAgent);
        bd.innerHTML = `<div class="col" style="gap:14px;height:100%">
          <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap">
            <span data-r="nm" style="font:500 30px/1 var(--chakra);letter-spacing:.06em;color:var(--signal-hi)">${a.name}</span>${stw(a)}
            <span class="m10" style="margin-left:auto">${a.role}</span><span class="m11" style="color:var(--second)">${a.model}</span>
          </div>
          <div class="kv"><span class="lbl">CURRENT TASK</span><span style="font:400 17px var(--saira);color:${a.state === 'needs' ? C.warn : C.text}">${a.task}</span></div>
          <div style="display:grid;grid-template-columns:${stack ? '1fr 1fr' : 'repeat(4,minmax(0,1fr))'};gap:12px">
            <div class="kv"><span class="lbl">TOKENS IN</span><span class="m11" style="font-size:14px">${a.tin}</span></div>
            <div class="kv"><span class="lbl">TOKENS OUT</span><span class="m11" style="font-size:14px">${a.tout}</span></div>
            <div class="kv"><span class="lbl">COST TODAY</span><span class="m11" style="font-size:14px">${usd(a.cost)}</span></div>
            <div class="kv"><span class="lbl">TASKS DONE</span><span class="m11" style="font-size:14px">${a.tasks}</span></div>
          </div>
          <div class="col" style="gap:5px">
            <div style="display:flex;justify-content:space-between"><span class="lbl">CONTEXT WINDOW</span><span class="m11" style="color:${a.ctx >= 70 ? C.warn : C.sig}">${a.ctx}%</span></div>
            ${meter(40)}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span class="lbl" style="margin-right:6px">TOOLS</span>${a.tools.map(t => `<span class="tool">${t}</span>`).join('')}
            ${a.state === 'needs' ? `<button class="btn go" type="button" data-rev style="margin-left:auto">REVIEW REQUEST</button>` : ''}</div>
        </div>`;
        cells(spans($('.meter', bd)), a.ctx * st.e, C.sig, 28);
        const rv = $('[data-rev]', bd);
        if (rv) rv.addEventListener('click', e => { e.stopPropagation(); const ap = S.approvals.find(x => x.agent === a.id); if (ap) S.selApproval = ap.id; emit(); goPage('approvals'); });
        if (lastSel && lastSel !== a.id) intro();
        lastSel = a.id;
      };
      subs.add(paint); paint();
      return { chip: () => ag(S.selAgent).name, enter: intro, render: meterFill };
    },

    transcript(bd) {
      let cur = null, shown = 0, typed = 0;
      bd.innerHTML = `<div class="col" data-r="log" style="gap:2px;font:400 12.5px/1.55 var(--mono)"></div>`;
      const box = $('[data-r=log]', bd);
      const draw = () => {
        const a = ag(S.selAgent);
        if (cur !== a.id) { const had = cur !== null; cur = a.id; shown = REDUCE ? a.log.length : 1; typed = 0; if (had) fx(box, { opacity: [0, 1], x: [-8, 0], duration: 420, ease: 'outExpo' }); }
        const lines = a.log.slice(0, shown);
        box.innerHTML = lines.map((l, i) => {
          const last = i === lines.length - 1, wait = l.startsWith('Waiting');
          const txt = last && shown <= a.log.length && typed < l.length && !REDUCE ? l.slice(0, typed) + '_' : l;
          const t = SIM0 - (a.log.length - i) * 47;
          return `<div style="display:grid;grid-template-columns:72px 14px minmax(0,1fr);gap:8px"><span class="mut-t">${hm(Math.floor(t / 60))}:${tod(t % 60)}</span><span style="color:var(--signal-dim)">&gt;</span><span style="color:${wait ? C.warn : last ? C.hi : C.text}">${txt.replace(/</g, '&lt;')}</span></div>`;
        }).join('') + (shown >= a.log.length && a.state !== 'needs' ? `<div style="display:grid;grid-template-columns:72px 14px minmax(0,1fr);gap:8px"><span></span><span style="color:var(--signal-dim)">&gt;</span><span style="color:var(--signal);animation:blink 1s steps(1) infinite">_</span></div>` : '');
      };
      const step = () => {
        const a = ag(S.selAgent);
        if (cur === a.id && shown <= a.log.length) {
          const l = a.log[shown - 1];
          if (l && typed < l.length) typed += 3;
          else if (shown < a.log.length) { shown++; typed = 0; }
        }
        draw();
      };
      subs.add(draw); draw();
      setInterval(step, 40);
      return { chip: () => ag(S.selAgent).state === 'needs' ? 'WAITING' : 'STREAMING', warn: () => ag(S.selAgent).state === 'needs', render() {} };
    },

    org(bd, st, stack) {
      const W = 300, kids = S.agents.filter(a => a.id !== 'jarvis');
      const pos = { jarvis: [W / 2, 30] };
      kids.forEach((a, i) => { const row = Math.floor(i / 3), c = i % 3; pos[a.id] = [50 + c * 100, 150 + row * 110]; });
      const paint = () => {
        const node = a => { const [x, y] = pos[a.id], on = a.id === S.selAgent, w = a.id === 'jarvis' ? 110 : 88;
          return `<g class="org-n" data-ag="${a.id}" data-int><rect x="${x - w / 2}" y="${y - 22}" width="${w}" height="44" style="fill:${on ? 'color-mix(in srgb,var(--signal) 14%,var(--glass))' : 'var(--void)'};stroke:${on ? C.hi : C.line}"/>
            <text x="${x}" y="${y - 3}" text-anchor="middle" style="fill:${on ? C.hi : C.text};font:600 10.5px var(--chakra);letter-spacing:.14em">${a.name}</text>
            <text x="${x}" y="${y + 12}" text-anchor="middle" style="fill:${a.state === 'needs' ? C.warn : a.state === 'working' ? C.sig : C.muted};font:500 8px var(--mono);letter-spacing:.08em">${WORD[a.state]}</text></g>`; };
        const [jx, jy] = pos.jarvis;
        // Row 1 drops straight down; row 2 runs down the gutters so no line crosses a box.
        const lines = kids.map(a => { const [x, y] = pos[a.id]; const my = jy + 52;
          const d = y < 200 ? `M${jx} ${jy + 22} V${my} H${x} V${y - 22}` : `M${jx} ${jy + 22} V${my} H${x <= 150 ? 100 : 200} V${y - 55} H${x} V${y - 22}`;
          return `<path class="org-l${a.id === S.selAgent ? ' hl' : ''}" data-l="${a.id}" d="${d}"/>`; }).join('');
        bd.innerHTML = `<svg viewBox="0 0 ${W} 300" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display:block;overflow:visible">${lines}${S.agents.map(node).join('')}
          <text x="${W / 2}" y="296" text-anchor="middle" style="fill:var(--muted);font:400 8.5px var(--mono);letter-spacing:.08em">JARVIS ROUTES WORK. SPECIALISTS DO IT.</text></svg>`;
        $$('.org-n', bd).forEach(g => {
          g.addEventListener('click', e => { e.stopPropagation(); S.selAgent = g.dataset.ag; emit(); });
          g.addEventListener('mouseenter', () => { const l = $(`[data-l="${g.dataset.ag}"]`, bd); if (l) l.classList.add('hl'); });
          g.addEventListener('mouseleave', () => { const l = $(`[data-l="${g.dataset.ag}"]`, bd); if (l && g.dataset.ag !== S.selAgent) l.classList.remove('hl'); });
        });
      };
      // A packet of work travels down a line (or back up, warn colored, when the agent needs you).
      const packet = (id, back) => {
        const svg = $('svg', bd), path = $(`[data-l="${id}"]`, bd);
        if (!A || REDUCE || !svg || !path || !bd.offsetParent) return;
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('r', 3.2); c.setAttribute('class', 'org-pk');
        c.style.fill = back ? 'var(--warn)' : 'var(--signal-hi)';
        svg.appendChild(c);
        A.animate(c, { ...A.createMotionPath(path), duration: 1150, ease: 'inOut(2)', reversed: !!back, onComplete: () => c.remove() });
      };
      let lastSel = S.selAgent;
      subs.add(() => { if (S.selAgent !== lastSel) { lastSel = S.selAgent; if (S.selAgent !== 'jarvis') setTimeout(() => packet(S.selAgent), 30); } });
      setInterval(() => { const pool = kids.filter(a => a.state !== 'idle'); const a = pool[Math.random() * pool.length | 0]; if (a) packet(a.id, a.state === 'needs'); }, 1300);
      subs.add(paint); paint();
      return { chip: '1 LEAD, 6 SPECIALISTS', enter() {
        if (!A || REDUCE) return;
        fx(A.createDrawable($$('.org-l', bd)), { draw: ['0 0', '0 1'], duration: 900, ease: 'inOut(2)', delay: stag(70, { start: 150 }) });
        enter($$('.org-n', bd), { y: 8, s: 60 });
      }, render() {} };
    },

    handoffs(bd) {
      const H = [['JARVIS', 'SCOUT', 'Competitor pricing scan', 3], ['JARVIS', 'FORGE', 'Fix login redirect loop', 24], ['FORGE', 'PATCH', 'Write tests for #128', 41], ['JARVIS', 'QUILL', 'Draft Thursday newsletter', 52], ['JARVIS', 'RELAY', "Follow up with this week's leads", 68], ['SCOUT', 'QUILL', 'Competitor notes for the teardown', 95]];
      bd.innerHTML = `<div class="col">${H.map(h => `<div class="hf">
        <div style="display:flex;gap:8px;align-items:baseline" class="m10"><span class="m11" style="color:var(--signal)">${h[0]}</span><span>to</span><span class="m11">${h[1]}</span><span style="margin-left:auto">${ago(h[3])}</span></div>
        <span class="s13 ell">${h[2]}</span></div>`).join('')}</div>`;
      return { chip: '14 TODAY', enter() { enter($$('.hf', bd), { x: 10, y: 0, s: 60 }); }, render() {} };
    },

    /* ===== APPROVALS ===== */
    queue(bd, st, stack) {
      const paint = () => {
        if (!S.approvals.length) { bd.innerHTML = `<div class="empty"><span style="font:600 11px var(--chakra);letter-spacing:.14em;color:var(--signal)">QUEUE CLEAR</span>Every request is handled. I'll ping you when the next one lands.</div>`; return; }
        const cols = stack ? 'grid-template-columns:minmax(0,1fr) auto' : '';
        bd.innerHTML = `<div class="col">
          ${stack ? '' : `<div class="qh lbl"><span>AGENT</span><span>TYPE</span><span>REQUEST</span><span>RISK</span><span style="text-align:right">WAITED</span></div>`}
          ${S.approvals.map(a => `<div class="row q${a.id === S.selApproval ? ' sel' : ''}" data-int data-aid="${a.id}" style="${cols}">
            ${stack ? '' : `<span class="m11">${ag(a.agent).name}</span><span><span class="tag">${a.type}</span></span>`}
            <div style="min-width:0"><div class="q-t ell">${stack ? ag(a.agent).name + ': ' : ''}${a.title}</div><div class="q-s ell">${a.sub}</div></div>
            ${stack ? `<span class="st ${RISK[a.risk]}">${a.risk}</span>` : `<span class="st ${RISK[a.risk]}">${a.risk}</span><span class="m10 tab" style="text-align:right">${a.waited}m</span>`}
          </div>`).join('')}
        </div>`;
        $$('.q', bd).forEach(r => r.addEventListener('click', e => { e.stopPropagation(); S.selApproval = r.dataset.aid; emit(); }));
        if (lastSel && lastSel !== S.selApproval) fx($('.q.sel', bd), { x: [-8, 0], duration: 600, ease: 'outElastic(1,.6)' });
        lastSel = S.selApproval;
      };
      let lastSel = null;
      subs.add(paint); paint();
      return { chip: () => S.approvals.length ? `${S.approvals.length} WAITING ON YOU` : 'CLEAR', warn: () => S.approvals.length > 0, enter() { enter($$('.q', bd), { x: -12, y: 0, s: 55 }); }, render() {} };
    },

    apdetail(bd) {
      const payload = a => {
        const b = a.body;
        if (a.kind === 'cmd') return `<pre class="code">$ ${b.cmd}</pre><div class="fl"><span class="mut-t">FOLDER</span><span>${b.cwd}</span></div><div class="fl"><span class="mut-t">TOUCHES</span><span>${b.touches}</span></div>`;
        if (a.kind === 'merge') return `<div class="fl"><span class="mut-t">BRANCH</span><span>${b.branch}</span></div><div class="fl"><span class="mut-t">CHECKS</span><span class="ok-t">${b.checks}</span></div><div class="fl"><span class="mut-t">REVIEW</span><span>${b.review}</span></div>
          ${b.files.map(f => `<div class="fl"><span>${f[0]}</span><span class="ok-t">${f[1]}</span></div>`).join('')}`;
        if (a.kind === 'email') return `<div class="fl"><span class="mut-t">TO</span><span>${b.to}</span></div><div class="fl"><span class="mut-t">SUBJECT</span><span>${b.subject}</span></div><p class="s13" style="margin:10px 0 0;padding:12px;background:var(--void);border:1px solid var(--line);color:var(--second)">${b.text}</p>`;
        if (a.kind === 'publish') return `<div class="fl"><span class="mut-t">WHERE</span><span>${b.where}</span></div><div class="fl"><span class="mut-t">LENGTH</span><span>${b.words} words</span></div><p class="s13" style="margin:10px 0 0;padding:12px;background:var(--void);border:1px solid var(--line);color:var(--second)">${b.excerpt}</p>`;
        if (a.kind === 'spend') return `<div class="fl"><span class="mut-t">AMOUNT</span><span class="warn-t">${b.amount}</span></div><div class="fl"><span class="mut-t">FOR</span><span>${b.what}</span></div><div class="fl"><span class="mut-t">PAID WITH</span><span>${b.card}</span></div><div class="fl"><span class="mut-t">AFTER</span><span>${b.after}</span></div>`;
        return b.sites.map(s => `<div class="fl"><span>${s}</span></div>`).join('');
      };
      let lastSel = null;
      const intro = () => {
        const a = S.approvals.find(x => x.id === S.selApproval); if (!a) return;
        scramble($('[data-r=tt]', bd), a.title, 'lowercase');
        const kids = [...$('.col', bd).children];
        enter(kids.slice(2), { y: 10, s: 60, start: 80 });
        fx($$('.btn.big', bd), { scale: [.85, 1], opacity: [0, 1], duration: 600, ease: 'outBack(2)', delay: stag(60, { start: 300 }) });
      };
      const paint = () => {
        const a = S.approvals.find(x => x.id === S.selApproval);
        if (!a) { bd.innerHTML = `<div class="empty">Pick a request to see exactly what the agent wants to do.</div>`; lastSel = null; return; }
        bd.innerHTML = `<div class="col" style="gap:12px;height:100%" data-aid="${a.id}">
          <div style="display:flex;gap:10px;align-items:baseline"><span class="tag">${a.type}</span><span class="m11">${ag(a.agent).name}</span><span class="st ${RISK[a.risk]}" style="margin-left:auto">${a.risk} RISK</span></div>
          <div data-r="tt" style="font:500 21px/1.2 var(--chakra);color:var(--text)">${a.title}</div>
          <div class="col">${payload(a)}</div>
          <div class="col" style="gap:4px;margin-top:2px"><span class="lbl" style="color:var(--signal)">JARVIS SAYS</span><span class="s13">${a.why}</span></div>
          <div style="display:flex;gap:8px;margin-top:auto">
            <button class="btn big go" type="button" data-ok>APPROVE</button><button class="btn big no" type="button" data-no>DENY</button>
            <button class="btn big" type="button" data-al style="margin-left:auto">ALWAYS ALLOW</button>
          </div>
        </div>`;
        $('[data-ok]', bd).addEventListener('click', e => { e.stopPropagation(); decideFx(a.id, true, false, e.currentTarget); });
        $('[data-no]', bd).addEventListener('click', e => { e.stopPropagation(); decideFx(a.id, false, false, e.currentTarget); });
        $('[data-al]', bd).addEventListener('click', e => { e.stopPropagation(); decideFx(a.id, true, true, e.currentTarget); });
        if (lastSel && lastSel !== a.id) intro();
        lastSel = a.id;
      };
      subs.add(paint); paint();
      return { chip: () => { const a = S.approvals.find(x => x.id === S.selApproval); return a ? `WAITED ${a.waited}M` : 'NONE SELECTED'; }, enter: intro, render() {} };
    },

    apstats(bd, st, stack) {
      const H = [0, 0, 1, 0, 0, 0, 2, 3, 2, 4, 3, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2];
      let prev = null;
      const paint = () => {
        const items = [['APPROVED TODAY', S.decided.ok, 'ok-t'], ['DENIED', S.decided.no, ''], ['AVG WAIT', '4m', ''], ['AUTO-APPROVED', 118, '']];
        bd.innerHTML = `<div style="display:flex;flex-direction:${stack ? 'column' : 'row'};gap:20px;height:100%">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px 20px;flex:${stack ? 'none' : '1.1 1 0'}">${items.map(i => `<div class="kv"><span class="lbl">${i[0]}</span><span class="n22 tab ${i[2]}">${i[1]}</span></div>`).join('')}</div>
          <div class="col" style="flex:1 1 0;gap:6px;min-width:0">
            <span class="lbl">DECISIONS BY HOUR</span>
            <div style="flex:1;display:flex;align-items:flex-end;gap:2px;min-height:40px">${H.map((v, i) => `<span class="hbar" style="flex:1;height:${8 + (i === 11 ? v + S.decided.ok + S.decided.no - 25 : v) * 16}%;max-height:100%;background:${i === 11 ? C.sig : v ? C.dim : C.grid}"></span>`).join('')}</div>
            <div style="display:flex;justify-content:space-between" class="m10"><span>00:00</span><span>12:00</span><span>23:00</span></div>
          </div>
        </div>`;
        const nums = $$('.n22', bd), cur = [S.decided.ok, S.decided.no];
        if (prev) cur.forEach((v, i) => { if (v !== prev[i]) { pop(nums[i]); fx($$('.hbar', bd)[11], { scaleY: [1.35, 1], duration: 700, ease: 'outElastic(1,.5)' }); } });
        prev = cur;
      };
      subs.add(paint); paint();
      return { chip: 'TODAY', enter() {
        fx($$('.hbar', bd), { scaleY: [0, 1], duration: 700, ease: 'outExpo', delay: stag(22, { start: 150 }) });
        enter($$('.kv', bd), { y: 8, s: 70 });
        $$('.n22', bd).forEach(n => { const v = parseFloat(n.textContent); if (!isNaN(v) && /^\d+$/.test(n.textContent)) countUp(n, v, x => String(Math.round(x))); });
      }, render() {} };
    },

    rules(bd) {
      let flip = -1, count = S.rules.length;
      const paint = () => {
        bd.innerHTML = `<div class="col">${S.rules.slice(0, 5).map((r, i) => `<div class="rule"><span class="s13 ell">${r[0]}</span><button class="tgl ${r[1]}" type="button" data-i="${i}">${(i === flip ? (r[1] === 'auto' ? 'ask' : 'auto') : r[1]).toUpperCase()}</button></div>`).join('')}</div>`;
        $$('.tgl', bd).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const r = S.rules[+b.dataset.i]; r[1] = r[1] === 'auto' ? 'ask' : 'auto'; flip = +b.dataset.i; emit(); }));
        if (flip >= 0) { const b = $$('.tgl', bd)[flip]; if (b) { scramble(b, S.rules[flip][1].toUpperCase()); pop(b); } flip = -1; }
        if (S.rules.length > count) { const r = $('.rule', bd); enter([r], { x: -20, y: 0, d: 700 }); fx(r, { backgroundColor: ['rgba(63,216,240,.18)', 'rgba(63,216,240,0)'], duration: 1600, ease: 'out(2)' }); }
        count = S.rules.length;
      };
      subs.add(paint); paint();
      return { chip: () => `${S.rules.filter(r => r[1] === 'auto').length} AUTO`, enter() { enter($$('.rule', bd), { x: 12, y: 0, s: 60 }); }, render() {} };
    },

    /* ===== TASKS ===== */
    cmd(bd, st, stack) {
      bd.innerHTML = `<div style="display:flex;flex-direction:${stack ? 'column' : 'row'};gap:${stack ? 12 : 24}px;align-items:${stack ? 'stretch' : 'center'};height:100%">
        <div class="col" style="flex:1;gap:6px;min-width:0">
          <label class="cmd"><span class="lbl">ASK JARVIS</span><input type="text" data-in placeholder="Tell Jarvis what you need done" aria-label="Ask Jarvis"></label>
          <span data-reply class="m10" style="min-height:14px;color:var(--second)">Press Enter. Jarvis picks the right agent.</span>
        </div>
        <div class="gap" data-met style="gap:${stack ? 16 : 22}px;flex:none;${stack ? 'justify-content:space-between' : ''}"></div>
      </div>`;
      const inp = $('[data-in]', bd), reply = $('[data-reply]', bd), met = $('[data-met]', bd);
      let prevM = null;
      const metrics = () => {
        const running = S.tasks.filter(t => t.col === 'running').length, blocked = S.tasks.filter(t => t.blocked && t.col !== 'done').length, review = S.tasks.filter(t => t.col === 'review').length;
        met.innerHTML = [['CLOSED OVERNIGHT', S.closed, ''], ['RUNNING', running, 'ok-t'], ['IN REVIEW', review, ''], ['BLOCKED', blocked, blocked ? 'warn-t' : '']].map(m => `<div class="col" style="gap:3px"><span class="lbl">${m[0]}</span><span class="n22 tab ${m[2]}">${m[1]}</span></div>`).join('');
      };
      subs.add(metrics); metrics();
      const popMetrics = () => { const now = $$('.n22', met).map(n => n.textContent); if (prevM) now.forEach((v, i) => { if (v !== prevM[i]) pop($$('.n22', met)[i]); }); prevM = now; };
      subs.add(popMetrics); popMetrics();
      const route = s => /fix|bug|code|refactor|build|deploy/i.test(s) ? 'forge' : /test|qa|upgrade/i.test(s) ? 'patch' : /email|lead|reply|follow/i.test(s) ? 'relay' : /write|draft|post|blog|newsletter/i.test(s) ? 'quill' : /invoice|stripe|pay|cost|spend/i.test(s) ? 'ledger' : /find|research|check|scan|look/i.test(s) ? 'scout' : 'jarvis';
      const submit = () => {
        const raw = inp.value.trim();
        if (!raw) { fx($('.cmd', bd), { x: [0, -8, 8, -5, 5, 0], duration: 420, ease: 'inOut(2)' }); return; }
        const named = S.agents.find(a => new RegExp('\\b' + a.name + '\\b', 'i').test(raw));
        const who = named ? named.id : route(raw);
        let title = raw.replace(/^(have|ask|get|tell)\s+\w+\s+(to\s+)?/i, '');
        title = title.charAt(0).toUpperCase() + title.slice(1);
        if (title.length > 54) title = title.slice(0, 52) + '…';
        S.tasks.unshift({ id: 'n' + uid(), col: 'queued', title, agent: who, meta: 'just added', fresh: true });
        reply.innerHTML = `<span style="color:var(--signal)">JARVIS</span>&nbsp;&nbsp;<span data-rt></span>`;
        scramble($('[data-rt]', reply), `On it. ${ag(who).name.charAt(0) + ag(who).name.slice(1).toLowerCase()} has it, sir.`, 'lowercase');
        fx($('.cmd', bd), { scale: [.985, 1], duration: 500, ease: 'outElastic(1,.5)' });
        inp.value = '';
        emit();
      };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
      inp.addEventListener('click', e => e.stopPropagation());
      // First view: type a demo request, then submit it.
      const demo = () => {
        if (DEMO.done || !bd.offsetParent) return; DEMO.done = true;
        const text = 'Have Scout find five podcasts our customers listen to';
        if (REDUCE) { inp.value = text; submit(); return; }
        let i = 0;
        const tick = setInterval(() => { if (document.activeElement === inp) { clearInterval(tick); return; } inp.value = text.slice(0, ++i); if (i >= text.length) { clearInterval(tick); setTimeout(submit, 450); } }, 38);
      };
      bd.closest('[data-panel]').addEventListener('pagein', () => setTimeout(demo, 900));
      return { chip: 'LISTENING', enter() { enter([$('.cmd', bd)], { y: 6 }); enter($$('.col', met), { y: 10, s: 70, start: 150 }); }, render() {} };
    },

    board(bd, st, stack) {
      const COLS = [['queued', 'QUEUED'], ['running', 'RUNNING'], ['review', 'REVIEW'], ['done', 'DONE']];
      let loops = [], prevCol = null, prevBlk = null;
      const paint = () => {
        loops.forEach(l => l && l.pause()); loops = [];
        bd.innerHTML = `<div class="kb" style="${stack ? 'grid-template-columns:1fr;height:auto' : ''}">${COLS.map(([k, label]) => {
          let list = S.tasks.filter(t => t.col === k);
          const extra = k === 'done' ? S.closed - Math.min(list.length, 5) : 0;
          if (k === 'done') list = list.slice(-5).reverse();
          return `<div class="kb-c"><div class="kb-h"><span class="lbl">${label}</span><span class="m10">${k === 'done' ? S.closed : list.length}</span></div>
            ${list.map(t => `<div class="kc${t.blocked && k === 'running' ? ' blk' : ''}${t.fresh ? ' new' : ''}" data-tid="${t.id}">
              <span class="kc-t">${t.title.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</span>
              <div class="kc-m"><span style="color:var(--signal)">${ag(t.agent).name}</span><span class="ell" style="flex:1;text-align:right">${t.blocked && k === 'running' ? '' : t.meta}</span>${t.el ? `<span class="tab">${t.el + Math.floor(T / 60)}m</span>` : ''}</div>
              ${k === 'running' && !t.blocked ? '<div class="kc-p"><i></i></div>' : ''}
              ${t.blocked && S.approvals.some(a => a.id === t.blocked) ? `<div class="kc-b"><span class="ell">${k === 'running' ? 'BLOCKED: ' + t.meta : 'Awaiting your approval'}</span><button class="btn" type="button" data-jump="${t.blocked}">REVIEW</button></div>` : ''}
            </div>`).join('')}
            ${extra > 0 ? `<span class="m10" style="padding:4px 2px">${extra} more closed overnight</span>` : ''}
          </div>`;
        }).join('')}</div>`;
        $$('[data-jump]', bd).forEach(b => b.addEventListener('click', e => { e.stopPropagation(); S.selApproval = b.dataset.jump; emit(); goPage('approvals'); }));
        const fresh = $$('.kc.new', bd);
        if (fresh.length) {
          S.tasks.forEach(t => { t.fresh = false; });
          if (A) A.animate(fresh, { opacity: [0, 1], y: [-14, 0], scale: [.96, 1], duration: 600, ease: 'outBack(1.6)' });
          setTimeout(() => fresh.forEach(f => f.classList.remove('new')), 1800);
        }
        // Running cards get a scanning progress shimmer.
        loops = $$('.kc-p i', bd).map((el, i) => fx(el, { x: ['-110%', '380%'], duration: 1700 + i * 260, ease: 'inOut(2)', loop: true, delay: i * 180 }));
        // Cards that moved column, or just got unblocked, land with a bounce.
        if (prevCol) S.tasks.forEach(t => {
          const c = $(`[data-tid="${t.id}"]`, bd); if (!c) return;
          if (prevCol[t.id] && prevCol[t.id] !== t.col) fx(c, { scale: [.85, 1], opacity: [0, 1], duration: 700, ease: 'outBack(1.8)' });
          else if (prevBlk[t.id] && !t.blocked) fx(c, { x: [0, 6, -4, 0], duration: 500, ease: 'inOut(2)' });
        });
        prevCol = Object.fromEntries(S.tasks.map(t => [t.id, t.col])); prevBlk = Object.fromEntries(S.tasks.map(t => [t.id, !!t.blocked]));
      };
      subs.add(paint); paint();
      return { chip: () => `${S.tasks.filter(t => t.col === 'running').length} RUNNING`, enter() {
        $$('.kb-c', bd).forEach((col, ci) => enter([...col.querySelectorAll('.kc')], { y: 14, s: 45, start: ci * 90 }));
        fx($$('[data-jump]', bd), { scale: [1, 1.12, 1], duration: 700, ease: 'inOut(2)', delay: stag(150, { start: 1100 }) });
      }, render() {} };
    },

    /* ===== SCHEDULES ===== */
    jobs(bd) {
      const RES = { OK: 'ok-t', FAILED: 'alert-t', SKIPPED: 'mut-t' };
      bd.innerHTML = `<div class="col">${JOBS.map((j, i) => `<div class="row jb" data-int data-j="${i}">
        <div style="display:flex;gap:10px;align-items:baseline;min-width:0"><span class="s13 ell" style="font-size:14px">${j.name}</span><span class="m10">${ag(j.agent).name}</span></div>
        <span class="st ${RES[j.res]}" style="text-align:right">${j.res}</span>
        <span class="m10" style="color:var(--second)">${j.cad}</span><span class="m10 tab" data-nx style="text-align:right"></span>
        ${j.note ? `<span class="m10 warn-t" style="grid-column:1 / -1">${j.note}</span>` : ''}
      </div>`).join('')}</div>`;
      const rows = $$('.jb', bd), nx = $$('[data-nx]', bd);
      let lastJob = selJob;
      const sel = () => { rows.forEach((r, i) => r.classList.toggle('sel', i === selJob)); if (lastJob !== selJob) { fx(rows[selJob], { x: [-8, 0], duration: 600, ease: 'outElastic(1,.6)' }); lastJob = selJob; } };
      rows.forEach(r => r.addEventListener('click', e => { e.stopPropagation(); selJob = +r.dataset.j; emit(); }));
      subs.add(sel); sel();
      return { chip: '11 JOBS', enter() { enter(rows, { x: -10, y: 0, s: 35 }); }, render() { JOBS.forEach((j, i) => setText(nx[i], inS(nextRun(j)))); } };
    },

    timeline(bd, st, stack) {
      const lanes = S.agents.map(a => a.id);
      const blocks = [];
      JOBS.forEach((j, ji) => j.runs.forEach(r => blocks.push({ agent: j.agent, s: r[0], d: r[1], job: ji, name: j.name, res: j.res })));
      Object.entries(WORK).forEach(([agent, runs]) => runs.forEach(r => blocks.push({ agent, s: r[0], d: r[1], job: -1, name: 'Ad hoc work', res: 'OK' })));
      bd.innerHTML = `<div class="col" style="height:100%">
        <div class="tl-lane" style="height:22px;border-bottom:1px solid var(--line)"><span></span><div class="tl-bar">${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<span class="m10" style="position:absolute;left:${h / 24 * 100}%;top:4px">${stack && h % 6 ? '' : hm(h * 60)}</span>`).join('')}</div></div>
        ${lanes.map(id => `<div class="tl-lane"><span class="m10" style="color:var(--text)">${ag(id).name}</span><div class="tl-bar" data-lane="${id}"></div></div>`).join('')}
        <div style="position:relative;flex:1"></div>
        <div class="m10" data-tip style="min-height:16px;color:var(--second)">Hover a block for details. Select a job on the left to highlight its runs.</div>
      </div>
      <div data-now style="position:absolute;top:0;bottom:30px;width:1px;background:var(--signal-hi);box-shadow:0 0 6px var(--signal);pointer-events:none"></div>`;
      bd.style.position = 'relative';
      const tip = $('[data-tip]', bd), now = $('[data-now]', bd);
      let lastJob = selJob;
      const paint = () => {
        const nowMin = simNow() / 60;
        lanes.forEach(id => {
          const lane = $(`[data-lane="${id}"]`, bd);
          lane.innerHTML = blocks.filter(b => b.agent === id).map(b => {
            const future = b.s > nowMin, hl = b.job === selJob;
            const bg = b.res === 'FAILED' && !future ? C.warn : future ? 'transparent' : hl ? C.hi : b.job < 0 ? C.dim : C.sig;
            return `<span class="tl-b" data-b="${blocks.indexOf(b)}" style="left:${b.s / 1440 * 100}%;width:max(3px,${b.d / 1440 * 100}%);background:${bg};border:1px solid ${future ? (hl ? C.hi : C.dim) : 'transparent'};opacity:${selJob != null && !hl && b.job >= 0 ? .55 : 1}"></span>`;
          }).join('');
        });
        $$('.tl-b', bd).forEach(el => {
          el.addEventListener('mouseenter', () => { fx(tip, { opacity: [.3, 1], x: [-5, 0], duration: 260, ease: 'out(2)' }); fx(el, { scaleY: [1, 1.5, 1], duration: 380, ease: 'out(2)' }); const b = blocks[+el.dataset.b]; tip.innerHTML = `<span style="color:var(--text)">${b.name.toUpperCase()}</span>&nbsp;&nbsp;${ag(b.agent).name}&nbsp;&nbsp;${hm(b.s)}&nbsp;&nbsp;${b.d}m&nbsp;&nbsp;<span class="${b.s > nowMin ? 'mut-t' : b.res === 'FAILED' ? 'alert-t' : 'ok-t'}">${b.s > nowMin ? 'SCHEDULED' : b.res}</span>`; });
        });
      };
      const placeNow = () => {
        const bar = $('.tl-bar[data-lane]', bd); if (!bar) return;
        const bb = bar.getBoundingClientRect(), pb = bd.getBoundingClientRect(), sc = pb.width / bd.offsetWidth || 1;
        now.style.left = ((bb.left - pb.left) / sc + (simNow() / 86400) * bar.offsetWidth) + 'px';
      };
      // Selecting a job makes its runs jump on the timeline.
      subs.add(() => { if (lastJob !== selJob) { lastJob = selJob; fx($$('.tl-b', bd).filter(e => blocks[+e.dataset.b].job === selJob), { scaleY: [1, 1.8, 1], duration: 600, ease: 'outElastic(1,.5)', delay: stag(25) }); } });
      subs.add(paint); paint(); placeNow();
      return { chip: () => `NOW ${hm(Math.floor(simNow() / 60))}`, render: placeNow, enter() {
        const bl = $$('.tl-b', bd).sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left));
        fx(bl, { scaleX: [0, 1], duration: 650, ease: 'outExpo', delay: stag(6, { start: 150 }) });
        fx(now, { scaleY: [0, 1], opacity: [0, 1], duration: 800, ease: 'outExpo', delay: 500 });
      } };
    },

    overnight(bd, st, stack) {
      const L = [['23:00', 'PATCH', 'Nightly test run', '212 passed, 1 flaky', 'ok-t'], ['23:41', 'FORGE', 'Opened #128 auth refactor', 'ready for review', 'ok-t'], ['01:12', 'SCOUT', 'Weekly market digest', 'saved to memory', 'ok-t'],
        ['02:00', 'PATCH', 'Dependency audit', '2 advisories, PR #126', 'warn-t'], ['03:30', 'RELAY', 'Newsletter signups', '12 added to CRM', 'ok-t'], ['04:30', 'JARVIS', 'Memory backup', 'OK', 'ok-t'], ['06:00', 'JARVIS', 'Morning brief', 'ready', 'ok-t']];
      bd.innerHTML = `<div class="col">${L.map(l => `<div class="ol" style="${stack ? 'grid-template-columns:42px minmax(0,1fr) auto' : ''}"><span class="m10 tab">${l[0]}</span>${stack ? '' : `<span class="m11" style="color:var(--signal)">${l[1]}</span>`}
        <span class="s13 ell">${l[2]}</span><span class="m10 ${l[4]}" style="text-align:right">${l[3]}</span></div>`).join('')}
        <div class="s13" style="margin-top:10px;color:var(--second)">&gt; Quiet night. One advisory worth a look, and Patch already opened the PR.</div></div>`;
      return { chip: 'WHILE YOU SLEPT', enter() { enter($$('.ol', bd), { x: -10, y: 0, s: 70 }); }, render() {} };
    },

    /* ===== USAGE ===== */
    spendsum(bd, st, stack) {
      const week = Array.from({ length: 7 }, (_, i) => dayTotal(13 - i)).reduce((a, b) => a + b, 0);
      const items = [['TODAY', 4.82, '+48% vs daily avg'], ['LAST 7 DAYS', week, 'Claude 71% of spend'], ['THIS MONTH', 61.40, 'month to date'], ['ON PACE FOR', 98, 'of a $120 budget']];
      bd.innerHTML = `<div style="display:grid;grid-template-columns:${stack ? '1fr 1fr' : 'repeat(4,minmax(0,1fr))'};gap:${stack ? 14 : 24}px">${items.map((it, i) => `<div class="kv"><span class="lbl">${it[0]}</span><span class="n30 tab" data-v="${i}" style="font-size:${stack ? 22 : 30}px">${usd(it[1])}</span><span class="m10">${it[2]}</span></div>`).join('')}</div>`;
      const els = $$('[data-v]', bd);
      const count = () => {
        if (!A) { items.forEach((it, i) => setText(els[i], usd(it[1]))); return; }
        const o = { p: 0 };
        A.animate(o, { p: [0, 1], duration: 1100, ease: 'outExpo', onUpdate: () => items.forEach((it, i) => setText(els[i], usd(it[1] * o.p))) });
      };
      bd.closest('[data-panel]').addEventListener('pagein', count);
      return { chip: 'USD', enter() { enter($$('.kv', bd), { y: 12, s: 80 }); }, render() {} };
    },

    chart(bd) {
      const n = 14, today = new Date();
      const labels = Array.from({ length: n }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - (n - 1 - i)); return d.getDate(); });
      const max = 5.5, W = 600, H = 220;
      const bw = W / n;
      let bars = '';
      for (let i = 0; i < n; i++) {
        let y = H;
        bars += `<g class="bar" data-col="${i}">`;
        [['claude', C.sig], ['codex', C.sec], ['gemini', C.dim]].forEach(([k, c]) => {
          const h = DAYS14[k][i] / max * H; y -= h;
          bars += `<rect x="${i * bw + 6}" y="${y}" width="${bw - 12}" height="${h}" style="fill:${c}"/>`;
        });
        bars += '</g>';
        bars += `<rect class="hit" data-i="${i}" x="${i * bw}" y="0" width="${bw}" height="${H}" fill="transparent" style="cursor:crosshair"/>`;
        bars += `<text x="${i * bw + bw / 2}" y="${H + 14}" text-anchor="middle" style="fill:${i === n - 1 ? C.hi : C.muted};font:400 9px var(--mono)">${i === n - 1 ? 'TODAY' : labels[i]}</text>`;
      }
      const grid = [1, 2, 3, 4, 5].map(v => `<line x1="0" x2="${W}" y1="${H - v / max * H}" y2="${H - v / max * H}" style="stroke:var(--grid)"/><text x="-6" y="${H - v / max * H + 3}" text-anchor="end" style="fill:var(--muted);font:400 9px var(--mono)">$${v}</text>`).join('');
      bd.innerHTML = `<div class="col" style="height:100%;gap:8px">
        <div class="gap m10"><span><span style="display:inline-block;width:8px;height:8px;background:var(--signal);margin-right:6px"></span>CLAUDE</span><span><span style="display:inline-block;width:8px;height:8px;background:var(--second);margin-right:6px"></span>CODEX</span><span><span style="display:inline-block;width:8px;height:8px;background:var(--signal-dim);margin-right:6px"></span>GEMINI</span><span data-rd style="margin-left:auto;color:var(--text)"></span></div>
        <svg viewBox="-30 -6 ${W + 34} ${H + 24}" preserveAspectRatio="none" style="flex:1;width:100%;display:block" data-int>${grid}<line x1="0" x2="${W}" y1="${H}" y2="${H}" style="stroke:var(--line)"/>${bars}<rect data-hl x="0" y="0" width="${bw}" height="${H}" style="fill:color-mix(in srgb,var(--signal) 8%,transparent);opacity:0;pointer-events:none"/></svg>
      </div>`;
      const rd = $('[data-rd]', bd), hl = $('[data-hl]', bd);
      const show = i => { rd.textContent = `${i === n - 1 ? 'TODAY' : 'DAY ' + labels[i]}   ${usd(dayTotal(i))}   CLAUDE ${usd(DAYS14.claude[i])}   CODEX ${usd(DAYS14.codex[i])}   GEMINI ${usd(DAYS14.gemini[i])}`; hl.setAttribute('x', i * bw); hl.style.opacity = 1; };
      $$('.hit', bd).forEach(r => r.addEventListener('mouseenter', () => { show(+r.dataset.i); fx(rd, { opacity: [.4, 1], duration: 220 }); fx($$(`.bar[data-col="${r.dataset.i}"]`, bd), { scaleY: [1, 1.05, 1], duration: 380, ease: 'out(2)' }); }));
      $('svg', bd).addEventListener('mouseleave', () => { hl.style.opacity = 0; show(n - 1); hl.style.opacity = 0; });
      show(n - 1); hl.style.opacity = 0;
      return { chip: 'LAST 14 DAYS', enter() {
        const bars = $$('.bar', bd);
        fx(bars, { scaleY: [0, 1], duration: 800, ease: 'outExpo', delay: el => +el.dataset.col * 45 + 150 });
      }, render() {} };
    },

    limitsfull(bd, st) {
      bd.innerHTML = `<div class="col" style="gap:16px">${LIMITS.map(l => `<div class="col" style="gap:6px">
        <div style="display:flex;align-items:baseline;gap:8px"><span style="font:600 11px var(--chakra);letter-spacing:.14em;color:var(--text)">${l[0]}</span><span class="m10">${l[1]}</span><span data-r="p" class="n22 tab" style="margin-left:auto;font-size:18px"></span></div>
        ${meter(30)}<span data-r="r" class="m10 tab"></span></div>`).join('')}
        <div class="s13" style="color:var(--second)">&gt; If Claude hits the 5h limit, Jarvis moves Forge's queue to Codex and resumes it after the reset.</div></div>`;
      const ps = $$('[data-r=p]', bd), rs = $$('[data-r=r]', bd), ms = $$('.meter', bd).map(spans);
      return { chip: 'ALL UNDER 80%', enter() { enter(ms.map(m => m[0].parentElement.parentElement), { x: 12, y: 0, s: 90 }); }, render() {
        LIMITS.forEach((l, i) => {
          const v = Math.round(l[2] * st.e);
          setText(ps[i], v + '%'); ps[i].style.color = l[2] >= 60 ? C.warn : C.text;
          setText(rs[i], 'resets ' + inS(l[3] - T));
          cells(ms[i], v, C.sig, 24);
        });
      } };
    },

    agentcost(bd, st, stack) {
      const rows = S.agents.map(a => [a.name, a.tin, a.tout, a.cost, a.tasks]);
      bd.innerHTML = `<table class="tb"><thead><tr><th>AGENT</th>${stack ? '' : '<th>TOKENS IN</th><th>TOKENS OUT</th>'}<th>COST</th><th>TASKS</th><th>PER TASK</th></tr></thead><tbody>
        ${rows.map(r => `<tr class="row"><td style="color:var(--signal)">${r[0]}</td>${stack ? '' : `<td>${r[1]}</td><td>${r[2]}</td>`}<td data-c="${r[3]}">${usd(r[3])}</td><td>${r[4]}</td><td style="color:var(--second)" data-c="${r[3] / r[4]}">${usd(r[3] / r[4])}</td></tr>`).join('')}
      </tbody></table>`;
      return { chip: 'TODAY', enter() {
        enter($$('tbody tr', bd), { y: 8, s: 45 });
        $$('[data-c]', bd).forEach((td, i) => countUp(td, +td.dataset.c, usd, 0, 900 + i * 15));
      }, render() {} };
    },

    budget(bd, st) {
      bd.innerHTML = `<div class="col" style="gap:12px">
        <div style="display:flex;align-items:baseline;gap:8px"><span class="n30 tab" data-r="v">$0.00</span><span class="m11" style="color:var(--muted)">of $120</span><span class="lbl" style="margin-left:auto">THIS MONTH</span></div>
        <div style="position:relative">${meter(40)}<span data-r="pace" style="position:absolute;left:81.6%;top:-4px;bottom:-4px;width:1px;background:var(--warn)"></span></div>
        <div style="display:flex;justify-content:space-between" class="m10"><span>SPENT 51%</span><span class="warn-t">PACE $98</span><span>ALERT AT $96</span></div>
        <div class="col" style="gap:4px">
          <span class="s13">&gt; On pace for $98. Forge is 35% of spend. Worth it, mostly.</span>
          <span class="s13" style="color:var(--second)">&gt; At $120 the agents pause. I don't.</span>
        </div>
      </div>`;
      const v = $('[data-r=v]', bd), m = spans($('.meter', bd));
      return { chip: 'ON PACE', enter() {
        fx($('[data-r=pace]', bd), { scaleY: [0, 1], opacity: [0, 1], duration: 700, ease: 'outBack(2)', delay: 700 });
        enter($$('.s13', bd), { y: 8, s: 120, start: 500 });
      }, render() { setText(v, usd(61.4 * st.e)); cells(m, 51 * st.e, C.sig); } };
    }
  };

  /* ---------------- Panel shell ---------------- */
  const META = {
    limits: 'USAGE LIMITS', sched: 'TODAY / SCHEDULE', pulse: 'FLEET PULSE', spend: 'SPEND TODAY', roster: 'AGENT ROSTER', activity: 'ACTIVITY',
    agentlist: 'AGENTS', agentdetail: 'AGENT DETAIL', transcript: 'LIVE TRANSCRIPT', org: 'ORG CHART', handoffs: 'HANDOFFS',
    queue: 'APPROVAL QUEUE', apdetail: 'REQUEST', apstats: 'DECISIONS', rules: 'AUTO-APPROVE RULES',
    cmd: 'COMMAND', board: 'TASK BOARD',
    jobs: 'SCHEDULED JOBS', timeline: 'TODAY ACROSS AGENTS', overnight: 'OVERNIGHT LOG',
    spendsum: 'SPEND', chart: 'DAILY COST BY MODEL', limitsfull: 'USAGE LIMITS', agentcost: 'COST BY AGENT', budget: 'MONTHLY BUDGET'
  };
  const GLYPHS = 'ABCDEFGHJKLMNPRSTUVXYZ0123456789/<>_';
  const val = v => typeof v === 'function' ? v() : v;

  function mountPanel(host) {
    if (host.dataset.mounted) return;
    host.dataset.mounted = '1';
    const kind = host.dataset.panel, delay = +host.dataset.delay || 0, stack = host.dataset.layout === 'stack';
    const full = META[kind];
    const el = document.createElement('div');
    el.className = 'pn';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-pressed', 'false');
    el.innerHTML = `<div class="pn-edge"></div><div class="pn-fill"></div>
      <div class="pn-in">
        <div class="pn-hd"><h2 class="pn-title" aria-label="${full}"> </h2><span class="chip"><b data-bump></b></span></div>
        <div class="pn-bd"></div>
      </div>
      <span class="bk tl"></span><span class="bk tr"></span><span class="bk bl"></span><span class="bk br"></span>`;
    host.appendChild(el);
    const title = $('.pn-title', el), chip = $('.chip', el), chipTxt = $('.chip b', el);
    const st = { e: 0 };
    const body = BODY[kind]($('.pn-bd', el), st, stack);
    let locked = false, ft, traces = [];
    const setChip = () => { setText(chipTxt, locked ? 'LOCKED' : val(body.chip)); chip.classList.toggle('warn', !!val(body.warn) && !locked); };
    setChip();
    subs.add(setChip);
    body.render();
    tickers.add(body.render);

    let booted = false;
    host.addEventListener('pagein', () => {
      if (!booted || !A || REDUCE) return;
      fx(st, { e: [0, 1], duration: 1000, ease: 'outExpo', onUpdate: body.render });
      if (body.enter) body.enter();
    });
    setTimeout(() => settle(900, p => {
      if (!el.dataset.entered) { el.dataset.entered = '1'; if (body.enter) body.enter(); }
      if (p >= 1) booted = true;
      st.e = ease(p);
      el.style.opacity = Math.min(1, p * 2.2);
      el.style.transform = `translateY(${(1 - st.e) * 8}px)`;
      const n = Math.floor(Math.min(1, p * 1.7) * full.length);
      title.textContent = p >= 1 ? full : full.slice(0, n) + [...full.slice(n)].map(c => c === ' ' ? ' ' : GLYPHS[Math.random() * GLYPHS.length | 0]).join('');
      body.render();
    }), delay);

    el.addEventListener('mouseenter', () => {
      traces.forEach(t => t.remove());
      traces = ['top', 'bottom'].map(k => { const d = document.createElement('div'); d.className = 'trace ' + k; el.appendChild(d); return d; });
      const mine = traces;
      setTimeout(() => mine.forEach(t => t.remove()), 800);
      host.dispatchEvent(new CustomEvent('hl', { detail: kind, bubbles: true }));
    });
    el.addEventListener('mouseleave', () => host.dispatchEvent(new CustomEvent('hl', { detail: null, bubbles: true })));
    const toggle = e => {
      if (e && e.target.closest('button,input,label,[data-int],.row,a')) return;
      locked = !locked;
      el.classList.toggle('locked', locked);
      el.setAttribute('aria-pressed', String(locked));
      el.classList.add('flash');
      clearTimeout(ft); ft = setTimeout(() => el.classList.remove('flash'), 140);
      setChip();
    };
    el.addEventListener('click', toggle);
    el.addEventListener('keydown', e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(); } });
  }

  /* ---------------- Pages ---------------- */
  const PAGES = ['overview', 'agents', 'approvals', 'tasks', 'schedules', 'usage'];
  let page;
  const sections = id => [$(`#desk .pg[data-page="${id}"]`), $(`#mob .mpg[data-page="${id}"]`)];
  function mountPage(id) {
    sections(id).forEach(sec => {
      $$('[data-panel]', sec).forEach(mountPanel);
    });
  }
  function showPage(id) {
    if (!PAGES.includes(id)) return;
    const prev = page, first = !$(`#desk .pg[data-page="${id}"] [data-panel]`).dataset.mounted;
    page = id;
    const navs = $$('.nv'), from = PAGES.indexOf(prev), to = PAGES.indexOf(id);
    navs.forEach(n => { n.querySelector('i').style.transformOrigin = to > from ? 'left' : 'right'; });
    mountPage(id);
    if (!prev) return;
    emit();
    sections(id).forEach(sec => $$('[data-panel]', sec).forEach(h => h.dispatchEvent(new CustomEvent('pagein'))));
    // Revisit: re-stagger the page's panels in.
    if (!first && A && id !== prev) {
      sections(id).forEach(sec => { const pns = $$('[data-panel] > .pn', sec); if (pns.length && sec.offsetParent !== null) A.animate(pns, { opacity: [0, 1], y: [10, 0], duration: 560, ease: 'outExpo', delay: A.stagger(55) }); });
    }
    if (innerWidth <= 768 && id !== prev) $('#mob').scrollIntoView({ block: 'start' });
  }
  /* ---------------- Press feedback ---------------- */
  // Every button squashes and springs back. Nav icons also spin once.
  listen(document, 'pointerdown', e => {
    const b = e.target.closest('.btn,.tgl,.pc,.nv,.mtb,.lnk');
    if (!b) return;
    fx(b, { scale: [{ to: .92, duration: 90, ease: 'out(2)' }, { to: 1, duration: 520, ease: 'outElastic(1,.5)' }] });
    const ic = b.classList.contains('nv') && b.querySelector('svg');
    if (ic) fx(ic, { rotate: [0, 360], duration: 700, ease: 'outExpo' });
  });
  // Panel contents lean a few pixels toward the cursor, then spring back.
  $('#desk').addEventListener('mousemove', e => {
    const pn = e.target.closest && e.target.closest('.pn');
    if (!pn || !A || REDUCE || pn.offsetHeight > 500) return;
    const r = pn.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width - .5, ny = (e.clientY - r.top) / r.height - .5;
    fx(pn.querySelector('.pn-in'), { x: nx * 3, y: ny * 3, duration: 400, ease: 'out(3)' });
  });
  listen(document, 'mouseout', e => {
    const pn = e.target.closest && e.target.closest('.pn');
    if (pn && !pn.contains(e.relatedTarget)) fx(pn.querySelector('.pn-in'), { x: 0, y: 0, duration: 600, ease: 'outElastic(1,.6)' });
  });

  /* ---------------- Mount ---------------- */

  // Re-render state-driven bits every tick (agent "last seen" minutes etc).
  setInterval(() => { if (T % 60 === 0) emit(); }, 1000);

  // Leader lines: draw on after boot, brighten for the hovered panel.
  const leaders = $('.leaders');
  setTimeout(() => leaders.classList.add('drawn'), 300);
  $('#desk').addEventListener('hl', e => $$('[data-k]', leaders).forEach(n => n.classList.toggle('hl', n.dataset.k === e.detail)));

  const desk = $('#desk');
  function fit() {
    const scale = Math.min(innerWidth / 1440, innerHeight / 900);
    desk.style.width = innerWidth / scale + 'px';
    desk.style.height = innerHeight / scale + 'px';
    desk.style.transform = 'scale(' + scale + ')';
  }
  fit(); listen(window, 'resize', fit);

  /* ---------------- Tour mode (?tour=1) ----------------
     Used by the Skills UI catalog thumbnail. Plays the boot sequence, then a
     cursor sweeps two panels, approves a request from the
     queue, returns to the overview, cycles two palettes and reboots (reload
     replays the boot; reload never adds history entries). Skipped under
     prefers-reduced-motion. */
  if (new URLSearchParams(location.search).get('tour') === '1' && !REDUCE) {
    const stl = document.createElement('style');
    stl.textContent = '*{scrollbar-width:none!important}*::-webkit-scrollbar{display:none!important}';
    document.head.appendChild(stl);
    const cur = document.createElement('div');
    cur.setAttribute('aria-hidden', 'true');
    cur.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.6L10 19z" fill="var(--void)" stroke="var(--signal-hi)" stroke-width="1.6" stroke-linejoin="round"/></svg><span></span>';
    Object.assign(cur.style, { position: 'fixed', left: '0', top: '0', zIndex: '9999', pointerEvents: 'none', opacity: '0',
      transition: 'transform 850ms cubic-bezier(.65,0,.35,1), opacity 300ms ease', transform: `translate(${innerWidth / 2}px,${innerHeight * 0.7}px)`,
      filter: 'drop-shadow(0 0 6px color-mix(in srgb,var(--signal) 70%,transparent))' });
    const ring = cur.querySelector('span');
    Object.assign(ring.style, { position: 'absolute', left: '-9px', top: '-9px', width: '26px', height: '26px', borderRadius: '50%',
      border: '1.5px solid var(--signal-hi)', opacity: '0' });
    document.body.appendChild(cur);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const to = (el, fx = 0.5, fy = 0.5) => { const b = el.getBoundingClientRect(); cur.style.transform = `translate(${b.left + b.width * fx}px,${b.top + b.height * fy}px)`; return wait(900); };
    const tap = async el => {
      ring.animate([{ opacity: .9, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(1.7)' }], { duration: 450, easing: 'ease-out' });
      el.click();
      await wait(150);
    };
    const hover = async el => { el.dispatchEvent(new MouseEvent('mouseenter')); await wait(800); el.dispatchEvent(new MouseEvent('mouseleave')); };
    const panel = k => document.querySelector(`#desk [data-panel="${k}"] .pn`);
    const nav = id => document.querySelector(`#desk .nv[data-page="${id}"]`);
    (async () => {
      await wait(2400);                                   // boot sequence
      cur.style.opacity = '1';
      for (const k of ['spend', 'roster']) { const el = panel(k); if (el) { await to(el, 0.55, 0.45); await hover(el); } }
      if (nav('approvals')) { await to(nav('approvals')); await tap(nav('approvals')); await wait(1500); }
      const ok = document.querySelector('#desk [data-panel="apdetail"] [data-ok]');
      if (ok) { await to(ok); await tap(ok); await wait(1400); }
      if (nav('overview')) { await to(nav('overview')); await tap(nav('overview')); await wait(1200); }
      for (const i of [1, 2]) {
        const chip = document.querySelector(`#desk .pc[data-i="${i}"]`);
        if (chip) { await to(chip); await tap(chip); await wait(2000); }
      }
      cur.style.opacity = '0';
      await wait(400);
      location.reload();                                  // reboot: replays the entrance
    })();
  }

  return {
    showPage,
    dispose() {
      events.abort();
      intervals.forEach(clearInterval);
      timeouts.forEach(clearTimeout);
    }
  };
}
