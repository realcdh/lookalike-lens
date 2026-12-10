// Coverage: which live look-alikes does dnstwist's name list find, compared with ours? (held-out schools)
// node analysis/compare_dnstwist.mjs [tuned]  -> results/dnstwist_compare.json | results/dnstwist_compare_tuned.json
// Names only dnstwist generates are probed here with the same DNS code; verdicts use the same frozen rules.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const E = await import(path.join(here, '../docs/engine.js'));
const { reclassify } = await import(path.join(here, 'reclassify.mjs'));
const TUNED = process.argv[2] === 'tuned';
const D = JSON.parse(fs.readFileSync(path.join(here, TUNED ? 'dnstwist_names_tuned.json' : 'dnstwist_names.json'), 'utf8'));
const dir = path.join(here, '../results/census');
const cache = path.join(here, '../results/dnstwist_extra_probe.json');
const extra = fs.existsSync(cache) ? JSON.parse(fs.readFileSync(cache, 'utf8')) : {};
let tot = { oursLive: 0, dtLive: 0, dtLiveNotOurs: 0, dtLiveEdu: 0, dtOnlyEdu: 0, oursWarn: 0, oursWarnInDt: 0, dtNames: 0, oursNames: 0, schools: 0 };
for (const [domain, names] of Object.entries(D.names)) {
  const f = path.join(dir, `${domain}.json`);
  if (!fs.existsSync(f)) continue;
  const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
  const target = E.splitDomain(domain);
  const ours = new Map(reclassify(rec).map(x => [x.name, x]));
  const oursAll = new Set(E.generate(domain).candidates.map(c => c.name));
  const P = await E.profileReal(domain);
  const todo = names.filter(n => !oursAll.has(n) && !(n in extra));
  let i = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < todo.length) { const n = todo[i++]; const r = await E.probe(n); extra[n] = r.live ? { live: true, cls: E.classify(r, P).cls } : { live: r.live }; } }));
  const dtLive = names.filter(n => ours.has(n) || extra[n]?.live);
  tot.schools++; tot.dtNames += names.length; tot.oursNames += oursAll.size;
  tot.oursLive += ours.size; tot.dtLive += dtLive.length;
  tot.dtLiveNotOurs += dtLive.filter(n => !oursAll.has(n)).length;
  tot.dtLiveEdu += dtLive.filter(n => n.endsWith('.edu')).length;
  tot.dtOnlyEdu += dtLive.filter(n => !oursAll.has(n) && n.endsWith('.edu')).length;
  const warn = [...ours.values()].filter(x => x.tier === 'warn');
  tot.oursWarn += warn.length; tot.oursWarnInDt += warn.filter(x => names.includes(x.name)).length;
}
fs.writeFileSync(cache, JSON.stringify(extra));
const out = { tool: D.tool, ...tot, dtLiveEduShare: +(tot.dtLiveEdu / tot.dtLive).toFixed(3), oursWarnFoundByDtShare: +(tot.oursWarnInDt / tot.oursWarn).toFixed(3) };
fs.writeFileSync(path.join(here, TUNED ? '../results/dnstwist_compare_tuned.json' : '../results/dnstwist_compare.json'), JSON.stringify(out, null, 1));
console.log(out);
