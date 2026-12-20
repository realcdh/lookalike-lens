# Lookalike Lens

**See the fake versions of your school's web address that are live right now, and learn to read a link before you log in.**

Competition type: **Technical Competition** · Track #1 — Hackathon Competition, General Build · 305 CodeFest Edition December 2026 (Session B, virtual)
Theme alignment: **Cybersecurity** (finds phishing-ready look-alike domains) · **Education** (link reading habit + quiz built from live data) · **Beginner friendly** (one input box, plain-English verdicts)

| | Link |
|---|---|
| Live app | https://realcdh.github.io/lookalike-lens/ |
| Repository (fork of the 305 CodeFest starter project) | https://github.com/realcdh/lookalike-lens |
| 10-minute feature demo (MP4) | https://youtu.be/hoHpOy54rLA |
| 5-minute backup demo (MP4) | https://youtu.be/AOuInbC6a5Y |
| Slides (Google Slides) · exported deck | https://docs.google.com/presentation/d/1HT2dZtcJygTrsScU9s3UvIdimixwmbWE/edit?usp=sharing · [`presentation/lookalike_lens_slides.pptx`](presentation/lookalike_lens_slides.pptx) · [`presentation/lookalike_lens_slides.pdf`](presentation/lookalike_lens_slides.pdf) |
| Measured results | [`results/RESULTS.md`](results/RESULTS.md) |

![Scan of fiu.edu](presentation/screenshot_1.png)

## Problem

`.edu` can only be registered by accredited U.S. colleges, so a phisher cannot buy a fake `.edu` name. They buy the school's name under
another ending (`fiu.academy`), glue `edu` into it (`fiu-edu.com`), or add a service word (`fiuverify.com`). Students read the start of an
address, where the school's name sits; the owner is at the end. School IT teams rarely see the whole list.

On 2026-12-10, 83 look-alikes of `fiu.edu` existed in DNS. Six were built to look like FIU's address and had a website or mail server
running, five of them with their own mail server; one (`fiuverify.com`) was registered 206 days earlier.

## What it does

1. **Scan a school.** Type a domain. The app generates 332–899 look-alike names (median 422), asks live DNS which ones exist, reads their mail, name-server,
   web and SPF records, looks up registration dates (RDAP), and sorts them: **Warn first · Keep an eye on · Probably someone else · Your school's own.**
   Every row says what the trick is and why it got its verdict.
2. **Check a link.** Paste a link; it is split into "who owns it" (green) and "words the owner picked" (grey). Punycode (`xn--`) is flagged.
3. **Spot the fake.** A five-question quiz whose wrong answers are look-alikes that exist today.
4. **Tell IT.** A ready-to-send report for the school's security team with defanged addresses (`fiu-edu[.]com`). The app sends nothing.
5. **Census.** Charts and a searchable, sortable table for 209 large U.S. colleges and universities (longest "warn first" lists first).

## How it works

```
docs/engine.js   one file, used by the web app and by the Node census scripts
  generate()     other endings · "edu" glued in · 31 service words · typos/bit flips/look-alike letters · Cyrillic (own punycode encoder)
  doh()          DNS-over-HTTPS to Cloudflare and Google (JSON API, CORS), alternating, with retries
  classify()     same MX host / NS under the school / same web IP / SPF naming the school / brand-protection DNS  -> school's own
                 parking or for-sale name servers -> parked · own MX -> can email · A record -> live site · else dormant
  rdap()         registration date via the IANA RDAP bootstrap and registry servers
  tier()         how hard the name points at the school x what is running x age
docs/app.js      UI (vanilla JS, no build step) · docs/style.css
analysis/        census, RDAP enrichment, held-out sampling, blind-label evaluation, dnstwist comparison
results/         stored DNS answers for 209 schools, stats, RESULTS.md
tests/           unit tests (no network)
```

No server, no account, no tracking. The browser sends DNS questions to Cloudflare/Google and RDAP questions to registries; it never
opens a look-alike site.

