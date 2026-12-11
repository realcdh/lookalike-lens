import { scan, splitDomain, registrable, defang, TIER_INFO, CLASS_INFO } from './engine.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let census = null;
let lastScan = null;

// ---------- school list + census ----------
fetch('data/census_summary.json').then(r => r.json()).then(c => {
  census = c;
  $('#schools').innerHTML = c.schools.map(s => `<option value="${esc(s.domain)}">${esc(s.name)}</option>`).join('');
  renderCensus(c);
  if (!lastScan) renderQuiz(sampleFromCensus('fiu.edu'), 'fiu.edu');
}).catch(() => { $('#census-lede').textContent = 'Census file missing.'; });

// ---------- scan ----------
document.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => { $('#domain').value = b.dataset.d; $('#scan-form').requestSubmit(); }));
$('#scan-form').addEventListener('submit', async e => {
  e.preventDefault();
  const t = splitDomain($('#domain').value);
  if (!t) { $('#progress').hidden = false; $('#progress-text').textContent = 'Type a domain such as fiu.edu'; return; }
  $('#go').disabled = true; $('#progress').hidden = false; $('#summary').hidden = true; $('#results').innerHTML = ''; $('#report-box').hidden = true;
  const t0 = performance.now();
  try {
    const res = await scan(t.domain, {
      concurrency: 14,
      onProgress: p => {
        $('#bar-fill').style.width = `${(100 * p.done / p.total).toFixed(1)}%`;
        $('#progress-text').textContent = p.phase === 'rdap'
          ? `Step 2 of 2 — looking up registration dates: ${p.done} of ${p.total}`
          : `Step 1 of 2 — checked ${p.done} of ${p.total} look-alike names · ${p.live} exist right now${p.errors ? ` · ${p.errors} could not be checked` : ''}`;
      },
    });
    lastScan = res;
    $('#bar-fill').style.width = '100%';
    const secs = ((performance.now() - t0) / 1000).toFixed(0);
    renderScan(res, secs);
    renderQuiz(res.results.filter(r => r.live), t.domain);
  } catch (err) {
    $('#progress-text').textContent = `Scan stopped: ${err.message}`;
  } finally { $('#go').disabled = false; }
});

function diffMark(name, real) {
  // highlight the part that differs from the real label
  const [lab, ...rest] = name.split('.');
  const realLab = real.split('.')[0];
  let a = 0; while (a < lab.length && lab[a] === realLab[a]) a++;
  let b = 0; while (b < lab.length - a && b < realLab.length - a && lab[lab.length - 1 - b] === realLab[realLab.length - 1 - b]) b++;
  const mid = lab.slice(a, lab.length - b);
  const shown = `${esc(lab.slice(0, a))}${mid ? `<mark>${esc(mid)}</mark>` : ''}${esc(lab.slice(lab.length - b))}`;
  const suffix = rest.join('.');
  const realSuffix = real.split('.').slice(1).join('.');
  return `${shown}<span class="dot">[.]</span>${suffix === realSuffix ? esc(suffix) : `<mark>${esc(suffix)}</mark>`}`;
}

function whenLine(r) {
  if (!r.registered) return r.ageYears === undefined ? '' : '<div class="when">Registration date not public for this ending.</div>';
  const y = r.ageYears;
  const ago = y < 1 ? `${Math.max(1, Math.round(y * 365))} days ago` : `${y.toFixed(1)} years ago`;
  return `<div class="when${y < 1 ? ' fresh' : ''}">Registered ${esc(r.registered.slice(0, 10))} (${ago})${r.registrar ? ` via ${esc(r.registrar.replace(/\.$/, ''))}` : ''}.</div>`;
}

