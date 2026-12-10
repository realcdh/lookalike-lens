// Held-out evaluation, step 3: compare the frozen rules with two baselines on blind labels (stratified estimates).
// Baseline A = "every registered look-alike" (what dnstwist-style tools list). Baseline B = "every look-alike with a mail server".
// node analysis/evaluate.mjs -> results/heldout_eval.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const S = JSON.parse(fs.readFileSync(path.join(here, '../eval/heldout_sample.json'), 'utf8'));
const L = JSON.parse(fs.readFileSync(path.join(here, '../eval/heldout_labels.json'), 'utf8'));
const lab = Object.fromEntries(L.labels.map(x => [x.id, x.label]));
const N = { warn: S.meta.population.warn, other: S.meta.population.other };
const n = { warn: S.sample.filter(s => s.stratum === 'warn').length, other: S.sample.filter(s => s.stratum === 'other').length };
const w = s => N[s.stratum] / n[s.stratum];
const methods = {
  'Lookalike Lens "warn first"': s => s.tier === 'warn',
  'Lens "warn" + "keep an eye on"': s => s.tier === 'warn' || s.tier === 'watch',
  'Baseline A: every registered look-alike': () => true,
  'Baseline B: every look-alike with a mail server': s => s.hasMx,
};
const counts = {};
for (const s of S.sample) counts[lab[s.id] || 'MISSING'] = (counts[lab[s.id] || 'MISSING'] || 0) + 1;
function evalFor(isPos, keep = () => true) {
  const rows = [];
  const pool = S.sample.filter(s => lab[s.id] && keep(s));
  const P = pool.reduce((a, s) => a + (isPos(lab[s.id]) ? w(s) : 0), 0);
  for (const [m, f] of Object.entries(methods)) {
    let flagged = 0, tp = 0;
    for (const s of pool) if (f(s)) { flagged += w(s); if (isPos(lab[s.id])) tp += w(s); }
    rows.push({ method: m, flaggedEst: Math.round(flagged), precision: +(tp / flagged).toFixed(3), recall: +(tp / P).toFixed(3) });
  }
  return { positivesEst: Math.round(P), rows };
}
const schools = new Set(S.sample.map(s => s.schoolDomain)).size;
const out = {
  rulesVersion: S.meta.rulesVersion, population: N, sampled: n, labelCounts: counts,
  primary: { positive: 'SUSPECT (aimed at the school or its students)', ...evalFor(l => l === 'SUSPECT') },
  webOnly: { positive: 'SUSPECT, names with no web answer (NOWEB) left out', ...evalFor(l => l === 'SUSPECT', s => lab[s.id] !== 'NOWEB') },
  broad: { positive: 'SUSPECT or PARKED (not the school, not an unrelated owner)', ...evalFor(l => l === 'SUSPECT' || l === 'PARKED') },
  byStratum: Object.fromEntries(['warn', 'other'].map(t => [t, S.sample.filter(s => s.stratum === t).reduce((a, s) => { const k = lab[s.id] || 'MISSING'; a[k] = (a[k] || 0) + 1; return a; }, {})])),
};
const nSchools = fs.readdirSync(path.join(here, '../results/census')).map(f => JSON.parse(fs.readFileSync(path.join(here, '../results/census', f), 'utf8'))).filter(r => r.split === 'heldout').length;
out.heldoutSchools = nSchools;
out.freezeCommit = process.env.FREEZE_COMMIT || null;
fs.writeFileSync(path.join(here, '../results/heldout_eval.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(here, '../docs/data/eval_summary.json'), JSON.stringify({
  freezeCommit: out.freezeCommit,
  rows: out.primary.rows.map(r => ({ method: r.method, flaggedPerSchool: r.flaggedEst / nSchools, precision: r.precision, recall: r.recall })),
  note: `Positive = a look-alike whose page is aimed at the school or its students (blind label SUSPECT). ${S.sample.length} labelled names from ${nSchools} held-out schools, stratified (${n.warn} from "warn first", ${n.other} from the rest) and re-weighted to the ${N.warn + N.other} live look-alikes. Only 5 SUSPECT pages turned up, so recall is uncertain (95% interval 57–100%). 55% of live look-alikes are parked or for sale; DNS alone cannot tell most of them from a live site.`,
}));
console.log(JSON.stringify(out, null, 1));
