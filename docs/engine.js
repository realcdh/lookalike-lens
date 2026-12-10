// Lookalike Lens engine — runs unchanged in the browser and in Node 18+ (global fetch).
// 1) generate(): lookalike names for a school domain
// 2) scanName()/profileReal(): live DNS over HTTPS (Cloudflare / Google JSON APIs, both send CORS headers)
// 3) classify(): DNS-only verdict — the school's own, parked, can-email, live-site, dormant
// Rules were frozen at RULES_VERSION before the held-out run (see results/RESULTS.md).

export const RULES_VERSION = '1.0.0';

// ---------- names ----------
const ADJ = {
  q: 'wa', w: 'qeas', e: 'wrsd', r: 'etdf', t: 'ryfg', y: 'tugh', u: 'yihj', i: 'uojk', o: 'ipkl', p: 'ol',
  a: 'qwsz', s: 'awedxz', d: 'serfcx', f: 'drtgvc', g: 'ftyhbv', h: 'gyujnb', j: 'huikmn', k: 'jiolm', l: 'kop',
  z: 'asx', x: 'zsdc', c: 'xdfv', v: 'cfgb', b: 'vghn', n: 'bhjm', m: 'njk',
  '1': '2q', '2': '13w', '3': '24e', '4': '35r', '5': '46t', '6': '57y', '7': '68u', '8': '79i', '9': '80o', '0': '9p',
};
const ASCII_HOMO = { // shapes that read the same at a glance (dev set: b/d, n/r, a/4, e/3, s/5, t/7, z/2 removed — they mostly hit unrelated words)
  d: ['cl'], g: ['q'], i: ['1', 'l'], l: ['1', 'i'], m: ['rn'], o: ['0'], q: ['g'], u: ['v'], v: ['u'], w: ['vv'], rn: ['m'], cl: ['d'], vv: ['w'],
};
// Cyrillic letters that render like Latin ones in most fonts
const CYRILLIC = { a: 'а', c: 'с', e: 'е', i: 'і', j: 'ј', o: 'о', p: 'р', s: 'ѕ', x: 'х', y: 'у' };
const VOWELS = 'aeiou';

export const TLD_SWAP = ['com', 'net', 'org', 'us', 'co', 'info', 'io', 'app', 'online', 'site', 'xyz', 'me',
  'education', 'college', 'university', 'school', 'academy'];
const EMBED_TLDS = ['com', 'net', 'org', 'us', 'co', 'info', 'online', 'site'];
export const SERVICE_WORDS = ['login', 'portal', 'sso', 'mail', 'webmail', 'canvas', 'my', 'it', 'help', 'helpdesk',
  'support', 'finaid', 'financialaid', 'payroll', 'hr', 'verify', 'secure', 'account', 'password', 'student',
  'students', 'library', 'alumni', 'admissions', 'careers', 'jobs', 'pay', 'bursar', 'scholarship', 'okta', 'duo'];

const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
function validLabel(l) {
  if (!LABEL_RE.test(l)) return false;
  if (l.length >= 4 && l[2] === '-' && l[3] === '-' && !l.startsWith('xn--')) return false;
  return true;
}

export function splitDomain(input) {
  let d = String(input || '').trim().toLowerCase();
  d = d.replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '').replace(/\.$/, '');
  const parts = d.split('.').filter(Boolean);
  if (parts.length < 2) return null;
  const tld = parts[parts.length - 1];
  const label = parts[parts.length - 2];
  if (!validLabel(label) || !/^[a-z]{2,24}$/.test(tld)) return null;
  return { domain: `${label}.${tld}`, label, tld };
}

