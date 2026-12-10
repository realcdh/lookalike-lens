// Re-run the current verdict rules on stored DNS answers (+ stored RDAP dates, aged at scan time).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const E = await import(path.join(here, '../docs/engine.js'));
// Only names the CURRENT generator still produces are kept (the census may have probed a few more while rules were tuned on dev).
export function candidatesOf(domain) { return new Map(E.generate(domain).candidates.map(c => [c.name, c])); }
export function reclassify(rec) {
  const cand = candidatesOf(rec.domain);
  const P = { domain: rec.domain, a: new Set(rec.profile.a), mxHosts: new Set(rec.profile.mx), nsHosts: new Set(rec.profile.ns) };
  const target = E.splitDomain(rec.domain);
  const now = Date.parse(rec.scannedAt);
  return rec.live.filter(x => cand.has(x.name)).map(x0 => {
    const c = cand.get(x0.name);
    const x = { ...x0, kind: c.kind, sub: c.sub, how: c.how, display: c.display };
    const r = { ...x, mx: x.mx.map(h => ({ host: h })), txt: x.spf };
    const v = E.classify(r, P);
    const out = { ...x, live: true, cls: v.cls, reasons: v.reasons };
    const info = rec.rdap?.[x.name];
    if (info) { out.registered = info.registered; out.registrar = info.registrar; out.ageYears = E.ageYearsOf(info.registered, now); }
    out.intent = E.intent(out, target);
    out.tier = E.tier(out, target);
    return out;
  });
}
