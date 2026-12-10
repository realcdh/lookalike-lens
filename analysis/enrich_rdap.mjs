// Adds registration dates (RDAP) to stored census records for names whose verdict depends on age.
// node analysis/enrich_rdap.mjs [dev|heldout|all] [concurrency]  — resumable, writes rec.rdap[name] = {registered, registrar, note}
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const E = await import(path.join(here, '../docs/engine.js'));
const { reclassify } = await import(path.join(here, 'reclassify.mjs'));
const which = process.argv[2] || 'all';
const conc = Number(process.argv[3] || 4);
const dir = path.join(here, '../results/census');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
let jobs = [];
for (const f of files) {
  const rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  if (which !== 'all' && rec.split !== which) continue;
  const target = E.splitDomain(rec.domain);
  rec.rdap ??= {};
  for (const x of reclassify(rec)) if (E.needsAge(x, target) && !(x.name in rec.rdap)) jobs.push({ f, name: x.name });
}
console.log('lookups', jobs.length);
const got = {};
let i = 0, n = 0;
async function w() {
  while (i < jobs.length) {
    const j = jobs[i++];
    const info = await E.rdap(j.name);
    (got[j.f] ??= {})[j.name] = info;
    if (++n % 100 === 0) { flush(); console.log(n); }
  }
}
function flush() {
  for (const [f, m] of Object.entries(got)) {
    const p = path.join(dir, f);
    const rec = JSON.parse(fs.readFileSync(p, 'utf8'));
    rec.rdap = { ...(rec.rdap || {}), ...m };
    fs.writeFileSync(p, JSON.stringify(rec));
    delete got[f];
  }
}
await Promise.all(Array.from({ length: conc }, w));
flush();
console.log('done', n);
