// Held-out evaluation, step 1: stratified sample of live look-alikes (150 the rules put in "warn", 150 the rules did not),
// then fetch each name's web page ONCE from the analysis machine (never from the web app) to give a blind labeller evidence.
// node analysis/sample_and_fetch.mjs  -> eval/heldout_sample.json (+ eval/heldout_evidence.json)
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const E = await import(path.join(here, '../docs/engine.js'));
const { reclassify } = await import(path.join(here, 'reclassify.mjs'));
const dir = path.join(here, '../results/census');
const recs = fs.readdirSync(dir).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))).filter(r => r.split === 'heldout');
let seed = 20261210; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pool = { warn: [], other: [] };
for (const rec of recs) for (const x of reclassify(rec)) pool[x.tier === 'warn' ? 'warn' : 'other'].push({ school: rec.name, schoolDomain: rec.domain, name: x.name, tier: x.tier, cls: x.cls, hasMx: x.mx.some(h => h && h !== '.' && h !== ''), kind: x.kind });
const pick = (arr, n) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const sample = pick([...pick(pool.warn, 150).map(s => ({ ...s, stratum: 'warn' })), ...pick(pool.other, 150).map(s => ({ ...s, stratum: 'other' }))], 300)
  .map((s, i) => ({ id: i + 1, ...s })); // shuffled so ids say nothing about the stratum
const meta = { rulesVersion: E.RULES_VERSION, population: { warn: pool.warn.length, other: pool.other.length }, seed: 20261210, drawnAt: new Date().toISOString() };
fs.mkdirSync(path.join(here, '../eval'), { recursive: true });
fs.writeFileSync(path.join(here, '../eval/heldout_sample.json'), JSON.stringify({ meta, sample }, null, 1));
console.log(meta);
// evidence
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
async function fetchOne(name) {
  for (const scheme of ['https', 'http']) {
    try {
      const { stdout: out } = await run('curl', ['-sSL', '-k', '--max-redirs', '4', '-m', '8', '--max-filesize', '400000', '-A', UA,
        '-w', '\n__META__%{http_code} %{url_effective}', `${scheme}://${name}/`], { encoding: 'latin1', maxBuffer: 2e6 }).catch(e => ({ stdout: e.stdout || '' }));
      if (!out.includes('__META__')) continue;
      const [body, m] = out.split('\n__META__');
      const [code, finalUrl] = m.trim().split(' ');
      if (code === '000') continue;
      const title = (body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      const refresh = body.match(/http-equiv=["']?refresh["']?[^>]*url=([^"'>\s]+)/i)?.[1] || '';
      const text = body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 350);
      const hasPassword = /type=["']?password/i.test(body);
      return { code: Number(code), finalUrl, title, refresh, text, hasPassword };
    } catch { /* try next scheme */ }
  }
  return { code: 0, finalUrl: '', title: '', refresh: '', text: '', hasPassword: false };
}
const evidence = new Array(sample.length);
let i = 0, fin = 0;
await Promise.all(Array.from({ length: 12 }, async () => { while (i < sample.length) { const k = i++; const s = sample[k];
  evidence[k] = { id: s.id, school: s.school, schoolDomain: s.schoolDomain, name: s.name, ...(await fetchOne(s.name)) };
  if (++fin % 50 === 0) console.log('fetched', fin); } }));
fs.writeFileSync(path.join(here, '../eval/heldout_evidence.json'), JSON.stringify(evidence, null, 1));
console.log('evidence', evidence.length);
