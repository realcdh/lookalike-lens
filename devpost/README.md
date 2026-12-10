# Lookalike Lens

**Elevator pitch:** Type your school's domain and see which fake copies of it exist right now, which of them can already send email, and how to read a link before you log in.

## Inspiration

A phisher can't buy a fake `.edu`, since only accredited U.S. colleges can register one. So they buy the school's name somewhere else: `fiu.academy`, `fiu-edu.com`, `fiuverify.com`. Students read an address from the left, and the school's name sits on the left. The owner sits on the right.

On 10 December 2026, 83 look-alikes of `fiu.edu` were live in DNS. Six were clearly aimed at FIU and had a website or mail server running, and five of those could receive email. `fiuverify.com` had been registered 206 days earlier. I wanted a page that shows that list to a student in 20 seconds and tells them which names to actually worry about.

## What it does (Impact & Usefulness)

1. **Scan a school.** It generates 370–560 look-alike names, asks live DNS which ones exist, reads their mail, name-server, web and SPF records, fetches registration dates over RDAP, and sorts the results into **Warn first · Keep an eye on · Probably someone else · Your school's own.** Every row names the trick and the reason for its verdict.
2. **Check a link.** Paste a link and it is split into *who owns it* (green) and *words the owner picked* (grey). Punycode (`xn--`) gets flagged.
3. **Spot the fake.** A five-question quiz. The wrong answers are look-alikes that exist today, not made-up examples.
4. **Tell IT.** A ready-to-send note for the school's security team, with every address defanged (`fiu-edu[.]com`). The app doesn't send it for you.
5. **Census.** Results for the 209 U.S. universities with 20,000+ students: 97,653 names checked, 12,932 live, and 191 schools with at least one "warn first" look-alike (1,182 in total, 665 of them able to receive email).

The only data that leaves the browser is DNS and RDAP queries. It never opens a look-alike site.

## How I built it (Technical Difficulty)

- **One engine file** (`docs/engine.js`, plain ES modules) runs both the web app and the Node census, so the numbers in the census come from the same code as the app.
- **Generator:** other endings, `edu` glued in, 31 service words, keyboard typos, bit flips, missing dots, look-alike letters, and Cyrillic homoglyphs through a punycode encoder I wrote (RFC 3492, about 40 lines).
- **Lookups:** DNS-over-HTTPS JSON from Cloudflare and Google in alternation, with retries. Registration dates come through the IANA RDAP bootstrap, and all of it works client-side over CORS.
- **School's own or not:** same MX host, name servers under the school's domain, same web IP, an SPF record naming the school, or brand-protection DNS.
- **Verdict:** how hard the name points at the school × what is running × how old the registration is.

## Is it right? (Functionality)

I didn't want to grade my own homework, so:

1. I split the 209 schools in half by IPEDS ID and tuned rules on one half only.
2. I froze those rules in git (`16941d6`) before looking at the other half.
3. From the 108 held-out schools I drew 300 live look-alikes (150 "warn first", 150 others), fetched each page once from the analysis machine, and had them **labelled blind**. The labeller saw only the page, never my verdict.

| Method | Warnings per school | Precision | Recall |
|---|---|---|---|
| Lookalike Lens "warn first" | 6.2 | 3.3% | 100% (5 of 5) |
| Every registered look-alike | 64.3 | 0.3% | 100% |
| Every look-alike with a mail server | 28.5 | 0.3% | 40% |

Live look-alikes are mostly noise: 55% parked or for sale, 23% unrelated owners, 0.3% aimed at the school. The "warn first" list is about 10× shorter than a plain list and kept all five sampled pages aimed at a school. Five is a small number (95% interval 57–100%), and the repo says so. The default fuzzers of **dnstwist**, the best-known open-source tool, find only 6.6% of my "warn first" names, because its list stays inside `.edu`, and 87% of its live hits are other colleges.

## Innovation & Creativity

Existing look-alike tools hand IT teams a long list. This one is built for the student: it understands the `.edu` restriction, separates the school's own defensive domains from strangers', and uses registration age, so `fiuverify.com` (206 days old) ranks above a name registered ten years ago. Then it turns those live results into a habit, reading links from the right, and a quiz made from real look-alikes.

## Design & UX

One input box, four plain-English buckets, and a "why" line on every row. It works with a keyboard and on a phone, has no account or tracking, and needs no build step.

## Challenges

- **Short school names collide with real words.** `uni.com`, `url.com` and `vnl.com` all showed up on the dev half, so I dropped look-alike letter pairs such as n/r and b/d and made typos of short names "weak".
- **Parked pages look like live sites to DNS.** 84 of the 150 sampled "warn first" names were parked or for sale. I tried treating IPs shared by many schools' look-alikes as parking. It dropped one of the five real hits, so I left it out.
- `.co`, `.io`, `.me` and `.us` publish no registration dates.

## What I learned

Most copies of a school's name are boring, so the work is in the filtering. Splitting the schools before tuning mattered more than any feature: the dev half showed me `uni.com` and `url.com`, and the held-out half kept a parking filter out of the release.

## What's next

1. Watch mode: re-scan weekly and flag names that are new since last time.
2. A small page-check service so parked pages can be separated from live ones.
3. A classroom test of the quiz with first-year students.

## Built with

JavaScript · HTML/CSS · Node.js · Python · DNS-over-HTTPS (Cloudflare, Google) · RDAP · NCES IPEDS · Playwright · GitHub Pages

AI use: Claude (Anthropic) helped write code, tests and text and labelled the held-out evidence blind. The app itself uses no AI, and every number comes from scripts in the repo.
