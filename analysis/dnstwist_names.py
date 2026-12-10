"""Baseline name lists from dnstwist (default fuzzers, no dictionaries) for every held-out school.
Usage: python3 -I analysis/dnstwist_names.py <path-to-dnstwist-20250130 wheel>  -> analysis/dnstwist_names.json
dnstwist: https://github.com/elceef/dnstwist (Apache-2.0), version 20250130, used only to generate names."""
import json, os, sys
sys.path.insert(0, sys.argv[1])
import dnstwist  # noqa: E402
here = os.path.dirname(os.path.abspath(__file__))
unis = [u for u in json.load(open(os.path.join(here, 'universities.json'))) if u['split'] == 'heldout']
out = {}
for u in unis:
    f = dnstwist.Fuzzer(u['domain'])
    f.generate()
    out[u['domain']] = sorted({d['domain'] for d in f.domains if d['fuzzer'] != '*original'})
json.dump({'tool': 'dnstwist 20250130 default fuzzers', 'names': out}, open(os.path.join(here, 'dnstwist_names.json'), 'w'))
print(len(out), 'schools', sum(len(v) for v in out.values()), 'names')
