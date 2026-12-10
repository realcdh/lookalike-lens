// node --test tests/   (no network)
import test from 'node:test';
import assert from 'node:assert/strict';
import url from 'node:url';
import * as E from '../docs/engine.js';

test('punycode matches Node URL encoder', () => {
  for (const w of ['bücher', 'fіu', 'аsu', 'münchen-straße', 'ｍｉｔ'.normalize('NFKC'), 'стэнфорд']) {
    assert.equal(`${E.toAsciiLabel(w)}.com`, url.domainToASCII(`${w}.com`), w);
  }
});

test('splitDomain cleans URLs and rejects junk', () => {
  assert.deepEqual(E.splitDomain('https://www.FIU.edu/admissions?x=1'), { domain: 'fiu.edu', label: 'fiu', tld: 'edu' });
  assert.equal(E.splitDomain('localhost'), null);
  assert.equal(E.splitDomain('-bad-.edu'), null);
});

test('generate covers the tricks and never returns the real domain or invalid labels', () => {
  const { candidates } = E.generate('fiu.edu');
  const names = new Set(candidates.map(c => c.name));
  for (const n of ['fiu.com', 'fiu-edu.com', 'fiuedu.com', 'myfiu.com', 'fiu-login.com', 'fiuverify.com', 'wwwfiu.edu', 'fiu.education', 'xn--fu-hoc.com'])
    assert.ok(names.has(n), n);
  assert.ok(!names.has('fiu.edu'));
  assert.equal(names.size, candidates.length, 'no duplicates');
  for (const c of candidates) assert.match(c.name.split('.')[0], /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/);
});

test('registrable picks the owner of a host', () => {
  assert.equal(E.registrable('fiu.edu.account-verify.com'), 'account-verify.com');
  assert.equal(E.registrable('mxa-000c9b01.gslb.pphosted.com'), 'pphosted.com');
  assert.equal(E.registrable('www.bbc.co.uk'), 'bbc.co.uk');
  assert.equal(E.defang('fiu-edu.com'), 'fiu-edu[.]com');
});

const P = { domain: 'fiu.edu', a: new Set(['20.119.0.48']), mxHosts: new Set(['mxa-000c9b01.gslb.pphosted.com']), nsHosts: new Set(['nameserver1.fiu.edu', 'nameserver3.fiu.edu']) };
const rec = o => ({ a: [], mx: [], ns: [], txt: [], ...o });

test('classify: school-owned copies', () => {
  assert.equal(E.classify(rec({ ns: ['nameserver1.fiu.edu'] }), P).cls, 'own');
  assert.equal(E.classify(rec({ mx: [{ host: 'mxa-000c9b01.gslb.pphosted.com' }] }), P).cls, 'own');
  assert.equal(E.classify(rec({ a: ['20.119.0.48'] }), P).cls, 'own');
  assert.equal(E.classify(rec({ txt: ['v=spf1 include:_spf.fiu.edu -all'] }), P).cls, 'own');
  assert.equal(E.classify(rec({ ns: ['ns1.markmonitor.com'] }), P).cls, 'own');
});

test('classify: parked, mail, web, dormant', () => {
  assert.equal(E.classify(rec({ ns: ['ns1.sedoparking.com'], a: ['64.190.63.222'] }), P).cls, 'parked');
  assert.equal(E.classify(rec({ mx: [{ host: 'mx1-hosting.jellyfish.systems' }], a: ['162.0.235.74'] }), P).cls, 'mail');
  assert.equal(E.classify(rec({ mx: [{ host: '' }], a: ['1.2.3.4'] }), P).cls, 'web', 'null MX is not a mail server');
  assert.equal(E.classify(rec({ a: ['1.2.3.4'] }), P).cls, 'web');
  assert.equal(E.classify(rec({}), P).cls, 'dormant');
});

test('tier: intent x activity x age', () => {
  const t = E.splitDomain('fiu.edu');
  const r = o => ({ live: true, name: 'fiu-edu.com', cls: 'mail', kind: 'edu-embed', ...o });
  assert.equal(E.tier(r({}), t), 'warn');
  assert.equal(E.tier(r({ ageYears: 12 }), t), 'watch', 'old strong names drop to watch');
  assert.equal(E.tier(r({ kind: 'tld-swap', ageYears: 1 }), t), 'warn', 'fresh copy under another ending');
  assert.equal(E.tier(r({ kind: 'tld-swap', ageYears: 6 }), t), 'watch');
  assert.equal(E.tier(r({ kind: 'tld-swap', ageYears: 20 }), t), 'noise');
  assert.equal(E.tier(r({ kind: 'typo', sub: 'omission', name: 'fi.com' }), t), 'noise', 'short-name typos collide');
  assert.equal(E.tier(r({ kind: 'typo', sub: 'omission', name: 'iu.edu' }), t), 'noise', 'other .edu = another college');
  assert.equal(E.tier(r({ cls: 'parked' }), t), 'watch');
  assert.equal(E.tier(r({ cls: 'own' }), t), 'own');
  assert.equal(E.tier({ live: false }, t), null);
});
