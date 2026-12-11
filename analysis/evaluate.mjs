// Held-out evaluation, step 3: merge the two blind labellers, then compare the frozen rules with two baselines (stratified estimates).
// Baseline A = every registered look-alike our generator finds (a plain list). Baseline B = every look-alike with a mail server.
// node analysis/evaluate.mjs -> eval/heldout_labels.json (consensus) + results/heldout_eval.json + docs/data/eval_summary.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const rd = f => JSON.parse(fs.readFileSync(path.join(here, '..', f), 'utf8'));
const S = rd('eval/heldout_sample.json');
const A = Object.fromEntries(rd('eval/heldout_labels_A.json').labels.map(x => [x.id, x.label]));
const B = Object.fromEntries(rd('eval/heldout_labels_B.json').labels.map(x => [x.id, x.label]));
// consensus: agreement, else labeller B; a disagreement is kept on record
const ids = S.sample.map(s => s.id);
const lab = Object.fromEntries(ids.map(i => [i, A[i] === B[i] ? A[i] : B[i]]));
const disagree = ids.filter(i => A[i] !== B[i]).map(i => ({ id: i, A: A[i], B: B[i], final: lab[i] }));
const labels = [...new Set([...Object.values(A), ...Object.values(B)])];
const po = 1 - disagree.length / ids.length;
const cnt = o => labels.map(l => ids.filter(i => o[i] === l).length);
const pe = cnt(A).reduce((a, x, k) => a + x * cnt(B)[k], 0) / ids.length ** 2;
const kappa = +((po - pe) / (1 - pe)).toFixed(3);
fs.writeFileSync(path.join(here, '../eval/heldout_labels.json'), JSON.stringify({ labeller: 'consensus of blind labellers A and B (B on disagreement)', kappa, disagree, labels: ids.map(i => ({ id: i, label: lab[i] })) }, null, 1));

const N = S.meta.population;
const n = { warn: S.sample.filter(s => s.stratum === 'warn').length, other: S.sample.filter(s => s.stratum === 'other').length };
const w = s => N[s.stratum] / n[s.stratum];
const methods = {
  'Lookalike Lens "warn first"': s => s.tier === 'warn',
  'Lens "warn" + "keep an eye on"': s => s.tier === 'warn' || s.tier === 'watch',
  'Baseline A: every registered look-alike': () => true,
  'Baseline B: every look-alike with a mail server': s => s.hasMx,
};
const AIMED = l => l === 'IMPERSONATES' || l === 'TARGETS_STUDENTS';
function evalFor(isPos) {
  const P = S.sample.reduce((a, s) => a + (isPos(lab[s.id]) ? w(s) : 0), 0);
  const rows = Object.entries(methods).map(([m, f]) => {
    let flagged = 0, tp = 0;
    for (const s of S.sample) if (f(s)) { flagged += w(s); if (isPos(lab[s.id])) tp += w(s); }
    const kept = S.sample.filter(s => f(s) && isPos(lab[s.id])).length;
    return { method: m, flaggedEst: Math.round(flagged), precision: +(tp / flagged).toFixed(4), recall: P ? +(tp / P).toFixed(3) : null, keptSampled: kept };
  });
  return { positivesEst: +P.toFixed(1), positivesSampled: S.sample.filter(s => isPos(lab[s.id])).length, rows };
}
// exact (Clopper-Pearson) one-sided 95% upper bound for k of m
const binomCdf = (k, m, p) => { let s = 0, t = (1 - p) ** m; for (let i = 0; i <= k; i++) { s += t; t *= (m - i) / (i + 1) * p / (1 - p); } return s; };
const upper = (k, m) => { let lo = k / m, hi = 1; for (let it = 0; it < 60; it++) { const mid = (lo + hi) / 2; binomCdf(k, m, mid) > 0.05 ? lo = mid : hi = mid; } return hi; };
const otherPos = S.sample.filter(s => s.stratum === 'other' && AIMED(lab[s.id])).length;
const warnPos = S.sample.filter(s => s.stratum === 'warn' && AIMED(lab[s.id])).length;
const ub = upper(otherPos, n.other);
const shares = {};
for (const s of S.sample) shares[lab[s.id]] = (shares[lab[s.id]] || 0) + w(s);
const tot = N.warn + N.other;
const nSchools = fs.readdirSync(path.join(here, '../results/census')).map(f => rd(`results/census/${f}`)).filter(r => r.split === 'heldout').length;
const out = {
  rulesVersion: S.meta.rulesVersion, guide: 'v2', population: N, sampled: n, heldoutSchools: nSchools, kappa, disagreements: disagree.length,
  labelCounts: Object.fromEntries(labels.map(l => [l, ids.filter(i => lab[i] === l).length])),
  weightedShare: Object.fromEntries(Object.entries(shares).map(([k, v]) => [k, +(v / tot).toFixed(4)])),
  aimed: { positive: 'IMPERSONATES or TARGETS_STUDENTS (page aimed at the school or its students)', ...evalFor(AIMED) },
  impersonates: { positive: 'IMPERSONATES only', ...evalFor(l => l === 'IMPERSONATES') },
  missedBound: { otherSampled: n.other, otherPositives: otherPos, upper95: +ub.toFixed(4), upperNames: Math.round(ub * N.other),
    warnPositivesEst: +(warnPos / n.warn * N.warn).toFixed(1), recallLower95: +((warnPos / n.warn * N.warn) / (warnPos / n.warn * N.warn + ub * N.other)).toFixed(3) },
  byStratum: Object.fromEntries(['warn', 'other'].map(t => [t, S.sample.filter(s => s.stratum === t).reduce((a, s) => { a[lab[s.id]] = (a[lab[s.id]] || 0) + 1; return a; }, {})])),
  freezeCommit: process.env.FREEZE_COMMIT || null,
};
fs.writeFileSync(path.join(here, '../results/heldout_eval.json'), JSON.stringify(out, null, 1));
const pct = x => `${(100 * x).toFixed(0)}%`;
fs.writeFileSync(path.join(here, '../docs/data/eval_summary.json'), JSON.stringify({
  freezeCommit: out.freezeCommit,
  positivesSampled: out.aimed.positivesSampled,
  rows: out.aimed.rows.map(r => ({ method: r.method, flaggedPerSchool: r.flaggedEst / nSchools, precision: r.precision, kept: r.keptSampled })),
  note: `Positive = a page aimed at the school or its students (blind labels IMPERSONATES or TARGETS_STUDENTS). ${ids.length} live look-alikes from ${nSchools} held-out schools (${n.warn} from "warn first", ${n.other} random others), labelled by two blind labellers (Cohen's kappa ${kappa}) and re-weighted to the ${tot} live look-alikes. ${out.aimed.positivesSampled} such pages turned up (${out.impersonates.positivesSampled} impersonating the school), ${out.missedBound.otherPositives} of them outside "warn first"; the ${n.other} sampled names outside it allow up to ${(100 * ub).toFixed(1)}% of those names (about ${out.missedBound.upperNames}) to be missed (95% bound). ${pct(out.weightedShare.PARKED)} of live look-alikes are parked or for sale.`,
}));
console.log(JSON.stringify(out, null, 1));