function* typos(label) {
  const n = label.length;
  for (let i = 0; i < n; i++) {
    yield [label.slice(0, i) + label.slice(i + 1), `letter "${label[i]}" left out`, 'omission'];
    yield [label.slice(0, i) + label[i] + label.slice(i), `letter "${label[i]}" doubled`, 'repetition'];
    if (i < n - 1 && label[i] !== label[i + 1])
      yield [label.slice(0, i) + label[i + 1] + label[i] + label.slice(i + 2), `"${label[i]}${label[i + 1]}" swapped`, 'transposition'];
    for (const k of ADJ[label[i]] || []) {
      yield [label.slice(0, i) + k + label.slice(i + 1), `"${label[i]}" hit as neighbouring key "${k}"`, 'replacement'];
      yield [label.slice(0, i + 1) + k + label.slice(i + 1), `extra neighbouring key "${k}"`, 'insertion'];
    }
    if (VOWELS.includes(label[i])) for (const v of VOWELS) if (v !== label[i])
      yield [label.slice(0, i) + v + label.slice(i + 1), `vowel "${label[i]}" became "${v}"`, 'vowel-swap'];
    if (i > 0) yield [label.slice(0, i) + '-' + label.slice(i), 'hyphen inserted', 'hyphenation'];
    const code = label.charCodeAt(i);
    for (let b = 0; b < 7; b++) {
      const c = String.fromCharCode(code ^ (1 << b));
      if (/[a-z0-9]/.test(c)) yield [label.slice(0, i) + c + label.slice(i + 1), `one flipped bit turns "${label[i]}" into "${c}"`, 'bitsquat'];
    }
  }
  for (const [from, tos] of Object.entries(ASCII_HOMO)) {
    let at = label.indexOf(from);
    while (at !== -1) {
      for (const to of tos) yield [label.slice(0, at) + to + label.slice(at + from.length), `"${from}" drawn as "${to}"`, 'homoglyph'];
      at = label.indexOf(from, at + 1);
    }
  }
  yield [`www${label}`, 'dot after "www" left out', 'missing-dot'];
}

export function generate(domainInput) {
  const t = splitDomain(domainInput);
  if (!t) throw new Error('Type a domain such as fiu.edu');
  const { domain, label, tld } = t;
  const out = new Map();
  const add = (lab, suffix, kind, how, extra = {}) => {
    const name = `${lab}.${suffix}`;
    if (name === domain || out.has(name)) return;
    if (!validLabel(lab)) return;
    out.set(name, { name, kind, how, ...extra });
  };
  for (const s of TLD_SWAP) if (s !== tld) add(label, s, 'tld-swap', `same name under .${s}`);
  for (const s of EMBED_TLDS) {
    add(`${label}${tld}`, s, 'edu-embed', `".${tld}" glued onto the name`);
    add(`${label}-${tld}`, s, 'edu-embed', `"-${tld}" added so it reads like .${tld}`);
    add(`${tld}-${label}`, s, 'edu-embed', `"${tld}-" put in front`);
    add(`${tld}${label}`, s, 'edu-embed', `"${tld}" put in front`);
  }
  for (const w of SERVICE_WORDS) {
    add(`${label}-${w}`, 'com', 'service-word', `"-${w}" added — looks like a school service`);
    add(`${label}${w}`, 'com', 'service-word', `"${w}" added — looks like a school service`);
    add(`${w}-${label}`, 'com', 'service-word', `"${w}-" in front — looks like a school service`);
    add(`${w}${label}`, 'com', 'service-word', `"${w}" in front — looks like a school service`);
    add(`${label}-${w}`, 'net', 'service-word', `"-${w}" added under .net`);
    add(`${label}-${w}`, 'org', 'service-word', `"-${w}" added under .org`);
    add(`${label}${tld}-${w}`, 'com', 'service-word', `"${tld}-${w}" added — reads like a .${tld} service`);
  }
  for (const s of [tld, 'com']) for (const [v, how, sub] of typos(label)) add(v, s, 'typo', how, { sub });
  for (const [i, ch] of [...label].entries()) {
    const cyr = CYRILLIC[ch];
    if (!cyr) continue;
    const uni = label.slice(0, i) + cyr + label.slice(i + 1);
    add(toAsciiLabel(uni), 'com', 'idn-homoglyph', `Latin "${ch}" swapped for a Cyrillic look-alike`, { display: `${uni}.com` });
  }
  return { target: t, candidates: [...out.values()] };
}

