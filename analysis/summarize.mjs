// Re-classify every stored census record with the CURRENT engine rules (DNS answers are stored, so verdicts are reproducible)
// and write docs/data/census_summary.json (web app) + results/census_stats.json (numbers quoted in README/RESULTS).
// node analysis/summarize.mjs [dev|heldout|all]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const E = await import(path.join(here, '../docs/engine.js'));
const which = process.argv[2] || 'all';
const dir = path.join(here, '../results/census');
const recs = fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
  .filter(r => which === 'all' || r.split === which).sort((a, b) => a.domain.localeCompare(b.domain));

const { reclassify, candidatesOf } = await import(path.join(here, 'reclassify.mjs'));

const KIND_LABEL = { 'tld-swap': 'Other ending (.com…)', 'edu-embed': '"edu" in the name', 'service-word': 'Service word', typo: 'Typo', 'idn-homoglyph': 'Cyrillic letters' };
const kinds = {};
const schools = [];
let generated = 0, errors = 0;
for (const rec of recs) {
  const live = reclassify(rec);
  const cand = candidatesOf(rec.domain);
  generated += cand.size; errors += rec.errors.filter(n => cand.has(n)).length;
  for (const c of cand.values()) { kinds[c.kind] ??= { generated: 0, live: 0 }; kinds[c.kind].generated++; }
  for (const x of live) kinds[x.kind].live++;
  const c = t => live.filter(x => x.tier === t).length;
  schools.push({ name: rec.name, domain: rec.domain, split: rec.split, generated: cand.size, live: live.length,
    warn: c('warn'), watch: c('watch'), noise: c('noise'), own: c('own'),
    mail: live.filter(x => x.cls === 'mail' && x.tier === 'warn').length,
    warnNames: live.filter(x => x.tier === 'warn').map(x => x.name),
    quiz: live.filter(x => (x.tier === 'warn' || x.tier === 'watch') && !x.name.startsWith('xn--')).map(x => x.name).slice(0, 40) });
}
const sum = k => schools.reduce((s, x) => s + x[k], 0);
const binOf = n => (n === 0 ? '0' : n <= 2 ? '1–2' : n <= 5 ? '3–5' : n <= 10 ? '6–10' : '11+');
const bins = ['0', '1–2', '3–5', '6–10', '11+'];
const out = {
  scannedOn: recs.map(r => r.scannedAt.slice(0, 10)).sort().slice(-1)[0], rulesVersion: E.RULES_VERSION, subset: which,
  headline: { schools: schools.length, generated, errors, live: sum('live'), warn: sum('warn'), warnMail: sum('mail'), watch: sum('watch'),
    own: sum('own'), schoolsWithWarn: schools.filter(s => s.warn > 0).length, schoolsWithOwn: schools.filter(s => s.own > 0).length,
    medianWarn: [...schools].sort((a, b) => a.warn - b.warn)[Math.floor(schools.length / 2)]?.warn ?? 0 },
  kinds: Object.entries(kinds).map(([k, v]) => ({ kind: k, label: KIND_LABEL[k] || k, ...v, liveShare: v.live / v.generated })).sort((a, b) => b.liveShare - a.liveShare),
  hist: bins.map(b => ({ bin: b, schools: schools.filter(s => binOf(s.warn) === b).length })),
  schools: schools.map(({ quiz, warnNames, ...s }) => s),
  quiz: Object.fromEntries(schools.map(s => [s.domain, s.quiz])),
};
if (which === 'all') {
  fs.mkdirSync(path.join(here, '../docs/data'), { recursive: true });
  fs.writeFileSync(path.join(here, '../docs/data/census_summary.json'), JSON.stringify(out));
}
fs.writeFileSync(path.join(here, `../results/census_stats_${which}.json`), JSON.stringify({ ...out, quiz: undefined, schools: schools.map(({ quiz, ...s }) => s) }, null, 1));
console.log(JSON.stringify(out.headline), '\n', out.kinds.map(k => `${k.kind} ${k.live}/${k.generated}`).join(' | '));
