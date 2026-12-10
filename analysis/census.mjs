// Census: scan every school in analysis/universities.json with the same engine the web app uses.
// node analysis/census.mjs [dev|heldout|all] [parallelSchools] — resumable (skips schools already written).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const E = await import(path.join(here, '../docs/engine.js'));
const which = process.argv[2] || 'all';
const par = Number(process.argv[3] || 4);
const unis = JSON.parse(fs.readFileSync(path.join(here, 'universities.json'), 'utf8')).filter(u => which === 'all' || u.split === which);
if (process.argv[4] === 'reverse') unis.reverse(); // a second process can work from the other end
const outDir = path.join(here, '../results/census');
fs.mkdirSync(outDir, { recursive: true });
const keepTxt = t => (/^v=spf1/i.test(t) ? t.slice(0, 300) : null);
let idx = 0;
async function one(u) {
  const file = path.join(outDir, `${u.domain}.json`);
  if (fs.existsSync(file)) return;
  const t0 = Date.now();
  const r = await E.scan(u.domain, { concurrency: 10, withAge: false }); // dates come later from enrich_rdap.mjs, only for names that need them
  const live = r.results.filter(x => x.live).map(x => ({
    name: x.name, display: x.display, kind: x.kind, sub: x.sub, how: x.how, a: x.a, mx: x.mx.map(m => m.host), ns: x.ns,
    spf: x.txt.map(keepTxt).filter(Boolean), cls: x.cls, reasons: x.reasons, intent: x.intent, tier: x.tier,
  }));
  const kinds = {};
  for (const x of r.results) { kinds[x.kind] ??= { generated: 0, live: 0 }; kinds[x.kind].generated++; if (x.live) kinds[x.kind].live++; }
  const rec = { ...u, scannedAt: new Date().toISOString(), rulesVersion: r.rulesVersion, profile: r.profile, generated: r.results.length,
    errors: r.results.filter(x => x.live === null).map(x => x.name), kinds, live };
  fs.writeFileSync(file, JSON.stringify(rec));
  console.log(`${u.domain} gen ${r.results.length} live ${live.length} err ${rec.errors.length} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
async function worker() { while (idx < unis.length) { const u = unis[idx++]; try { await one(u); } catch (e) { console.log('FAIL', u.domain, e.message); } } }
await Promise.all(Array.from({ length: par }, worker));
console.log('done', which);