function renderScan(res, secs) {
  const live = res.results.filter(r => r.live);
  const by = t => live.filter(r => r.tier === t);
  const real = res.target.domain;
  $('#progress-text').textContent = `Done in ${secs} s — ${res.results.length} names checked, ${live.length} exist. Rules v${res.rulesVersion}.`;
  const cards = ['warn', 'watch', 'noise', 'own'].map(t => `<a class="card t-${t}" href="#tier-${t}"><span class="n">${by(t).length}</span><span class="l">${TIER_INFO[t].label}</span></a>`).join('');
  $('#summary').innerHTML = `<p class="sum-line"><strong>${esc(real)}</strong> — ${by('warn').length ? `${by('warn').length} look-alike${by('warn').length > 1 ? 's' : ''} built to look like this school's address ${by('warn').length > 1 ? 'are' : 'is'} running a website or email server.` : 'no look-alike aimed at this school is running a website or email server right now.'}</p><div class="cards">${cards}</div>`;
  $('#summary').hidden = false;
  const sections = ['warn', 'watch', 'noise', 'own'].map(t => {
    const rows = by(t).sort((x, y) => CLASS_INFO[x.cls].rank - CLASS_INFO[y.cls].rank || x.name.localeCompare(y.name));
    if (!rows.length) return '';
    const open = t === 'warn' || t === 'watch' ? ' open' : '';
    return `<details class="tier t-${t}" id="tier-${t}"${open}><summary><span class="tl">${TIER_INFO[t].label}</span> <span class="tc">${rows.length}</span> <span class="tb">${TIER_INFO[t].blurb}</span></summary>
      <ul class="rows">${rows.map(r => `<li class="row-item">
        <div class="nm"><code>${r.display ? `${esc(defang(r.display))} <small>(${esc(r.name)})</small>` : diffMark(r.name, real)}</code> <span class="badge c-${r.cls}">${CLASS_INFO[r.cls].short}</span></div>
        <div class="why">Trick: ${esc(r.how)}. Why this verdict: ${esc(r.reasons.join('; '))}.</div>
        ${whenLine(r)}
      </li>`).join('')}</ul></details>`;
  }).join('');
  $('#results').innerHTML = sections;
  const warn = by('warn');
  if (warn.length) {
    $('#report').value = [
      `Hello IT security team,`, ``,
      `I checked public DNS on ${new Date().toISOString().slice(0, 10)} for look-alikes of ${real} with Lookalike Lens (open-source, DNS only).`,
      `These look-alike domains are live and appear to be run by someone other than the school:`, ``,
      ...warn.map(r => `- ${defang(r.name)} — ${CLASS_INFO[r.cls].label.toLowerCase()} (${r.how})`), ``,
      `I have not visited them. Could you check whether they belong to the university and, if not, consider blocking them on campus mail and web filters?`, ``, `Thank you.`,
    ].join('\n');
    $('#report-box').hidden = false;
  }
}

// ---------- link checker ----------
$('#link-form').addEventListener('submit', e => {
  e.preventDefault();
  const raw = $('#link-in').value.trim();
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { $('#link-out').innerHTML = '<p>That does not look like a link.</p>'; return; }
  const h = u.hostname.toLowerCase();
  const owner = registrable(h);
  const before = h.slice(0, h.length - owner.length).replace(/\.$/, '');
  const known = census?.schools.find(s => s.domain === owner) || (lastScan && lastScan.target.domain === owner ? { name: lastScan.target.domain } : null);
  const hit = lastScan?.results.find(r => r.live && r.name === owner);
  const puny = h.split('.').some(l => l.startsWith('xn--'));
  let verdict;
  if (known) verdict = `<p class="ok">The owner is <strong>${esc(owner)}</strong>${known.name ? ` (${esc(known.name)})` : ''}. That is a real school domain.</p>`;
  else if (hit) verdict = `<p class="bad">The owner is <strong>${esc(defang(owner))}</strong> — a live look-alike of ${esc(lastScan.target.domain)} that we found in your scan (${esc(CLASS_INFO[hit.cls].label.toLowerCase())}).</p>`;
  else verdict = `<p class="warn">The owner is <strong>${esc(defang(owner))}</strong>. ${before ? `Everything in front of it (<code>${esc(before)}</code>) was chosen by that owner and can say anything — even a school's name.` : ''} It is not on our list of school domains.</p>`;
  $('#link-out').innerHTML = `<div class="anatomy" aria-label="Link read right to left"><span class="pre">${esc(u.protocol)}//</span>${before ? `<span class="sub">${esc(before)}.</span>` : ''}<span class="own">${esc(owner)}</span><span class="path">${esc(u.pathname + u.search)}</span></div>
    <p class="legend"><span class="own">green</span> = who owns the link · <span class="sub">grey</span> = words the owner picked</p>${verdict}${puny ? '<p class="bad">This link uses punycode (<code>xn--</code>): some letters are not Latin letters even if they look like them.</p>' : ''}`;
});