## Results (held-out schools, rules frozen first)

| Method | Names flagged per school | Pages aimed at a school kept (of 11) |
|---|---|---|
| Lookalike Lens "warn first" | 6.2 | 11 |
| Every registered look-alike (a plain list) | 64.3 | 11 |
| Every look-alike with a mail server | 30.3 | 9 |

Every one of the 665 "warn first" names and 450 random others from 108 held-out schools, labelled by two blind labellers (κ = 0.952).
About half of live look-alikes are parked or for sale and only about 1 in 625 is a page aimed at the school or its students, so a plain
list buries the few that matter. All 11 such pages, 6 of them impersonating the school (a "UCSB Canvas" login page, a "Secure Document
Portal, Office of the Registrar" for Phoenix), were in "warn first". The 450 names outside it had none, which still allows up to 0.7%
of them (about 42 names) to be missed.
dnstwist, even given our endings and service words, finds 18% of the "warn first" names. Protocol, failures and what was dropped:
[`results/RESULTS.md`](results/RESULTS.md).

## Run it

```bash
# the web app (any static server)
cd docs && python3 -m http.server 8000   # open http://localhost:8000

# tests (Node 18+)
node --test tests/*.test.mjs

# reproduce the census and evaluation (Node 18+, Python 3)
python3 analysis/build_universities.py HD2024.zip     # NCES IPEDS file, see Data below
node analysis/census.mjs dev 4 && node analysis/census.mjs heldout 4
node analysis/enrich_rdap.mjs all 4
node analysis/summarize.mjs all
node analysis/sample_and_fetch.mjs                    # then two labellers label eval/heldout_evidence.json per eval/LABELING_GUIDE.md
FREEZE_COMMIT=16941d6 node analysis/evaluate.mjs      # merges heldout_labels_A/B.json
python3 -I analysis/dnstwist_names.py <dnstwist wheel> default && node analysis/compare_dnstwist.mjs
python3 -I analysis/dnstwist_names.py <dnstwist wheel> tuned && node analysis/compare_dnstwist.mjs tuned
```

## Team and contributions

Solo entry (GitHub: realcdh) — idea, engine, web app, census, evaluation, slides and videos.

## Built with

JavaScript (ES modules, Node 24 for analysis), HTML/CSS, Python 3 (IPEDS parsing, slides), Playwright (demo recording), GitHub Pages.

## Citations

- School list: NCES, IPEDS 2024 Institutional Characteristics, Directory information (HD2024), https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip
- DNS: Cloudflare DNS-over-HTTPS JSON API (https://cloudflare-dns.com/dns-query), Google Public DNS JSON API (https://dns.google/resolve)
- Registration dates: IANA RDAP bootstrap (https://data.iana.org/rdap/dns.json) and the registries' RDAP servers
- Baseline only: dnstwist 20250130 (https://github.com/elceef/dnstwist, Apache-2.0) — used to generate a comparison name list, not shipped
- Starter template: HACKUNIVERSITYWORLDWIDE/starter-hackathon-project (this repository is its fork)
- AI use: built with Claude (Anthropic) as a coding assistant: it wrote most of the code, tests and text under my direction and review.
  Two Claude models (Sonnet, Opus) were the blind labellers of the held-out evidence (see `eval/LABELING_GUIDE.md`); no human labelled it.
  The app itself uses no AI. Every number comes from the scripts in this repository.

## Limits

DNS shows what is set up, not intent: a live look-alike can be an honest business. Parked/for-sale pages on ordinary hosting look like
live sites. `.co`, `.io`, `.me` and `.us` have no RDAP server in the IANA bootstrap, so no registration date. Results change daily; the census is a snapshot from
2026-12-10. All 11 aimed pages in the evaluation were in "warn first", but 0 of the 450 sampled names outside it still allows up to 0.66% of those names (about 42) to be missed, so recall is only known to be at least about 21%. The labellers were language models. Not yet tested with students or with a screen reader.

## Licence

MIT — see [LICENSE](LICENSE).
