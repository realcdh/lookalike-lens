# Results — Lookalike Lens

All numbers come from the scripts in `analysis/` run on 2026-12-10 (UTC) with the engine in `docs/engine.js`, rules v1.0.0.
DNS answers are stored in `results/census/*.json`, so every verdict can be recomputed with `node analysis/summarize.mjs`.

## 1. Census: 209 large U.S. universities

Schools: every institution with 20,000+ students in the NCES IPEDS 2024 directory (HD2024, `INSTSIZE = 5`), one row per web domain
→ 209 domains, all `.edu` (`analysis/build_universities.py`).

| | Count |
|---|---|
| Look-alike names generated and checked | 97,653 (no lookup failures) |
| Names that exist in DNS today | 12,932 |
| "Warn first" (aimed at the school + website or mail server running) | 1,182 — median 4 per school |
| … of which can receive email (own MX) | 665 |
| "Keep an eye on" | 2,659 |
| "Your school's own" (DNS ties it to the school) | 276 |
| Schools with at least one "warn first" look-alike | 191 of 209 |
| Schools that own at least one defensive copy | 113 of 209 |

Which tricks are live (share of generated names that exist):

| Trick | Live / generated | Share |
|---|---|---|
| Same name under another ending (`fiu.com`, `fiu.education`) | 1,992 / 3,553 | 56.1% |
| Keyboard typos, bit flips, look-alike letters | 8,555 / 41,470 | 20.6% |
| `edu` glued into the name (`fiu-edu.com`) | 408 / 6,688 | 6.1% |
| Service words (`fiuverify.com`, `myfiu.com`) | 1,977 / 45,353 | 4.4% |
| Cyrillic look-alike letters (punycode) | 0 / 589 | 0% |

FIU (`fiu.edu`, scanned 2026-12-10 08:08 UTC): 377 names, 83 exist, 6 "warn first" (`fiu.academy`, `fiu-edu.com`,
`fiuedu.online`, `myfiu.com`, `fiuverify.com`, `fiupay.com`; 5 with their own mail server), 1 owned by FIU (`fiualumni.com`, same name servers
and web server as `fiu.edu`).

## 2. Held-out evaluation

**Protocol.** Schools were split by IPEDS UNITID parity (FIU forced into the dev half) → 101 dev / 108 held-out. Rules were tuned only
by reading dev-half results and frozen in git commit `16941d6` ("rules v1.0.0 frozen on the dev half before any held-out labels").
Then (`analysis/sample_and_fetch.mjs`, seed 20261210) we drew 150 live look-alikes from the 665 the rules put in "warn first" and
150 from the other 6,274 live held-out look-alikes, shuffled them, and fetched each name's page once with `curl` from the analysis
machine (never from the web app). A separate labeller (Claude Sonnet, instructed by `eval/LABELING_GUIDE.md`) saw only that evidence —
not our verdicts, DNS records or dates — and labelled each OWN / SUSPECT / UNRELATED / PARKED / NOWEB (`eval/heldout_labels.json`).
Estimates are re-weighted to the 6,939 live held-out look-alikes (`analysis/evaluate.mjs`).

**What live look-alikes are** (weighted): parked or for sale 54.8% · unrelated owner 22.9% · no web answer 20.1% ·
the school's own 1.9% · aimed at the school or its students (SUSPECT) 0.3%.

**Finding the few that matter** — positive = SUSPECT:

| Method | Warnings per school | Precision | Recall |
|---|---|---|---|
| Lookalike Lens "warn first" | 6.2 | 3.3% | 100% (5 of 5 sampled) |
| Lens "warn first" + "keep an eye on" | 21.6 | 0.9% | 100% |
| Baseline A: every registered look-alike (what dnstwist-style lists show) | 64.3 | 0.3% | 100% |
| Baseline B: every look-alike with a mail server | 28.5 | 0.3% | 40% |

The "warn first" list is about 10× shorter than baseline A and about 11× more precise, and it kept all 5 sampled SUSPECT pages
(`capellastudent.com`, `berkeleyadmissions.com`, `psu-edu.com`, `nova-portal.net`, `uscstudent.com`). Baseline B, "has a mail
server", missed 3 of the 5.

**Honest reading.** Only 5 positives were found, so recall is uncertain (Wilson 95% interval 57–100%) and precision is low in absolute
terms (3.3%, interval 1.4–7.6%). Most "warn first" names are parked or for-sale pages that DNS alone cannot tell apart from a live site
(84 of the 150 sampled). With "SUSPECT or PARKED" as the positive, "warn first" is only slightly more precise than listing everything
(59.3% vs 55.1%).

## 3. Coverage against dnstwist

dnstwist 20250130 (default fuzzers, no dictionaries) generated 22,713 names for the 108 held-out schools; we checked every one that
our generator does not also produce with the same DNS code (`analysis/compare_dnstwist.mjs`).

| | dnstwist default | Lookalike Lens |
|---|---|---|
| Names per school | 210 | 472 |
| Live look-alikes found | 741 | 6,939 |
| … that are other `.edu` colleges | 87.2% | — (sorted to "probably someone else") |
| Our "warn first" names it also finds | 6.6% | 100% |
| Live names only dnstwist finds | 111 | — |

dnstwist's default list stays inside `.edu`, where only accredited colleges can register, so most of its live hits are other
colleges; the names phishers can actually buy (other endings, `edu` glued in, service words) are outside its default list.

## 4. Rules changed on the dev half (before the freeze)

- Typos of names shorter than 8 letters are "weak": on the dev half they mostly hit unrelated businesses (`fi.com`, `uni.com`).
- A registration older than 10 years demotes a name; a name copied under another ending is "warn first" only if registered < 3 years ago.
- ASCII look-alike letters b/d, n/r, a/4, e/3, s/5, t/7, z/2 were removed (they produced real words such as `url.com`).
- Every other `.edu` name goes to "probably someone else": `.edu` is restricted to accredited U.S. colleges.

## 5. Tried and dropped (after the freeze, not shipped)

- "Farm IPs" — treating an address that hosts look-alikes of many schools as parking. On the held-out sample it removed 32 parked pages
  from "warn first" at a 20-school threshold but also dropped 1 of the 5 SUSPECT pages, so v1.0.0 stays as frozen.

## 6. Known failures

| Case | What happens |
|---|---|
| For-sale pages on ordinary hosting (e.g. `jobsvt.com`, sold through saw.com) | Shown as "live site" in "warn first" — DNS cannot see the "for sale" banner. |
| Short acronyms that are also common words | Many live names, mostly unrelated owners; sorted to "probably someone else" unless they add an education or service word. |
| Endings without public RDAP (`.co`, `.io`, `.me`, `.us`) | No registration date, so copies under these endings stay in "keep an eye on". |
| A school's own copy that uses a different DNS host and mail provider | Not recognised as the school's own (e.g. `supportgcu.com` redirects to the school but has separate DNS). |
| Cyrillic look-alikes | 0 of 589 generated names exist; the check stays because it is cheap. |

## 7. Not tested yet

- With students: no classroom or user test of the quiz or the link checker.
- Screen-reader walk-through of the results list.