// RFC 3492 punycode (encoder only)
export function punycode(input) {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  const cps = Array.from(input).map(c => c.codePointAt(0));
  let n = 128, delta = 0, bias = 72;
  const out = cps.filter(c => c < 0x80).map(c => String.fromCharCode(c));
  const b = out.length; let h = b;
  if (b > 0) out.push('-');
  const adapt = (d, num, first) => {
    d = first ? Math.floor(d / damp) : d >> 1; d += Math.floor(d / num); let k = 0;
    while (d > ((base - tMin) * tMax) >> 1) { d = Math.floor(d / (base - tMin)); k += base; }
    return k + Math.floor(((base - tMin + 1) * d) / (d + skew));
  };
  const digit = d => String.fromCharCode(d + 22 + 75 * (d < 26));
  while (h < cps.length) {
    const m = Math.min(...cps.filter(c => c >= n));
    delta += (m - n) * (h + 1); n = m;
    for (const c of cps) {
      if (c < n) delta++;
      if (c === n) {
        let q = delta;
        for (let k = base; ; k += base) {
          const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
          if (q < t) break;
          out.push(digit(t + ((q - t) % (base - t))));
          q = Math.floor((q - t) / (base - t));
        }
        out.push(digit(q)); bias = adapt(delta, h + 1, h === b); delta = 0; h++;
      }
    }
    delta++; n++;
  }
  return out.join('');
}
export const toAsciiLabel = l => (/^[\x00-\x7f]*$/.test(l) ? l : 'xn--' + punycode(l));

// ---------- DNS over HTTPS ----------
const PROVIDERS = [
  { id: 'cloudflare', url: (n, t) => `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(n)}&type=${t}`, headers: { accept: 'application/dns-json' } },
  { id: 'google', url: (n, t) => `https://dns.google/resolve?name=${encodeURIComponent(n)}&type=${t}`, headers: {} },
];
const TYPE_NUM = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 };
let rr = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function doh(name, type, { tries = 4, fetchImpl = fetch } = {}) {
  let lastErr;
  for (let k = 0; k < tries; k++) {
    const p = PROVIDERS[(rr++) % PROVIDERS.length];
    try {
      const res = await fetchImpl(p.url(name, type), { headers: p.headers });
      if (res.status === 429 || res.status >= 500) { lastErr = new Error(`${p.id} ${res.status}`); await sleep(300 * (k + 1)); continue; }
      const j = await res.json();
      if (j.Status === 2 && k < tries - 1) { lastErr = new Error('SERVFAIL'); continue; } // ask the other resolver once more
      const want = TYPE_NUM[type];
      const answers = (j.Answer || []).filter(a => a.type === want).map(a => a.data);
      return { status: j.Status, answers };
    } catch (e) { lastErr = e; await sleep(300 * (k + 1)); }
  }
  return { status: -1, answers: [], error: String(lastErr) };
}

const host = s => String(s).trim().toLowerCase().replace(/\.$/, '');
const parseMx = d => { const m = String(d).trim().split(/\s+/); return { pref: Number(m[0]), host: host(m[1] || '') }; };
const unquote = s => String(s).replace(/^"|"$/g, '').replace(/"\s*"/g, '');
const TWO_LEVEL = new Set(['co.uk', 'org.uk', 'ac.uk', 'com.au', 'net.au', 'edu.au', 'co.jp', 'com.br', 'com.mx', 'edu.co', 'com.co', 'co.in', 'co.za', 'com.cn', 'com.tr']);
export function registrable(h) {
  const p = host(h).split('.').filter(Boolean);
  if (p.length <= 2) return p.join('.');
  const last2 = p.slice(-2).join('.');
  return TWO_LEVEL.has(last2) ? p.slice(-3).join('.') : last2;
}

export async function lookupAll(name, opts) {
  const [a, mx, ns, txt] = await Promise.all(['A', 'MX', 'NS', 'TXT'].map(t => doh(name, t, opts)));
  return {
    a: a.answers.filter(x => /^\d+\.\d+\.\d+\.\d+$/.test(x)),
    mx: mx.answers.map(parseMx),
    ns: ns.answers.map(host),
    txt: txt.answers.map(unquote),
  };
}

