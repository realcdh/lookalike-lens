# Results — Lookalike Lens

All numbers come from the scripts in `analysis/` run on 2026-12-10 (UTC) with the engine in `docs/engine.js`, rules v1.0.0.
DNS answers are stored in `results/census/*.json`, so every verdict can be recomputed with `node analysis/summarize.mjs`.

## 1. Census: 209 large U.S. colleges and universities

Schools: every institution with 20,000+ students in the NCES IPEDS 2024 directory (HD2024, `INSTSIZE = 5`), one row per web domain
→ 209 domains, all `.edu` (`analysis/build_universities.py`).

| | Count |
|---|---|
| Look-alike names generated and checked | 97,653 (332–899 per school, median 422; no lookup failures) |
| Names that exist in DNS today | 12,932 |
| "Warn first" (name built to look like the school's + website or mail server running) | 1,182 — median 4 per school |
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

**Protocol.** Schools were split by IPEDS UNITID parity (FIU forced into the dev half) → 101 dev / 108 held-out. Rules were tuned
only by reading dev-half results. The freeze commit `16941d6` is the repository's first project commit: the dev-half tuning happened
before it and is listed in § 4, not in git history. After it, `docs/engine.js` changed in one place only, the wording of the
"Warn first" description (no rule). Then (`analysis/sample_and_fetch.mjs`, seed 20261210) we drew 150 live look-alikes from the 665
the rules put in "warn first" and 150 from the other 6,274 live held-out look-alikes, shuffled them, and fetched each name's page once
with `curl` from the analysis machine (never from the web app). Two labellers, Claude Sonnet (A) and Claude Opus (B), each instructed only
by `eval/LABELING_GUIDE.md`, labelled the evidence separately. They saw the school, the look-alike name and the page, never our verdicts,
DNS records or dates. They agreed on 293 of 300 (Cohen's κ = 0.963); the 7 disagreements (none on a positive label) take B's label
(`eval/heldout_labels.json`). Estimates are re-weighted to the 6,939 live held-out look-alikes (`analysis/evaluate.mjs`).

**Re-run (v2).** The first labelling (v1, `eval/heldout_labels_v1.json`) read pages decoded as Latin-1, which garbled non-Latin pages,
and had one positive label. v2 re-fetched the same 300 names with each page decoded by its declared charset and split the positive
label into IMPERSONATES and TARGETS_STUDENTS. Only v2 numbers are reported below.

**What live look-alikes are** (weighted): parked or for sale 52.1% · unrelated owner 21.6% · no web answer 19.5% ·
unreadable 4.7% · the school's own 1.9% · aimed at the school or its students 0.19% (about 1 in 520).

**Pages aimed at the school or its students** (IMPERSONATES or TARGETS_STUDENTS) — 3 in the sample:

| Name (held-out school) | Label | What the page is |
|---|---|---|
| `psu-edu.com` (Penn State) | IMPERSONATES | Copies Penn State's navigation ("Login Portal", "Directory") above unrelated spam |
| `berkeleyadmissions.com` (UC Berkeley) | TARGETS_STUDENTS | Admissions consulting, "not affiliated with" the university |
| `capellastudent.com` (Capella) | TARGETS_STUDENTS | Reviews site, "Independent. Not Capella University" |

| Method | Names flagged per school | Aimed pages kept (of 3 sampled) | Precision |
|---|---|---|---|
| Lookalike Lens "warn first" | 6.2 | 3 | 2.0% |
| Lens "warn first" + "keep an eye on" | 21.6 | 3 | 0.6% |
| Baseline A: every registered look-alike our generator finds | 64.3 | 3 | 0.2% |
| Baseline B: every look-alike with a mail server | 28.5 | 2 | 0.3% |

**Honest reading.** All three aimed pages were in "warn first", a list about 10× shorter than baseline A (the precision gain is the
same fact). The 150 names sampled from outside "warn first" contained none, but 0 of 150 still allows up to 2.0% of those 6,274
names (about 124) to be aimed pages (exact one-sided 95% bound), so recall is not pinned down: it could be as low as about 10%.
Precision is low in absolute terms because most "warn first" names are parked (79 of the 150 sampled) — DNS cannot see a parking
banner on ordinary hosting. None of the three is a live credential-phishing page; phishing pages tend to live for days, and a one-day
snapshot is not built to catch them. What the list does is show the names that are set up to be used that way.

## 3. Coverage against dnstwist

dnstwist 20250130, run on the 108 held-out schools twice: with its default fuzzers, and "tuned" with our 17 endings as `--tld` and
our 31 service words + `edu` as `--dictionary`. Every name our generator does not also produce was checked with the same DNS code
(`analysis/compare_dnstwist.mjs [tuned]`).

| | dnstwist default | dnstwist tuned | Lookalike Lens |
|---|---|---|---|
| Names per school | 210 | 355 | 472 |
| Live look-alikes found | 741 | 1,790 | 6,939 |
| … that are other `.edu` colleges | 87.2% | 36.1% | sorted to "probably someone else" |
| Our "warn first" names it also finds | 6.6% | 18.2% | 100% |
| Live names only dnstwist finds | 111 (all `.edu`) | 112 (all `.edu`) | — |

Even tuned, dnstwist pairs a service word with the school's own ending (`psuverify.edu`) and swaps the ending of the bare name
(`psu.com`), but never does both (`psuverify.com`), and `.edu` names can only be registered by colleges. Every live name only dnstwist
finds is another college's `.edu` domain.

## 4. Rules changed on the dev half (before the freeze)

- Typos of names shorter than 8 letters are "weak": on the dev half they mostly hit unrelated businesses (`fi.com`, `uni.com`).
- A registration older than 10 years demotes a name; a name copied under another ending is "warn first" only if registered < 3 years ago.
- ASCII look-alike letters b/d, n/r, a/4, e/3, s/5, t/7, z/2 were removed (they produced real words such as `url.com`).
- Every other `.edu` name goes to "probably someone else": `.edu` is restricted to accredited U.S. colleges.

## 5. Tried and dropped (after the freeze, not shipped)

- "Farm IPs": treating an address that hosts look-alikes of 20+ schools as parking. On the v1 held-out labels it removed 32 parked
  pages from "warn first" but also dropped 1 page labelled aimed at a school, so v1.0.0 stays as frozen.

## 6. Known failures

| Case | What happens |
|---|---|
| For-sale pages on ordinary hosting (e.g. `jobsvt.com`, sold through saw.com) | Shown as "live site" in "warn first" — DNS cannot see the "for sale" banner. |
| Short acronyms that are also common words | Many live names, mostly unrelated owners; sorted to "probably someone else" unless they add an education or service word. |
| Endings with no RDAP server in the IANA bootstrap (`.co`, `.io`, `.me`, `.us`) | No registration date (WHOIS has one, the app does not read WHOIS), so copies under these endings stay in "keep an eye on". |
| A registry RDAP server that blocks browser (CORS) requests | The browser shows no date for that name, so it can sort differently from the Node census. |
| A school's own copy that uses a different DNS host and mail provider | Not recognised as the school's own (e.g. `supportgcu.com` redirects to the school but has separate DNS). |
| Cyrillic look-alikes | 0 of 589 generated names exist; the check stays because it is cheap. |

## 7. Checked, and not tested yet

- Checked (Playwright, 2026-12-10): at 390 px width the page has no horizontal scroll; every control is reachable with Tab in order
  (skip link, menu, domain box, Scan, examples, link box).
- Not tested: with students (no classroom test of the quiz or the link checker), with a screen reader, or by a human labeller.