// ---------- quiz ----------
function sampleFromCensus(domain) {
  const s = census?.quiz?.[domain];
  return s ? s.map(name => ({ name, live: true })) : [];
}
let quizState = null;
function renderQuiz(liveRows, real) {
  const fakes = liveRows.filter(r => r.tier ? (r.tier === 'warn' || r.tier === 'watch') : true).map(r => r.name).filter(n => !n.startsWith('xn--'));
  if (fakes.length < 3) { $('#quiz-box').innerHTML = '<p>Scan a school to build a quiz from its live look-alikes.</p>'; return; }
  const label = real.split('.')[0];
  const reals = [`my.${real}`, `login.${real}`, `canvas.${real}`, `mail.${real}`, `${real}`, `financialaid.${real}`, `sso.${real}`];
  quizState = { real, label, fakes, reals, round: 0, score: 0 };
  nextQuestion();
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function nextQuestion() {
  const q = quizState; if (!q) return;
  if (q.round >= 5) {
    $('#quiz-box').innerHTML = `<p class="score">You got ${q.score} of 5. Rule to keep: read the address from the right. Only <code>…${esc(q.real)}</code> at the very end belongs to the school.</p><button type="button" id="again">Play again</button>`;
    $('#again').onclick = () => { q.round = 0; q.score = 0; nextQuestion(); };
    return;
  }
  const realOpt = q.reals[Math.floor(Math.random() * q.reals.length)];
  const opts = shuffle([realOpt, ...shuffle([...q.fakes]).slice(0, 3)]);
  $('#quiz-box').innerHTML = `<p class="qn">Question ${q.round + 1} of 5 — which address really belongs to <strong>${esc(q.real)}</strong>?</p>
    <div class="opts">${opts.map(o => `<button type="button" class="opt" data-o="${esc(o)}"><code>${esc(o)}</code></button>`).join('')}</div><p id="quiz-fb" aria-live="polite"></p>`;
  document.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
    const right = b.dataset.o === realOpt;
    if (right) q.score++;
    document.querySelectorAll('.opt').forEach(x => { x.disabled = true; x.classList.add(x.dataset.o === realOpt ? 'right' : 'wrong'); });
    if (!right) b.classList.add('picked');
    const real = q.real;
    $('#quiz-fb').innerHTML = right
      ? `Correct. <code>${esc(b.dataset.o)}</code> ends in <strong>${esc(real)}</strong>, so the school owns it. <button type="button" id="next">Next</button>`
      : `Not quite. <code>${esc(defang(b.dataset.o))}</code> exists in DNS today, but its owner is <strong>${esc(defang(registrable(b.dataset.o)))}</strong>, not the school. Only addresses that end in <strong>${esc(real)}</strong> belong to it — here, <code>${esc(realOpt)}</code>. <button type="button" id="next">Next</button>`;
    $('#next').onclick = () => { q.round++; nextQuestion(); };
    $('#next').focus();
  }));
}

// ---------- census charts ----------
function bars(el, rows, fmt) {
  const max = Math.max(...rows.map(r => r.v)) || 1;
  el.innerHTML = `<div class="bars">${rows.map(r => `<div class="bar-row"><span class="bl">${esc(r.k)}</span><span class="bt"><span style="width:${(100 * r.v / max).toFixed(1)}%"></span></span><span class="bv">${fmt(r)}</span></div>`).join('')}</div>`;
}
function renderCensus(c) {
  const h = c.headline;
  $('#census-lede').innerHTML = `Scanned ${esc(c.scannedOn)} with rules v${esc(c.rulesVersion)}: <strong>${h.schools}</strong> schools with 20,000+ students (NCES IPEDS 2024), <strong>${h.generated.toLocaleString()}</strong> look-alike names checked. <strong>${h.live.toLocaleString()}</strong> exist. <strong>${h.schoolsWithWarn}</strong> schools have at least one "warn first" look-alike (<strong>${h.warn.toLocaleString()}</strong> in total, ${h.warnMail.toLocaleString()} of them able to receive email). <strong>${h.schoolsWithOwn}</strong> schools own at least one defensive copy of their own name.`;
  bars($('#chart-kinds'), c.kinds.map(k => ({ k: k.label, v: k.liveShare, n: k.live })), r => `${(100 * r.v).toFixed(1)}% (${r.n.toLocaleString()})`);
  bars($('#chart-hist'), c.hist.map(b => ({ k: b.bin, v: b.schools })), r => `${r.v}`);
  const tb = $('#census-table tbody');
  const order = { warn: (a, b) => b.warn - a.warn || b.live - a.live, live: (a, b) => b.live - a.live || b.warn - a.warn, name: (a, b) => a.name.localeCompare(b.name) };
  const draw = f => { const key = $('#census-sort').value; tb.innerHTML = c.schools.filter(s => !f || (s.name + s.domain).toLowerCase().includes(f)).sort(order[key] || order.warn).map(s => `<tr><td>${esc(s.name)}</td><td><code>${esc(s.domain)}</code></td><td>${s.live}</td><td>${s.warn}</td><td>${s.mail}</td><td>${s.own}</td></tr>`).join(''); };
  draw('');
  const redraw = () => draw($('#census-filter').value.trim().toLowerCase());
  $('#census-filter').addEventListener('input', redraw);
  $('#census-sort').addEventListener('change', redraw);
}

// ---------- measured accuracy ----------
fetch('data/eval_summary.json').then(r => r.json()).then(e => {
  const rows = e.rows.map(r => `<tr><td>${esc(r.method)}</td><td>${r.flaggedPerSchool.toFixed(1)}</td><td>${r.kept} of ${e.positivesSampled}</td><td>${(100 * r.precision).toFixed(1)}%</td></tr>`).join('');
  $('#acc-table').innerHTML = `<table><thead><tr><th>Method</th><th>Names flagged per school</th><th>Pages aimed at a school it kept (sample)</th><th>Precision</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="limits">${esc(e.note)}</p>`;
  if (e.freezeCommit) $('#freeze-commit').textContent = e.freezeCommit;
}).catch(() => { $('#acc-table').textContent = 'Evaluation file missing.'; });