export async function profileReal(domain, opts) {
  const r = await lookupAll(domain, opts);
  return {
    domain,
    a: new Set(r.a),
    mxHosts: new Set(r.mx.map(m => m.host)),
    nsHosts: new Set(r.ns),
    nsReg: new Set(r.ns.map(registrable)),
    raw: r,
  };
}

// Status 0 = the name exists in DNS (registered and delegated). 3 = NXDOMAIN (free or not delegated).
export async function probe(name, opts) {
  const a = await doh(name, 'A', opts);
  if (a.status === 3) return { name, live: false };
  if (a.status === -1) return { name, live: null, error: a.error };
  const rec = await lookupAll(name, opts);
  return { name, live: true, servfail: a.status === 2, ...rec };
}

// ---------- verdict ----------
// Big shared DNS / mail hosts: matching one of these alone says nothing about who owns a name.
const SHARED = new Set(['cloudflare.com', 'awsdns-00.com', 'domaincontrol.com', 'registrar-servers.com', 'googledomains.com',
  'google.com', 'googlemail.com', 'outlook.com', 'azure-dns.com', 'azure-dns.net', 'azure-dns.org', 'azure-dns.info',
  'ultradns.net', 'ultradns.com', 'ultradns.org', 'ultradns.biz', 'dnsmadeeasy.com', 'nsone.net', 'akam.net', 'dynect.net',
  'name-services.com', 'worldnic.com', 'wixdns.net', 'squarespacedns.com', 'vercel-dns.com', 'hostgator.com', 'bluehost.com',
  'namecheaphosting.com', 'digitalocean.com', 'linode.com', 'hostinger.com', 'dns-parking.com', 'porkbun.com', 'gandi.net',
  'ovh.net', 'ionos.com', 'ui-dns.com', 'ui-dns.de', 'ui-dns.org', 'ui-dns.biz', 'squarespace.com', 'zoho.com', 'secureserver.net']);
const isShared = reg => SHARED.has(reg) || /^awsdns-\d+\./.test(reg) || /\.awsdns-/.test(reg);
// Name servers and mail hosts run by domain-parking / for-sale marketplaces
export const PARKING = ['sedoparking.com', 'bodis.com', 'parkingcrew.net', 'above.com', 'dan.com', 'undeveloped.com', 'afternic.com',
  'hugedomains.com', 'namebrightdns.com', 'parklogic.com', 'dsredirection.com', 'uniregistrymarket.link', 'smartname.com',
  'fabulous.com', 'ztomy.com', 'rookdns.com', 'cashparking.com', 'parking.reg.ru', 'domainparking.ru', 'dns-parking.com',
  'parkpage.foundationapi.com', 'buydomains.com', 'internettraffic.com', 'trafficzoom.com', 'koaladns.com', 'parked.com',
  'brandbucket.com', 'squadhelp.com', 'atom.com', 'efty.com', 'epik.com', 'domainmarket.com', 'sav.com', 'perfectdomain.com'];
const PARK_SET = new Set(PARKING);
// Registrars' brand-protection DNS (MarkMonitor, CSC, Com Laude, Safenames ...) — used when an owner registers its own look-alikes
export const BRAND_PROTECT = ['markmonitor.com', 'cscdns.net', 'cscdns.uk', 'comlaude-dns.com', 'comlaude-dns.net', 'comlaude-dns.eu',
  'safenames.net', 'lexsynergy.net', 'brandshelter.com', 'nomiq.net', 'corporatedomains.com'];
const BRAND_SET = new Set(BRAND_PROTECT);

