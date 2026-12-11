# Lookalike Lens

**Elevator pitch:** Type your school's domain and see which fake copies of it exist right now, which of them can already send email, and how to read a link before you log in.

**Competition type:** Technical · Track #1 General Build · Session B (virtual)

## Inspiration

A phisher can't buy a fake `.edu`, since only accredited U.S. colleges can register one. So they buy the school's name somewhere else: `fiu.academy`, `fiu-edu.com`, `fiuverify.com`. Students read an address from the left, and the school's name sits on the left. The owner sits on the right.

On 10 December 2026, 83 look-alikes of `fiu.edu` were live in DNS. Six were built to look like FIU's address and had a website or mail server running, and five of those could receive email. `fiuverify.com` had been registered 206 days earlier. I wanted a page that shows that list to a student in 20 seconds and tells them which names to actually worry about.

## What it does (Impact & Usefulness)

1. **Scan a school.** It generates 332–899 look-alike names (median 422), asks live DNS which ones exist, reads their mail, name-server, web and SPF records, fetches registration dates over RDAP, and sorts the results into **Warn first · Keep an eye on · Probably someone else · Your school's own.** Every row names the trick and the reason for its verdict.
2. **Check a link.** Paste a link and it is split into *who owns it* (green) and *words the owner picked* (grey). Punycode (`xn--`) gets flagged.
3. **Spot the fake.** A five-question quiz. The wrong answers are look-alikes that exist today, not made-up examples.
4. **Tell IT.** A ready-to-send note for the school's security team, with every address defanged (`fiu-edu[.]com`). The app doesn't send it for you.
5. **Census.** Results for the 209 U.S. colleges and universities with 20,000+ students: 97,653 names checked, 12,932 live, and 191 schools with at least one "warn first" look-alike (1,182 in total, 665 of them able to receive email).

The only data that leaves the browser is DNS and RDAP queries. It never opens a look-alike site.

## How I built it (Technical Difficulty)

- **One engine file** (`docs/engine.js`, plain ES modules) runs both the web app and the Node census, so the numbers in the census come from the same code as the app.
- **Generator:** other endings, `edu` glued in, 31 service words, keyboard typos, bit flips, missing dots, look-alike letters, and Cyrillic homoglyphs through a punycode encoder I wrote (RFC 3492, about 40 lines).
- **Lookups:** DNS-over-HTTPS JSON from Cloudflare and Google in alternation, with retries, straight from the browser. Registration dates come from the registries' RDAP servers, found through the IANA bootstrap.
- **School's own or not:** same MX host, name servers under the school's domain, same web IP, an SPF record naming the school, or brand-protection DNS.
- **Verdict:** how hard the name points at the school × what is running × how old the registration is.

## Is it right? (Functionality)

I didn't want to grade my own homework, so:

1. I split the 209 schools in half by IPEDS ID and tuned rules on one half only.
2. I froze those rules in git (`16941d6`) before looking at the other half.
3. From the 108 held-out schools I took every one of the 665 "warn first" names plus 450 random others, and fetched each page once from the analysis machine. Two labellers (Claude Sonnet and Claude Opus) sorted the 1,115 pages separately. They saw the school, the name and the page, never my verdict, and agreed on 1,080 (κ = 0.952).

| Method | Names flagged per school | Pages aimed at a school kept (of 11) |
|---|---|---|
| Lookalike Lens "warn first" | 6.2 | 11 |
| Every registered look-alike | 64.3 | 11 |
| Every look-alike with a mail server | 30.3 | 9 |

Live look-alikes are mostly noise: about half are parked or for sale, a fifth belong to unrelated owners, and about 1 in 625 is a page aimed at the school or its students. There were 11 such pages and all 11 were in "warn first", a list about 10× shorter than the plain one. Six pretend to be the school: a "UCSB Canvas" login page at `ucsbcanvas.com`, a "Secure Document Portal, Office of the Registrar" at `phoenix-student.com`, an "IU Kelley: Admin Login" at `iuedu.co`, a copy of Penn State's navigation at `psu-edu.com`, and two more. Two of the six have no mail server, so "every look-alike with a mail server" misses them. The 450 names outside "warn first" had none, which still allows up to 0.7% of them (about 42 names) to be missed, and the repo says so. I never submitted anything to these pages, so whether they collect passwords is untested.

**dnstwist**, the best-known open-source tool, finds 6.6% of my "warn first" names with its defaults and 18% when I give it my endings and service words. It pairs a word with `.edu` (`psuverify.edu`) or swaps the ending of the bare name (`psu.com`), but never both at once (`psuverify.com`).

## Innovation & Creativity

Existing look-alike tools hand IT teams a long list. This one is built for the student: it pairs service words with new endings, understands the `.edu` restriction, separates the school's own defensive domains from strangers', and uses registration age, so `fiuverify.com` (206 days old) ranks above a name registered ten years ago. Then it turns those live results into a habit, reading links from the right, and a quiz made from real look-alikes.

## Design & UX

One input box, four plain-English buckets, and a "why" line on every row. Every control is reachable with Tab, the page fits a 390-pixel phone screen without sideways scrolling, and there is no account, tracking or build step.

## Challenges

- **Short school names collide with real words.** `uni.com`, `url.com` and `vnl.com` all showed up on the dev half, so I dropped look-alike letter pairs such as n/r and b/d and made typos of short names "weak".
- **Parked pages look like live sites to DNS.** 340 of the 665 "warn first" names on the held-out half were parked or for sale. I tried treating IPs shared by many schools' look-alikes as parking. It removed 32 parked pages but also one page labelled as aimed at a school, so I left it out.
- **My first labelling run was wrong.** Pages were decoded as Latin-1, so a Chinese spam page copying Penn State came out as gibberish and was still labelled. I fixed the decoding, re-fetched the same 300 names, labelled them again with two labellers, and then labelled every remaining "warn first" name too, because three positives were too few to say anything.
- `.co`, `.io`, `.me` and `.us` have no RDAP server in the IANA bootstrap, so they show no registration date.

## What I learned

Most copies of a school's name are boring, so the work is in the filtering. Splitting the schools before tuning mattered more than any feature: the dev half showed me `uni.com` and `url.com`, and the held-out half kept a parking filter out of the release.

## What's next

1. Watch mode: re-scan weekly and flag names that are new since last time.
2. A small page-check service so parked pages can be separated from live ones.
3. A classroom test of the quiz with first-year students.

## Built with

JavaScript · HTML/CSS · Node.js · Python · DNS-over-HTTPS (Cloudflare, Google) · RDAP · NCES IPEDS · Playwright · GitHub Pages

AI use: built with Claude (Anthropic) as a coding assistant. It wrote most of the code, tests and text under my direction and review, and two Claude models (Sonnet, Opus) were the blind labellers; no human labelled the evidence. The app itself uses no AI, and every number comes from scripts in the repo.
