"""IPEDS HD2024 -> analysis/universities.json (institutions with 20,000+ students, INSTSIZE=5).
Source: NCES IPEDS Institutional Characteristics, Directory information (HD2024),
https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip (downloaded 2026-12-10)."""
import csv, json, sys, re, io, zipfile, os, urllib.request

ZIP = sys.argv[1] if len(sys.argv) > 1 else 'HD2024.zip'
with zipfile.ZipFile(ZIP) as z:
    name = [n for n in z.namelist() if n.lower().endswith('.csv')][0]
    rows = list(csv.DictReader(io.TextIOWrapper(z.open(name), encoding='latin-1')))

def domain_of(url):
    d = url.strip().lower()
    d = re.sub(r'^[a-z]+://', '', d).split('/')[0].split('?')[0]
    parts = [p for p in d.split('.') if p]
    return '.'.join(parts[-2:]) if len(parts) >= 2 else None

seen, out = {}, []
for r in rows:
    if r['INSTSIZE'] != '5':
        continue
    unitid = int(r.get('UNITID') or r.get('﻿UNITID') or r[list(r.keys())[0]])
    dom = domain_of(r['WEBADDR'])
    if not dom or dom in seen:
        continue
    seen[dom] = unitid
    split = 'dev' if dom == 'fiu.edu' else ('dev' if unitid % 2 == 0 else 'heldout')
    out.append({'unitid': unitid, 'name': r['INSTNM'], 'domain': dom, 'state': r['STABBR'],
                'control': {'1': 'public', '2': 'private nonprofit', '3': 'private for-profit'}[r['CONTROL']], 'split': split})
out.sort(key=lambda x: x['domain'])
json.dump(out, open(os.path.join(os.path.dirname(__file__), 'universities.json'), 'w'), indent=1)
print(len(out), 'domains;', sum(x['split'] == 'dev' for x in out), 'dev /', sum(x['split'] == 'heldout' for x in out), 'held-out;',
      sum(not x['domain'].endswith('.edu') for x in out), 'not .edu')