export function classify(r, P) {
  const reasons = [];
  const reg = P.domain;
  const nsReg = r.ns.map(registrable);
  const mxHosts = r.mx.map(m => m.host);
  const nullMx = r.mx.length > 0 && r.mx.every(m => m.host === '' || m.host === '.');
  const spf = r.txt.filter(t => /^v=spf1/i.test(t));
  // the school's own (defensive registration)
  if (r.ns.some(h => h === reg || h.endsWith('.' + reg))) reasons.push(`its name servers live under ${reg}`);
  if (mxHosts.some(h => P.mxHosts.has(h))) reasons.push(`it hands email to the same mail server as ${reg}`);
  if (mxHosts.some(h => h === reg || h.endsWith('.' + reg))) reasons.push(`its mail goes to ${reg}`);
  if (r.a.some(ip => P.a.has(ip))) reasons.push(`it points to the same web server as ${reg}`);
  if (spf.some(t => t.toLowerCase().includes(reg))) reasons.push(`its email policy (SPF) names ${reg}`);
  const sameNs = r.ns.length >= 2 && r.ns.length === P.nsHosts.size && r.ns.every(h => P.nsHosts.has(h));
  if (sameNs && !nsReg.some(isShared)) reasons.push(`it uses exactly the same name servers as ${reg}`);
  if (nsReg.some(x => BRAND_SET.has(x))) reasons.push('its DNS is run by a brand-protection registrar');
  if (reasons.length) return { cls: 'own', reasons };
  if (nsReg.some(x => PARK_SET.has(x)) || mxHosts.some(h => PARK_SET.has(registrable(h)))) {
    return { cls: 'parked', reasons: ['its name servers belong to a domain-parking or for-sale service'] };
  }
  if (r.mx.length && !nullMx) {
    const why = [`it has a mail server (${mxHosts[0]}) that is not ${reg}'s`];
    if (spf.some(t => /\s\+?(a|mx|include:|ip4:|ip6:)/i.test(t))) why.push('its SPF record allows sending email');
    return { cls: 'mail', reasons: why };
  }
  if (r.a.length) return { cls: 'web', reasons: [`it answers with a web server address (${r.a[0]}) that is not ${reg}'s`] };
  return { cls: 'dormant', reasons: [nullMx ? 'registered, and it says it never receives email' : 'registered, but no website or mail server right now'] };
}

// How hard a name points at this school (independent of what is running on it)
export function intent(c, target) {
  if (c.kind === 'edu-embed' || c.kind === 'service-word' || c.kind === 'idn-homoglyph') return 'strong';
  if (c.kind === 'typo' && c.sub === 'missing-dot') return 'strong';
  if (c.kind === 'typo' && c.sub === 'homoglyph') {
    const lab = c.name.split('.')[0];
    if (/[01]/.test(lab) && !/[01]/.test(target.label)) return 'strong'; // digit standing in for a letter: rarely an honest name
    return target.label.length >= 5 ? 'medium' : 'weak';
  }
  if (c.kind === 'tld-swap') return 'medium';
  return target.label.length >= 8 ? 'medium' : 'weak'; // typos of short names mostly hit unrelated owners
}
// Does a registration date matter for this name? (used to limit RDAP lookups)
export const needsAge = (r, target) => r.live && r.cls !== 'own' && !(target.tld === 'edu' && r.name.endsWith('.edu')) && intent(r, target) !== 'weak';

// Final ordering for a student: warn (act now) > watch > noise > own
export function tier(r, target) {
  if (!r.live) return null;
  if (r.cls === 'own') return 'own';
  if (target.tld === 'edu' && r.name.endsWith('.edu')) return 'noise'; // .edu is restricted to accredited US colleges: another real school
  const it = intent(r, target);
  const age = typeof r.ageYears === 'number' ? r.ageYears : null;
  const active = r.cls === 'mail' || r.cls === 'web';
  if (active && it === 'strong' && !(age !== null && age >= 10)) return 'warn';
  if (active && it === 'medium' && age !== null && age < 3) return 'warn';
  if (it === 'strong' || (it === 'medium' && !(age !== null && age >= 10))) return 'watch';
  return 'noise';
}
export const TIER_INFO = {
  warn: { rank: 0, label: 'Warn first', blurb: 'Built to look like your school\'s address (or a brand-new copy of its name) with a website or email running right now. Check these first; most turn out to be parked or someone else\'s.' },
  watch: { rank: 1, label: 'Keep an eye on', blurb: 'Points at your school but is parked, idle, or old enough that it may be an unrelated business.' },
  noise: { rank: 2, label: 'Probably someone else', blurb: 'Another college (.edu), a plain typo of a short name, or a name registered 10+ years ago.' },
  own: { rank: 3, label: "Your school's own", blurb: 'DNS ties it back to the real school — likely registered to protect students.' },
};

