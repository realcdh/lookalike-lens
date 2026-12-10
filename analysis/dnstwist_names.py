"""Baseline name lists from dnstwist for every held-out school.
Usage: python3 -I analysis/dnstwist_names.py <path-to-dnstwist-20250130 wheel> [default|tuned]
  default -> analysis/dnstwist_names.json        (default fuzzers, no dictionaries)
  tuned   -> analysis/dnstwist_names_tuned.json  (same fuzzers + our 17 endings as --tld and our 31 service words + "edu" as --dictionary)
dnstwist: https://github.com/elceef/dnstwist (Apache-2.0), version 20250130, used only to generate names."""
import json, os, re, sys
sys.path.insert(0, sys.argv[1])
import dnstwist  # noqa: E402
mode = sys.argv[2] if len(sys.argv) > 2 else 'default'
here = os.path.dirname(os.path.abspath(__file__))
eng = open(os.path.join(here, '..', 'docs', 'engine.js')).read()
grab = lambda name: re.findall(r"'([a-z]+)'", re.search(name + r"\s*=\s*\[(.*?)\];", eng, re.S).group(1))
kw = {} if mode == 'default' else {'tld_dictionary': grab('TLD_SWAP'), 'dictionary': grab('SERVICE_WORDS') + ['edu']}
unis = [u for u in json.load(open(os.path.join(here, 'universities.json'))) if u['split'] == 'heldout']
out = {}
for u in unis:
    f = dnstwist.Fuzzer(u['domain'], **kw)
    f.generate()
    out[u['domain']] = sorted({d['domain'] for d in f.domains if d['fuzzer'] != '*original'})
tool = 'dnstwist 20250130 default fuzzers' + ('' if mode == 'default' else f" + --tld ({len(kw['tld_dictionary'])} endings) + --dictionary ({len(kw['dictionary'])} words)")
json.dump({'tool': tool, 'names': out}, open(os.path.join(here, 'dnstwist_names.json' if mode == 'default' else 'dnstwist_names_tuned.json'), 'w'))
print(tool, len(out), 'schools', sum(len(v) for v in out.values()), 'names')