export const CLASS_INFO = {
  mail: { rank: 0, label: 'Can send and receive email', short: 'email-ready' },
  web: { rank: 1, label: 'Live website, not the school', short: 'live site' },
  parked: { rank: 2, label: 'Parked or for sale', short: 'parked' },
  dormant: { rank: 3, label: 'Registered, nothing running', short: 'dormant' },
  own: { rank: 4, label: "Probably the school's own", short: "school's own" },
};

export const defang = name => name.replace(/\.(?=[^.]+$)/, '[.]');

// ---------- registration date (RDAP) ----------
let bootstrap = null;
async function rdapBase(tld, fetchImpl) {
  if (!bootstrap) {
    bootstrap = (async () => {
      const j = await (await fetchImpl('https://data.iana.org/rdap/dns.json')).json();
      const m = {};
      for (const [tlds, urls] of j.services) for (const t of tlds) m[t] = urls.find(u => u.startsWith('https')) || urls[0];
      return m;
    })().catch(() => ({}));
  }
  return (await bootstrap)[tld] || null;
}
export async function rdap(name, { fetchImpl = fetch } = {}) {
  const tld = name.split('.').pop();
  const base = await rdapBase(tld, fetchImpl);
  if (!base) return { registered: null, registrar: null, note: `.${tld} has no public RDAP` };
  for (let k = 0; k < 3; k++) {
    try {
      const res = await fetchImpl(`${base.replace(/\/$/, '')}/domain/${encodeURIComponent(name)}`, { headers: { accept: 'application/rdap+json' } });
      if (res.status === 429) { await sleep(1500 * (k + 1)); continue; }
      if (!res.ok) return { registered: null, registrar: null, note: `RDAP ${res.status}` };
      const j = await res.json();
      const ev = Object.fromEntries((j.events || []).map(e => [e.eventAction, e.eventDate]));
      const reg = (j.entities || []).find(e => (e.roles || []).includes('registrar'));
      const fn = reg && (reg.vcardArray?.[1] || []).find(v => v[0] === 'fn');
      return { registered: ev.registration || null, registrar: fn ? fn[3] : null };
    } catch (e) { await sleep(800 * (k + 1)); }
  }
  return { registered: null, registrar: null, note: 'RDAP unreachable' };
}
export const ageYearsOf = (iso, now = Date.now()) => (iso ? (now - Date.parse(iso)) / (365.25 * 864e5) : null);

// ---------- whole scan ----------
export async function scan(domainInput, { concurrency = 12, onProgress = () => {}, fetchImpl, limit, withAge = true, rdapConcurrency = 3 } = {}) {
  const { target, candidates } = generate(domainInput);
  const opts = fetchImpl ? { fetchImpl } : {};
  const P = await profileReal(target.domain, opts);
  const list = limit ? candidates.slice(0, limit) : candidates;
  const results = new Array(list.length);
  let next = 0, done = 0, live = 0, errors = 0;
  async function worker() {
    while (next < list.length) {
      const i = next++;
      const c = list[i];
      const r = await probe(c.name, opts);
      if (r.live) { live++; Object.assign(r, classify(r, P)); }
      if (r.live === null) errors++;
      results[i] = { ...c, ...r };
      done++;
      onProgress({ phase: 'dns', done, total: list.length, live, errors, last: results[i] });
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, worker));
  if (withAge) {
    const todo = results.filter(r => needsAge(r, target));
    let k = 0, fin = 0;
    const w = async () => {
      while (k < todo.length) {
        const r = todo[k++];
        const info = await rdap(r.name, opts);
        r.registered = info.registered; r.registrar = info.registrar; r.ageYears = ageYearsOf(info.registered);
        onProgress({ phase: 'rdap', done: ++fin, total: todo.length, live, errors });
      }
    };
    await Promise.all(Array.from({ length: Math.min(rdapConcurrency, todo.length) }, w));
  }
  for (const r of results) if (r.live) { r.intent = intent(r, target); r.tier = tier(r, target); }
  return { target, profile: { domain: P.domain, a: [...P.a], mx: [...P.mxHosts], ns: [...P.nsHosts] }, results, rulesVersion: RULES_VERSION };
}
